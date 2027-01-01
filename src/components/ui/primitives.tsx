import { cn } from "@/lib/cn";
import type { HTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("card-surface", className)} {...props} />;
}

export function CardHeader({ title, hint, action }: { title: ReactNode; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line-soft px-4 py-3">
      <div>
        <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-chalk">{title}</h2>
        {hint ? <p className="mt-0.5 text-[11px] text-dim">{hint}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-9 w-full min-w-0 max-w-full rounded-lg border border-line bg-panel px-3 text-sm text-chalk placeholder:text-dim focus-ring",
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-9 w-full min-w-0 max-w-full rounded-lg border border-line bg-panel px-3 text-sm text-chalk focus-ring appearance-none pr-8",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Label({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-dim">
      {children}
    </label>
  );
}

const tones = {
  neutral: "bg-panel-2 text-mist border-line",
  amber: "bg-amber-soft text-amber border-[#5a441b]",
  mint: "bg-mint-soft text-mint border-[#1d4a39]",
  rose: "bg-rose-soft text-rose border-[#5a2a2d]",
  sky: "bg-[#152333] text-sky border-[#22394f]",
  dim: "bg-transparent text-dim border-line",
} as const;

export type Tone = keyof typeof tones;

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-6 py-16 text-center">
      <p className="text-sm font-medium text-chalk">{title}</p>
      {hint ? <p className="max-w-sm text-xs text-dim">{hint}</p> : null}
    </div>
  );
}
