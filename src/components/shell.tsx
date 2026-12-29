"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BarChart3, Boxes, ClipboardList, LogOut, Menu, Sparkles, Store, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { signOutAction } from "@/app/(suite)/session-actions";
import { roleLabels } from "@/lib/permissions";
import type { Role } from "@/lib/types";

const apps = [
  { href: "/dashboard", label: "Suite", icon: BarChart3 },
  { href: "/inventory", label: "Kestrel Stock", icon: Boxes },
  { href: "/orders", label: "Kestrel Orders", icon: ClipboardList },
];

const secondary = [
  { href: "/customers", label: "Customers", icon: Store },
  { href: "/assistant", label: "Assistant", icon: Sparkles },
];

export function Shell({
  user,
  children,
}: {
  user: { name: string; email: string; role: Role; companyName: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const nav = (
    <nav className="flex h-full flex-col gap-6">
      <div className="flex items-center gap-2.5 px-1">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber text-sm font-bold text-[#171006]">K</span>
        <div>
          <p className="text-sm font-semibold tracking-tight">Kestrel</p>
          <p className="text-[11px] text-dim">{user.companyName}</p>
        </div>
      </div>

      <div>
        <p className="mb-2 px-2 text-[10px] uppercase tracking-[0.18em] text-dim">Apps</p>
        <ul className="space-y-1">
          {apps.map((item) => {
            const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors",
                    active ? "bg-panel-2 text-chalk" : "text-mist hover:bg-panel hover:text-chalk",
                  )}
                >
                  <item.icon className="h-4 w-4" strokeWidth={1.7} />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <p className="mb-2 px-2 text-[10px] uppercase tracking-[0.18em] text-dim">Workspace</p>
        <ul className="space-y-1">
          {secondary.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors",
                    active ? "bg-panel-2 text-chalk" : "text-mist hover:bg-panel hover:text-chalk",
                  )}
                >
                  <item.icon className="h-4 w-4" strokeWidth={1.7} />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-auto rounded-2xl border border-line-soft bg-panel/70 p-3">
        <p className="truncate text-sm text-chalk">{user.name}</p>
        <p className="truncate text-[11px] text-dim">{user.email}</p>
        <div className="mt-2 flex items-center justify-between">
          <span className="rounded-full border border-line px-2 py-0.5 text-[10px] uppercase tracking-wide text-mist">
            {roleLabels[user.role]}
          </span>
          <form action={signOutAction}>
            <button type="submit" className="flex items-center gap-1 text-[11px] text-dim transition-colors hover:text-rose">
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </form>
        </div>
      </div>
    </nav>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="hidden border-r border-line-soft bg-[#0c0f13] p-4 lg:block">{nav}</aside>

      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line-soft bg-ink/85 px-4 py-3 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-lg border border-line p-2 text-mist">
            <Menu className="h-4 w-4" />
          </button>
          <span className="text-sm font-semibold">Kestrel</span>
          <span className="ml-auto text-[11px] text-dim">{user.companyName}</span>
        </header>

        {open ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
            <div className="absolute left-0 top-0 h-full w-72 border-r border-line bg-[#0c0f13] p-4">
              <button onClick={() => setOpen(false)} className="mb-4 ml-auto flex rounded-lg border border-line p-1.5 text-mist">
                <X className="h-4 w-4" />
              </button>
              {nav}
            </div>
          </div>
        ) : null}

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
