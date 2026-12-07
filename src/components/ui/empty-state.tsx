"use client";

import type { LucideIcon } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={cn(
        "relative flex flex-col items-center justify-center gap-3 overflow-hidden rounded-[14px] border border-dashed border-border-strong px-6 py-14 text-center",
        className
      )}
    >
      <div className="orb size-40 bg-accent-soft opacity-60" aria-hidden />
      <div className="relative flex size-14 items-center justify-center rounded-2xl bg-surface-2 text-text-tertiary shadow-sm ring-1 ring-border">
        <Icon className="size-6" strokeWidth={1.7} />
      </div>
      <div className="relative flex flex-col gap-1">
        <p className="text-sm font-semibold text-text">{title}</p>
        {description && <p className="max-w-sm text-[0.8125rem] text-text-secondary">{description}</p>}
      </div>
      {action && <div className="relative mt-2">{action}</div>}
    </motion.div>
  );
}
