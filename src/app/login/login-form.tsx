"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { login } from "./actions";

const demoAccounts = [
  { label: "Aarambh - Admin", email: "admin@aarambh.test" },
  { label: "Aarambh - Sales", email: "sales@aarambh.test" },
  { label: "Aarambh - Warehouse", email: "warehouse@aarambh.test" },
  { label: "Nila - Admin", email: "admin@nila.test" },
  { label: "Nila - Sales", email: "sales@nila.test" },
  { label: "Nila - Warehouse", email: "warehouse@nila.test" },
];

export function LoginForm() {
  const [error, formAction, pending] = useActionState(login, undefined);

  return (
    <div className="w-full max-w-sm">
      <form action={formAction} className="card-surface p-6">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber text-sm font-bold text-[#171006]">K</span>
          <div>
            <p className="text-sm font-semibold tracking-tight">Kestrel</p>
            <p className="text-[11px] text-dim">Retail operations suite</p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <Label htmlFor="email">Work email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@company.test" />
          </div>
          <div>
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" autoComplete="current-password" required placeholder="password" />
          </div>
          {error ? <p className="text-xs text-rose">{error}</p> : null}
          <Button type="submit" variant="primary" className="w-full" disabled={pending}>
            {pending ? "Signing in..." : "Sign in"}
          </Button>
        </div>
      </form>

      <div className="mt-4 rounded-2xl border border-line-soft bg-panel/60 p-4">
        <p className="mb-2 text-[11px] uppercase tracking-wide text-dim">Demo logins</p>
        <ul className="space-y-1 text-xs text-mist">
          {demoAccounts.map((account) => (
            <li key={account.email} className="flex justify-between gap-3">
              <span>{account.label}</span>
              <span className="font-mono text-[11px] text-dim">{account.email}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-dim">Password for all demo accounts: Kestrel@2027</p>
      </div>
    </div>
  );
}
