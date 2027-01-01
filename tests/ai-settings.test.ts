/**
 * Company API keys are the one place in the app where we hold somebody else's
 * secret. These tests cover the three promises we make about it: it is
 * encrypted at rest, it is never returned to a browser, and only an admin can
 * touch it.
 */
import { describe, expect, it } from "vitest";
import { ObjectId } from "mongodb";

process.env.MONGODB_URI ||= "mongodb://127.0.0.1:27017/kestrel-ai-settings-test";
process.env.AUTH_SECRET ||= "ai-settings-test-secret";

const { decryptSecret, encryptSecret, maskSecret } = await import("@/lib/server/crypto");
const { toPublicSettings } = await import("@/lib/server/ai-settings");
const { can } = await import("@/lib/permissions");

const SAMPLE_KEY = "sk-or-v1-0123456789abcdef0123456789abcdef";

describe("company API key encryption", () => {
  it("round trips a key", () => {
    const cipher = encryptSecret(SAMPLE_KEY);
    expect(cipher).not.toContain(SAMPLE_KEY);
    expect(decryptSecret(cipher)).toBe(SAMPLE_KEY);
  });

  it("uses a fresh nonce every time", () => {
    expect(encryptSecret(SAMPLE_KEY)).not.toBe(encryptSecret(SAMPLE_KEY));
  });

  it("refuses a tampered payload instead of returning garbage", () => {
    const cipher = encryptSecret(SAMPLE_KEY);
    const parts = cipher.split(".");
    const tampered = [parts[0], parts[1], parts[2], `${parts[3].slice(0, -4)}AAAA`].join(".");
    expect(decryptSecret(tampered)).toBeNull();
  });

  it("masks everything but the last four characters", () => {
    expect(maskSecret(SAMPLE_KEY)).toBe("••••cdef");
    expect(maskSecret("abc")).toBe("••••");
  });
});

describe("what the settings screen is allowed to see", () => {
  const doc = {
    companyId: new ObjectId(),
    model: "openai/gpt-4o-mini",
    keyCipher: encryptSecret(SAMPLE_KEY),
    keyLast4: maskSecret(SAMPLE_KEY),
    keySavedAt: new Date("2026-12-30T10:00:00Z"),
    updatedAt: new Date("2026-12-30T10:00:00Z"),
  };

  it("returns the last four characters and nothing else", () => {
    const publicSettings = toPublicSettings(doc);
    expect(publicSettings.configured).toBe(true);
    expect(publicSettings.keyLast4).toBe("••••cdef");
    expect(publicSettings.model).toBe("openai/gpt-4o-mini");
  });

  it("never carries the key or the cipher in any response body", () => {
    const body = JSON.stringify(toPublicSettings(doc));
    expect(body).not.toContain(SAMPLE_KEY);
    expect(body).not.toContain("sk-or-v1");
    expect(body).not.toContain(doc.keyCipher);
    expect(body.toLowerCase()).not.toContain("keycipher");
  });

  it("says when a company has no key of its own", () => {
    const publicSettings = toPublicSettings(null);
    expect(publicSettings.configured).toBe(false);
    expect(publicSettings.usingAppModel).toBe(true);
  });
});

describe("who may change the key", () => {
  it("is admins only", () => {
    expect(can("admin", "settings.manage")).toBe(true);
    expect(can("sales", "settings.manage")).toBe(false);
    expect(can("warehouse", "settings.manage")).toBe(false);
  });
});
