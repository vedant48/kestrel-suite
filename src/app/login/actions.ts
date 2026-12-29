"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/auth";

export async function login(_previous: string | undefined, formData: FormData) {
  try {
    await signIn("credentials", {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      redirectTo: "/dashboard",
    });
    return undefined;
  } catch (error) {
    if (error instanceof AuthError) {
      return error.type === "CredentialsSignin" ? "That email and password do not match." : "Could not sign you in.";
    }
    throw error;
  }
}
