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
            Kestrel Stock keeps every warehouse honest. Kestrel Orders moves a retail order from draft to
            delivered, and reserves the shelves the moment an admin approves it.
          </p>
          <div className="mt-6 flex flex-wrap gap-2 text-[11px] text-dim">
            <span className="rounded-full border border-line px-3 py-1">Multi-tenant</span>
            <span className="rounded-full border border-line px-3 py-1">Role-checked on the server</span>
            <span className="rounded-full border border-line px-3 py-1">Stock rules tested</span>
          </div>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
