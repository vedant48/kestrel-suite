/**
 * The phone talks to the same server, so its token is the only thing standing
 * between a request and another company's orders. These tests pin the three
 * promises: a token cannot be edited, cannot be replayed after it expires, and
 * says nothing about the role or company that the server does not re-read.
 */
import { describe, expect, it } from "vitest";

process.env.MONGODB_URI ||= "mongodb://127.0.0.1:27017/kestrel-mobile-auth-test";
process.env.AUTH_SECRET ||= "mobile-auth-test-secret";

const { signMobileToken, verifyMobileToken } = await import("@/lib/server/mobile-auth");

const USER_ID = "64f1a2b3c4d5e6f708091011";

describe("mobile session token", () => {
  it("round trips the user it was signed for", () => {
    const token = signMobileToken(USER_ID);
    expect(token).not.toContain(USER_ID);
    expect(verifyMobileToken(token)?.sub).toBe(USER_ID);
  });

  it("refuses a token whose payload was swapped for another user", () => {
    const token = signMobileToken(USER_ID);
    const [body, signature] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "64f1a2b3c4d5e6f708091012", exp: 9999999999 })).toString("base64url");
    expect(verifyMobileToken(`${forged}.${signature}`)).toBeNull();
    expect(verifyMobileToken(`${body}.${signature}`)?.sub).toBe(USER_ID);
  });

  it("refuses an expired token", () => {
    const issuedLongAgo = Date.now() - 13 * 60 * 60 * 1000;
    expect(verifyMobileToken(signMobileToken(USER_ID, issuedLongAgo))).toBeNull();
  });

  it("refuses junk instead of throwing", () => {
    for (const junk of ["", "abc", "abc.def", "..", "eyJzdWIiOiJ4In0."]) {
      expect(verifyMobileToken(junk)).toBeNull();
    }
  });
});
