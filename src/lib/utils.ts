import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelative(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  const diffMs = Date.now() - d.getTime();
  const abs = Math.abs(diffMs);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (abs < minute) return rtf.format(-Math.round(diffMs / 1000), "second");
  if (abs < hour) return rtf.format(-Math.round(diffMs / minute), "minute");
  if (abs < day) return rtf.format(-Math.round(diffMs / hour), "hour");
  if (abs < 30 * day) return rtf.format(-Math.round(diffMs / day), "day");
  return formatDate(d);
}

export function formatDurationMs(ms: number | null | undefined): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function formatUptime(percent: number | null | undefined): string {
  if (percent == null) return "—";
  return `${percent.toFixed(2)}%`;
}

export function bytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export const PRIORITY_META: Record<string, { label: string; className: string }> = {
  low: { label: "Low", className: "badge-neutral" },
  medium: { label: "Medium", className: "badge-info" },
  high: { label: "High", className: "badge-warning" },
  critical: { label: "Critical", className: "badge-danger" },
};

export const PROJECT_STATUS_META: Record<string, { label: string; className: string }> = {
  planning: { label: "Planning", className: "badge-info" },
  active: { label: "Active", className: "badge-success" },
  on_hold: { label: "On hold", className: "badge-warning" },
  completed: { label: "Completed", className: "badge-neutral" },
  archived: { label: "Archived", className: "badge-neutral" },
};

export const MODULE_LABELS: Record<string, string> = {
  projects: "Projects",
  boards: "Boards",
  monitoring: "Monitoring",
  wiki: "Wiki",
  team: "Team",
  activity: "Activity",
  settings: "Settings",
};

export const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  manager: "Manager",
  employee: "Employee",
};
