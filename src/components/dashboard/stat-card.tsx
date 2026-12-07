"use client";

import type { LucideIcon } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = "neutral",
  index = 0,
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
  hint?: string;
  tone?: "neutral" | "accent" | "success" | "warning" | "danger" | "info";
  index?: number;
}) {
  const tones: Record<string, string> = {
    neutral: "text-text-secondary bg-surface-2",
    accent: "text-accent bg-accent-soft",
    success: "text-success bg-success-soft",
    warning: "text-warning bg-warning-soft",
    danger: "text-danger bg-danger-soft",
    info: "text-info bg-info-soft",
  };
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: index * 0.05, ease: "easeOut" }}
      className="card group relative overflow-hidden p-5 transition-colors hover:border-border-strong"
    >
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-1.5">
          <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">{label}</p>
          <p className="text-[1.75rem] font-semibold leading-none tracking-[-0.025em] text-text tabular-nums">
            {value}
          </p>
          {hint && <p className="text-[0.75rem] text-text-secondary">{hint}</p>}
        </div>
        <div className={cn("flex size-9 items-center justify-center rounded-[9px]", tones[tone])}>
          <Icon className="size-4.5" strokeWidth={1.9} />
        </div>
      </div>
    </motion.div>
  );
}
