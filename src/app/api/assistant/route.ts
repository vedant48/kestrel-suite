import { NextResponse } from "next/server";
import { requireActor } from "@/lib/server/session";
import { fail } from "@/lib/server/http";
import { collections } from "@/lib/server/db";
import { can } from "@/lib/permissions";
import { OrderFailure } from "@/lib/server/orders";
import {
  answerPrompt,
  PLANNER_PROMPT,
  fallbackQueries,
  planFromQuestion,
  sanitiseQueries,
  runQuery,
  type QueryRequest,
} from "@/lib/server/assistant";
import {
  APP_MODEL,
  FALLBACK_MODELS,
  appKey,
  companyKey,
  readCompanyAiSettings,
  type ResolvedKey,
} from "@/lib/server/ai-settings";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const API_URL = "https://openrouter.ai/api/v1/chat/completions";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

async function callOpenRouter(body: Record<string, unknown>, key: string, model: string) {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.NEXTAUTH_URL ?? "https://kestrel.local",
      "X-Title": "Kestrel",
    },
    body: JSON.stringify({ model, ...body }),
  });
  if (!response.ok) {
    const text = await response.text();
    const error = new Error(
      response.status === 429
        ? "The assistant is being rate limited right now. Try again in a moment."
        : `The model provider returned ${response.status}. ${text.slice(0, 200)}`,
    );
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return response;
}

interface Attempt {
  key: ResolvedKey;
  model: string;
}

/**
 * The order the credentials are tried in:
 *   company key + company model, company key + fallbacks, app key + app chain.
 * A refusal of the model or the key moves to the next attempt; anything else
 * (a network failure, a 500 from the provider) is surfaced as-is.
 */
async function callWithFallback(body: Record<string, unknown>, attempts: Attempt[]) {
  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      const response = await callOpenRouter(body, attempt.key.key, attempt.model);
      return { response, used: attempt };
    } catch (error) {
      lastError = error;
      const status = (error as Error & { status?: number }).status;
      if (status !== 404 && status !== 429 && status !== 401 && status !== 403) throw error;
    }
  }
  throw lastError;
}

export async function POST(request: Request) {
  try {
    const actor = await requireActor();
    if (!can(actor.role, "assistant.use")) throw new OrderFailure("forbidden", "Your role cannot use the assistant.");

    const body = (await request.json()) as { messages?: ChatMessage[] };
    const history = (body.messages ?? []).slice(-8);
    const question = [...history].reverse().find((message) => message.role === "user")?.content?.trim();
    if (!question) throw new OrderFailure("invalid_input", "Ask a question first.");

    const started = Date.now();
    let promptTokens = 0;
    let completionTokens = 0;

    // Which credentials to try, in order. A company key that fails outright
    // still falls through to the app key, so the assistant never looks broken.
    const [settings, ownKey] = await Promise.all([readCompanyAiSettings(actor.companyId), companyKey(actor.companyId)]);
    const attempts: Attempt[] = [];
    if (ownKey) {
      const ownModel = settings?.model?.trim();
      if (ownModel) attempts.push({ key: ownKey, model: ownModel });
      for (const model of FALLBACK_MODELS) attempts.push({ key: ownKey, model });
    }
    const shared = appKey();
    if (shared) {
      attempts.push({ key: shared, model: APP_MODEL });
      for (const model of FALLBACK_MODELS) attempts.push({ key: shared, model });
    }
    if (attempts.length === 0) {
      const error = new Error("The assistant is not configured yet: no OpenRouter key is set for this company or the app.");
      (error as Error & { status?: number }).status = 503;
      throw error;
    }
    let used: Attempt = attempts[0];

    // Step 1: work out which of the fixed queries the question needs. The
    // common questions are settled on keywords without spending a model call;
    // the rest go to the planner, and if that comes back with nothing usable
    // we still answer from real data instead of saying the data is missing.
    let queries = planFromQuestion(question);
    if (!queries) try {
      const planned = await callWithFallback({
        messages: [
          { role: "system", content: PLANNER_PROMPT },
          { role: "user", content: question },
        ],
        temperature: 0,
        max_tokens: 300,
        response_format: { type: "json_object" },
      }, attempts);
      used = planned.used;
      const plan = await planned.response.json();
      promptTokens += plan.usage?.prompt_tokens ?? 0;
      completionTokens += plan.usage?.completion_tokens ?? 0;
      const parsed = JSON.parse(plan.choices?.[0]?.message?.content ?? "{}");
      queries = sanitiseQueries(parsed.queries);
    } catch (error) {
      if ((error as Error & { status?: number }).status === 503) throw error;
      queries = [];
    }
    if (queries.length === 0) queries = fallbackQueries();

    // Step 2: run them, always inside this company and role.
    const data = [];
    for (const query of queries) {
      try {
        data.push(await runQuery(actor, query));
      } catch {
        data.push({ query: query.name, error: "query failed" });
      }
    }

    // Step 3: stream the answer.
    const answered = await callWithFallback({
      messages: [
        { role: "system", content: answerPrompt(actor, data) },
        ...history.map((message) => ({ role: message.role, content: message.content })),
      ],
      temperature: 0.2,
      max_tokens: 500,
      stream: true,
      stream_options: { include_usage: true },
    }, attempts);
    used = answered.used;
    const answerResponse = answered.response;

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const upstream = answerResponse.body!;
    let buffer = "";

    const stream = new ReadableStream({
      async start(controller) {
        const reader = upstream.getReader();
        let status: "ok" | "error" = "ok";
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const payload = trimmed.slice(5).trim();
              if (payload === "[DONE]") continue;
              try {
                const chunk = JSON.parse(payload);
                if (chunk.usage) {
                  promptTokens += chunk.usage.prompt_tokens ?? 0;
                  completionTokens += chunk.usage.completion_tokens ?? 0;
                }
                const delta = chunk.choices?.[0]?.delta?.content;
                if (delta) controller.enqueue(encoder.encode(delta));
              } catch {
                // A partial JSON line; the next read completes it.
              }
            }
          }
        } catch (error) {
          // The model dropped the connection halfway through. Say so in the
          // chat instead of leaving a sentence hanging with no explanation.
          console.error("Assistant stream failed", error);
          status = "error";
          controller.enqueue(
            encoder.encode("\n\nThe assistant was cut off before it finished. Ask again in a moment."),
          );
        } finally {
          try {
            controller.close();
          } catch {
            // Already closed; nothing to do.
          }
          const { assistantUsage } = await collections();
          await assistantUsage.insertOne({
            companyId: actor.companyId,
            userId: actor.userId,
            model: used.model,
            keySource: used.key.source,
            keyLast4: used.key.last4,
            promptTokens,
            completionTokens,
            totalTokens: promptTokens + completionTokens,
            latencyMs: Date.now() - started,
            status,
            createdAt: new Date(),
          });
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    if (status === 429 || status === 503) {
      return NextResponse.json({ error: (error as Error).message, code: "assistant_unavailable" }, { status });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "The assistant sent something we could not read." }, { status: 502 });
    }
    return fail(error);
  }
}
