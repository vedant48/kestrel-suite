import { cn } from "@/lib/cn";
import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "subtle";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-amber text-[#171006] hover:bg-[#f6c463] border border-transparent",
  secondary: "bg-panel-2 text-chalk border border-line hover:border-[#38414c] hover:bg-[#1c222a]",
  ghost: "bg-transparent text-mist border border-transparent hover:text-chalk hover:bg-panel-2",
  danger: "bg-rose-soft text-rose border border-[#5a2a2d] hover:bg-[#4a2124]",
  subtle: "bg-transparent text-chalk border border-line hover:bg-panel-2",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px] rounded-lg gap-1.5",
  md: "h-10 px-4 text-sm rounded-xl gap-2",
  lg: "h-11 px-5 text-[15px] rounded-xl gap-2",
};

export function Button({
  className,
  variant = "secondary",
  size = "md",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center font-medium transition-colors focus-ring disabled:cursor-not-allowed disabled:opacity-45",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
}
