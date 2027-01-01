"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BarChart3, Boxes, ClipboardList, ExternalLink, LogOut, Menu, Settings, Sparkles, Store, X } from "lucide-react";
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

  const navSections = (
    <div className="flex flex-col gap-6 pb-2">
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
          {user.role === "admin" ? (
            <li>
              <Link
                href="/settings"
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors",
                  pathname.startsWith("/settings") ? "bg-panel-2 text-chalk" : "text-mist hover:bg-panel hover:text-chalk",
                )}
              >
                <Settings className="h-4 w-4" strokeWidth={1.7} />
                Settings
              </Link>
            </li>
          ) : null}
          {/*
            The Aurea brand page is public and sits outside the signed-in shell.
            Without an entry here nobody browsing the app ever finds it.
          */}
          <li>
            <a
              href="/brand"
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-mist transition-colors hover:bg-panel hover:text-chalk"
            >
              <ExternalLink className="h-4 w-4" strokeWidth={1.7} />
              Aurea brand page
            </a>
          </li>
        </ul>
      </div>
    </div>
  );

  // Kept out of the scrolling area: on a phone this has to stay reachable.
  const userBlock = (
    <div className="rounded-xl border border-line-soft bg-panel/70 p-3">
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
  );

  return (
    <div className="min-h-dvh lg:grid lg:h-dvh lg:grid-cols-[248px_1fr] lg:overflow-hidden">
      {/*
        The sidebar is a viewport-height column on desktop, not a tall column the
        page scrolls past. Only the nav list scrolls, so the app switcher at the
        top and the user block at the bottom stay where they are even on a short
        laptop screen.
      */}
      <aside className="hidden border-r border-line-soft bg-[#0c0f13] p-4 lg:flex lg:h-dvh lg:flex-col lg:gap-6 lg:overflow-hidden">
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">{navSections}</div>
        <div className="shrink-0">{userBlock}</div>
      </aside>

      <div className="flex flex-col lg:h-dvh lg:min-h-0 lg:overflow-y-auto">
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
            {/*
              A flex column at 100dvh, not 100%: on a phone the browser chrome makes
              100% taller than what you can actually see, which is why the user block
              and the sign-out button were falling off the bottom of the drawer.
              The middle scrolls, the user block stays pinned, and the bottom padding
              clears the home indicator on an iPhone.
            */}
            <div
              className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-line bg-[#0c0f13]"
              style={{ height: "100dvh", paddingBottom: "env(safe-area-inset-bottom)" }}
            >
              <div className="flex items-center justify-between px-4 pb-2 pt-4">
                <span className="text-[11px] uppercase tracking-[0.18em] text-dim">Menu</span>
                <button onClick={() => setOpen(false)} className="flex rounded-lg border border-line p-1.5 text-mist">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-4">{navSections}</div>
              <div className="px-4 pb-3 pt-3">{userBlock}</div>
            </div>
          </div>
        ) : null}

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
