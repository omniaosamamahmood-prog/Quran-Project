"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type HomeActionCardProps = {
  icon: ReactNode;
  title: ReactNode;
  action: string;
  onAction: () => void;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
};

/** Home card whose primary action is a button, used for in-place playback. */
export function HomeActionCard({
  icon,
  title,
  action,
  onAction,
  disabled = false,
  children,
  className,
}: HomeActionCardProps) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        {icon}
        <div className="min-w-0 flex-1">{title}</div>
      </div>
      <div className="mt-3">{children}</div>
      <button
        type="button"
        onClick={onAction}
        disabled={disabled}
        className="mt-3 flex h-11 w-full items-center justify-center rounded-xl bg-emerald px-4 text-sm font-medium text-white transition-colors hover:bg-emerald-deep disabled:cursor-not-allowed disabled:opacity-70"
      >
        {action}
      </button>
    </section>
  );
}
