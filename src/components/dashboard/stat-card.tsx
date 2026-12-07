"use client";

import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { cn } from "@/lib/utils";

/** Animated numeric counter (counts up when the value changes). */
function Counter({ value }: { value: number }) {
  const mv = useMotionValue(0);
  const spring = useSpring(mv, { stiffness: 90, damping: 18, mass: 0.6 });
  const display = useTransform(spring, (v) => Math.round(v).toString());

  React.useEffect(() => {
    mv.set(value);
  }, [value, mv]);

  return <motion.span>{display}</motion.span>;
}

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
  const numeric = typeof value === "number";
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay: index * 0.06, ease: [0.2, 0.8, 0.2, 1] }}
      className="card card-hover group relative overflow-hidden p-5"
    >
      <div
        className="pointer-events-none absolute -right-8 -top-8 size-24 rounded-full bg-accent-soft opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-70"
        aria-hidden
      />
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-1.5">
          <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">{label}</p>
          <p className="text-[1.875rem] font-semibold leading-none tracking-[-0.03em] text-text tabular-nums">
            {numeric ? <Counter value={value as number} /> : value}
          </p>
          {hint && <p className="text-[0.75rem] text-text-secondary">{hint}</p>}
        </div>
        <div
          className={cn(
            "flex size-10 items-center justify-center rounded-[11px] shadow-sm ring-1 ring-black/5 transition-transform duration-300 group-hover:scale-110",
            tones[tone]
          )}
        >
          <Icon className="size-4.5" strokeWidth={1.9} />
        </div>
      </div>
    </motion.div>
  );
}
