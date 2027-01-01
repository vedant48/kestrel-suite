import { createHmac, timingSafeEqual } from "node:crypto";
import { ObjectId } from "mongodb";
import { collections } from "./db";
import { OrderFailure } from "./orders";
import { Unauthorized } from "./auth-error";
import type { Actor, Role } from "../types";

/**
 * The phone app cannot carry the browser's session cookie, so it signs in once
 * and sends a bearer token after that.
 *
 * The token only says *which user* it belongs to. Role and company are read
 * from that user's document on every request, so a token cannot outlive a role
 * change and cannot be edited to reach another company.
 */
const TTL_SECONDS = 60 * 60 * 12;

function signingKey(): Buffer {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set, so mobile sessions cannot be signed.");
  return createHmac("sha256", secret).update("kestrel-mobile-session:v1").digest();
}

export interface MobileTokenPayload {
  sub: string;
  exp: number;
}

export function signMobileToken(userId: string, now: number = Date.now()): string {
  const payload: MobileTokenPayload = { sub: userId, exp: Math.floor(now / 1000) + TTL_SECONDS };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", signingKey()).update(body).digest("base64url");
  return `${body}.${signature}`;
}

/** Returns the payload only when the signature and the expiry both hold. */
export function verifyMobileToken(token: string, now: number = Date.now()): MobileTokenPayload | null {
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;

  const expected = createHmac("sha256", signingKey()).update(body).digest();
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  let payload: MobileTokenPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as MobileTokenPayload;
  } catch {
    return null;
  }
  if (!payload || typeof payload.sub !== "string" || typeof payload.exp !== "number") return null;
  if (payload.exp * 1000 <= now) return null;
  return payload;
}

function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

/**
 * The mobile equivalent of requireActor(). Same Actor shape, so the order and
 * stock code behind it does not know or care that the caller is a phone.
 */
export async function requireMobileActor(request: Request): Promise<Actor> {
  const token = bearerToken(request);
  if (!token) throw new Unauthorized();

  const payload = verifyMobileToken(token);
  if (!payload || !ObjectId.isValid(payload.sub)) {
    throw new Unauthorized("Your session has ended. Sign in again.");
  }

  const { users } = await collections();
  const user = await users.findOne({ _id: new ObjectId(payload.sub) });
  if (!user) throw new Unauthorized("Your session has ended. Sign in again.");
  if (user.role !== "warehouse") {
    throw new OrderFailure("forbidden", "This app is for the warehouse team.");
  }

  return {
    userId: user._id,
    name: user.name,
    email: user.email,
    companyId: user.companyId,
    role: user.role as Role,
  };
}
