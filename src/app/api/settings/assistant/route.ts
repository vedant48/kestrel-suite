import { NextResponse } from "next/server";
import { z } from "zod";
import { collections } from "@/lib/server/db";
import { fail } from "@/lib/server/http";
import { OrderFailure } from "@/lib/server/orders";
import { can } from "@/lib/permissions";
import { requireActor } from "@/lib/server/session";
import {
  APP_MODEL,
  companyKey,
  probeCredentials,
  readCompanyAiSettings,
  saveCompanyAiSettings,
  toPublicSettings,
} from "@/lib/server/ai-settings";

export const dynamic = "force-dynamic";

/**
 * Company AI settings. Admin only, and the key itself never leaves the server:
 * every response is built by toPublicSettings(), which cannot include it.
 */
async function admin() {
  const actor = await requireActor();
  if (!can(actor.role, "settings.manage")) {
    throw new OrderFailure("forbidden", "Only an admin can change the assistant key.");
  }
  return actor;
}

async function logProbe(actor: Awaited<ReturnType<typeof admin>>, model: string, ok: boolean, message?: string) {
  const { assistantUsage } = await collections();
  await assistantUsage.insertOne({
    companyId: actor.companyId,
    userId: actor.userId,
    model,
    keySource: "company",
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    latencyMs: 0,
    status: ok ? "ok" : "error",
    errorMessage: ok ? "settings test" : message,
    createdAt: new Date(),
  });
}

export async function GET() {
  try {
    const actor = await admin();
    return NextResponse.json(toPublicSettings(await readCompanyAiSettings(actor.companyId)));
  } catch (error) {
    return fail(error);
  }
}

const bodySchema = z.object({
  apiKey: z.string().optional(),
  model: z.string().nullable().optional(),
});

export async function PUT(request: Request) {
  try {
    const actor = await admin();
    const body = bodySchema.parse(await request.json());

    const typedKey = body.apiKey?.trim();
    const existing = await companyKey(actor.companyId);
    // Nothing typed and nothing on file: there is nothing to save, so say that
    // instead of reporting a save that stored no key.
    if (!typedKey && !existing) {
      return NextResponse.json({ error: "Enter an OpenRouter key first." }, { status: 400 });
    }
    const keyToTest = typedKey && typedKey.length > 0 ? typedKey : existing?.key;
    const modelToTest = (body.model ?? "").trim() || (await readCompanyAiSettings(actor.companyId))?.model?.trim() || APP_MODEL;

    // Never store something that does not work: test the exact pair first.
    if (keyToTest) {
      const probe = await probeCredentials(keyToTest, modelToTest);
      if (!probe.ok) {
        await logProbe(actor, modelToTest, false, probe.message);
        return NextResponse.json({ error: probe.message }, { status: 400 });
      }
      await logProbe(actor, modelToTest, true);
    }

    // An empty box means "leave my key alone" (clearing is the Remove button's
    // job), so only a typed key is written.
    const saved = await saveCompanyAiSettings({
      companyId: actor.companyId,
      actorId: actor.userId,
      apiKey: typedKey || undefined,
      model: body.model,
    });
    return NextResponse.json(toPublicSettings(saved));
  } catch (error) {
    return fail(error);
  }
}

/** Tests the saved pair, exactly as the assistant would use it. */
export async function POST() {
  try {
    const actor = await admin();
    const [settings, own] = await Promise.all([
      readCompanyAiSettings(actor.companyId),
      companyKey(actor.companyId),
    ]);
    if (!own) {
      return NextResponse.json({ ok: false, message: "No company key is saved yet, so the app key is used." }, { status: 400 });
    }
    const model = settings?.model?.trim() || APP_MODEL;
    const probe = await probeCredentials(own.key, model);
    await logProbe(actor, model, probe.ok, probe.ok ? undefined : probe.message);
    if (!probe.ok) return NextResponse.json({ ok: false, message: probe.message }, { status: 400 });
    return NextResponse.json({ ok: true, message: `Saved key works with ${model}.` });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE() {
  try {
    const actor = await admin();
    const saved = await saveCompanyAiSettings({ companyId: actor.companyId, actorId: actor.userId, apiKey: "", model: null });
    return NextResponse.json(toPublicSettings(saved));
  } catch (error) {
    return fail(error);
  }
}
