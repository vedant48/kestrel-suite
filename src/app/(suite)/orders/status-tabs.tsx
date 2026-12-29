"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/cn";

const tabs = ["all", "submitted", "approved", "packed", "dispatched", "delivered", "draft", "rejected", "cancelled"];

export function StatusTabs() {
  const params = useSearchParams();
  const pathname = usePathname();
  const active = params.get("status") ?? "all";

  return (
    <div className="flex gap-1 overflow-x-auto border-b border-line-soft px-3 py-2">
      {tabs.map((tab) => {
        const next = new URLSearchParams(params.toString());
        if (tab === "all") next.delete("status");
        else next.set("status", tab);
        next.delete("page");
        return (
          <Link
            key={tab}
            href={`${pathname}?${next.toString()}`}
            className={cn(
              "whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px] capitalize transition-colors",
              active === tab ? "bg-panel-2 text-chalk" : "text-dim hover:text-mist",
            )}
          >
            {tab}
          </Link>
        );
      })}
    </div>
  );
}
