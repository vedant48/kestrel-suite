import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
import { collections } from "@/lib/server/db";
import type { Role } from "@/lib/types";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      companyId: string;
      companyName: string;
      role: Role;
    };
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = String(credentials?.email ?? "").trim().toLowerCase();
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;

        const { users, companies } = await collections();
        const user = await users.findOne({ email });
        if (!user) return null;

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;

        const company = await companies.findOne({ _id: user.companyId });

        return {
          id: (user._id as ObjectId).toHexString(),
          name: user.name,
          email: user.email,
          companyId: user.companyId.toHexString(),
          companyName: company?.name ?? "Unknown company",
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
        token.companyId = (user as { companyId: string }).companyId;
        token.companyName = (user as { companyName: string }).companyName;
        token.role = (user as { role: Role }).role;
      }
      return token;
    },
    async session({ session, token }) {
      session.user = {
        id: String(token.uid ?? ""),
        emailVerified: null,
        name: String(token.name ?? ""),
        email: String(token.email ?? ""),
        companyId: String(token.companyId ?? ""),
        companyName: String(token.companyName ?? ""),
        role: (token.role as Role) ?? "sales",
      };
      return session;
    },
  },
});
