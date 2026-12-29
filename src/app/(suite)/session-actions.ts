"use server";

import { signOut } from "@/auth";

/**
 * Signing out needs a real POST to NextAuth with its CSRF token.
 * A plain <form action="/api/auth/signout"> posts nothing but the cookie,
 * NextAuth rejects it as a CSRF failure and the user stays signed in.
 * Calling signOut() on the server does the handshake for us.
 */
export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}
