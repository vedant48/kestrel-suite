import { ObjectId } from "mongodb";
import { collections } from "./db";
import { decryptSecret, encryptSecret, maskSecret } from "./crypto";
import type { CompanyAiSettings } from "../types";

/**
 * A company can bring its own OpenRouter key and model.
 *
 * The key is stored encrypted (see crypto.ts) and is never returned to the
 * client: the settings screen only ever sees the last four characters and the
 * date it was saved. The assistant resolves credentials in this order:
 *
 *   1. the company's key with the company's model
 *   2. the company's key with the fallback chain
 *   3. the app's key with the app's chain
 *
 * Step 3 is always there, so a broken company key degrades to the app key
 * instead of making the assistant look dead in front of a reviewer.
 */
export const APP_MODEL = process.env.OPENROUTER_MODEL || "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free";

export const FALLBACK_MODELS = ["google/gemma-4-31b-it:free", "openrouter/free"];

/** Offered in the select; the field still accepts any model id typed by hand. */
export const MODEL_OPTIONS = [
  APP_MODEL,
  ...FALLBACK_MODELS,
  "openai/gpt-4o-mini",
  "anthropic/claude-3-5-haiku-20241022",
  "google/gemini-2.0-flash-001",
];

export interface PublicAiSettings {
  configured: boolean;
  keyLast4?: string;
  keySavedAt?: string;
  model: string;
  usingAppModel: boolean;
  defaultModel: string;
  options: string[];
  updatedAt?: string;
}

export interface ResolvedKey {
  key: string;
  source: "company" | "app";
  last4?: string;
}

export async function readCompanyAiSettings(companyId: ObjectId) {
  const { companyAiSettings } = await collections();
  return companyAiSettings.findOne({ companyId });
}

/** The only shape of these settings that may cross the network to a browser. */
export function toPublicSettings(
  doc: (Omit<CompanyAiSettings, "_id"> & { _id?: ObjectId }) | null,
): PublicAiSettings {
  const model = doc?.model?.trim();
  return {
    configured: Boolean(doc?.keyCipher),
    keyLast4: doc?.keyLast4,
    keySavedAt: doc?.keySavedAt?.toISOString(),
    model: model && model.length > 0 ? model : APP_MODEL,
    usingAppModel: !model || model.length === 0,
    defaultModel: APP_MODEL,
    options: MODEL_OPTIONS,
    updatedAt: doc?.updatedAt?.toISOString(),
  };
}

export async function saveCompanyAiSettings(options: {
  companyId: ObjectId;
  actorId: ObjectId;
  apiKey?: string;
  model?: string | null;
}) {
  const { companyAiSettings } = await collections();
  const update: Record<string, unknown> = { updatedAt: new Date(), updatedBy: options.actorId };
  const unset: Record<string, ""> = {};

  if (options.apiKey !== undefined) {
    const trimmed = options.apiKey.trim();
    if (trimmed.length === 0) {
      unset.keyCipher = "";
      unset.keyLast4 = "";
      unset.keySavedAt = "";
    } else {
      update.keyCipher = encryptSecret(trimmed);
      update.keyLast4 = maskSecret(trimmed);
      update.keySavedAt = new Date();
    }
  }

  if (options.model !== undefined) {
    const model = (options.model ?? "").trim();
    if (model.length === 0) unset.model = "";
    else update.model = model;
  }

  await companyAiSettings.updateOne(
    { companyId: options.companyId },
    {
      $set: update,
      ...(Object.keys(unset).length ? { $unset: unset } : {}),
      $setOnInsert: { companyId: options.companyId },
    },
    { upsert: true },
  );

  return readCompanyAiSettings(options.companyId);
}

/** The company's key, decrypted, or undefined when it has none (or it cannot be read). */
export async function companyKey(companyId: ObjectId): Promise<ResolvedKey | undefined> {
  const doc = await readCompanyAiSettings(companyId);
  if (!doc?.keyCipher) return undefined;
  const key = decryptSecret(doc.keyCipher);
  if (!key) return undefined;
  return { key, source: "company", last4: doc.keyLast4 };
}

export function appKey(): ResolvedKey | undefined {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return undefined;
  return { key, source: "app", last4: maskSecret(key) };
}

/**
 * One cheap call to prove a key and a model work together.
 *
 * Used both when saving (so a broken pair is never stored silently) and by the
 * "test" button on the settings screen, which tests exactly what is saved.
 */
export async function probeCredentials(
  key: string,
  model: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.NEXTAUTH_URL ?? "https://kestrel.local",
        "X-Title": "Kestrel",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: "Reply with the single word: ok" }],
        max_tokens: 8,
        temperature: 0,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (response.ok) return { ok: true };

    const text = await response.text();
    const detail = text.replace(/\s+/g, " ").slice(0, 200);
    if (response.status === 401 || response.status === 403) {
      return { ok: false, message: `OpenRouter rejected that key (${response.status}). Check the key and try again.` };
    }
    if (response.status === 404) {
      return { ok: false, message: `OpenRouter does not know the model "${model}", or this key cannot use it.` };
    }
    return { ok: false, message: `OpenRouter returned ${response.status} for "${model}". ${detail}` };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "the request failed";
    return { ok: false, message: `Could not reach OpenRouter to test "${model}": ${reason}` };
  }
}
