import { ObjectId } from "mongodb";
import { auth } from "@/auth";
import type { Actor, Role } from "../types";
import { ensureIndexes } from "./db";

/**
 * The only way a route handler learns who is calling. Company and role come
 * from the signed session, never from the request body or a query string.
 */
export async function currentActor(): Promise<Actor | null> {
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !user.companyId) return null;
  await ensureIndexes();
  return {
    userId: new ObjectId(user.id),
    name: user.name,
    email: user.email,
    companyId: new ObjectId(user.companyId),
    role: user.role as Role,
  };
}

export class Unauthorized extends Error {
  constructor(message = "Sign in to continue.") {
    super(message);
  }
}

export async function requireActor(): Promise<Actor> {
  const actor = await currentActor();
  if (!actor) throw new Unauthorized();
  return actor;
}
