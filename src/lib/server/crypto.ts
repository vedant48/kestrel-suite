import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Company API keys are secrets we have to keep, not just check.
 *
 * They are encrypted with AES-256-GCM before they touch the database, using a
 * key derived from AUTH_SECRET, so a dump of the database alone does not hand
 * over anybody's OpenRouter account. GCM also authenticates the payload: a
 * tampered value fails to decrypt instead of decrypting to something else.
 *
 * The plaintext never leaves the server. Callers that need to show something
 * use maskSecret(), which keeps the last four characters.
 */
function encryptionKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set, so company API keys cannot be stored.");
  return createHash("sha256").update(`${secret}:company-api-key:v1`).digest();
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload: string): string | null {
  const parts = payload.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(parts[1], "base64url"));
    decipher.setAuthTag(Buffer.from(parts[2], "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(parts[3], "base64url")), decipher.final()]).toString("utf8");
  } catch {
    // Wrong secret, or the value was changed under us. Either way we cannot use it.
    return null;
  }
}

/** The only form of a key that is ever allowed to leave the server. */
export function maskSecret(plain: string): string {
  const trimmed = plain.trim();
  return trimmed.length <= 4 ? "••••" : `••••${trimmed.slice(-4)}`;
}
