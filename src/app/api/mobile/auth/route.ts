import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { collections } from "@/lib/server/db";
import { fail } from "@/lib/server/http";
import { OrderFailure } from "@/lib/server/orders";
import { Unauthorized } from "@/lib/server/session";
import { signMobileToken } from "@/lib/server/mobile-auth";

export const dynamic = "force-dynamic";

const signInSchema = z.object({
  email: z.string().trim().min(3).max(200),
  password: z.string().min(1).max(200),
});

/** Compared against when the email is unknown, so both failures take the same time. */
const NOBODY_HASH = bcrypt.hashSync("no-such-account", 10);

export async function POST(request: Request) {
  try {
    const body = signInSchema.parse(await request.json());
    const { users } = await collections();
    const user = await users.findOne({ email: body.email.toLowerCase() });
    const matches = await bcrypt.compare(body.password, user?.passwordHash ?? NOBODY_HASH);
    if (!user || !matches) throw new Unauthorized("Email or password is wrong.");

    // Sales and admin sign in on the web app; the phone is the packing floor's tool.
    if (user.role !== "warehouse") {
      throw new OrderFailure("forbidden", "This app is for the warehouse team.");
    }

    return NextResponse.json({
      token: signMobileToken(user._id.toHexString()),
      user: { name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    return fail(error);
  }
}
