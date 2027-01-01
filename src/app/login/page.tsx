import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(238,180,74,0.16),transparent)]" />
      <div className="relative flex w-full max-w-5xl flex-col items-center gap-10 lg:flex-row lg:justify-between">
        <div className="max-w-lg">
          <p className="text-[11px] uppercase tracking-[0.24em] text-dim">Kestrel suite</p>
          <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            One login. Two apps. Stock that never lies.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-mist">
            Stock and orders for both companies, on one login.
          </p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
