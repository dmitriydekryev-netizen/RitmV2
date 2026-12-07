"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  CircleDot,
  Clock,
  FolderKanban,
  Globe,
  LayoutGrid,
  ListTodo,
  Plus,
  TrendingUp,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StatCard } from "@/components/dashboard/stat-card";
import { PageHeader } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SkeletonStats, SkeletonCard } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { useApi } from "@/hooks/use-api";
import { cn, formatRelative, PRIORITY_META } from "@/lib/utils";
import type { DashboardDto, MonitorStatus } from "@/lib/types";

const MONITOR_STATUS: Record<MonitorStatus, { label: string; className: string }> = {
  up: { label: "Online", className: "badge-success" },
  down: { label: "Offline", className: "badge-danger" },
  paused: { label: "Paused", className: "badge-neutral" },
  unknown: { label: "Pending", className: "badge-warning" },
};

const QUICK_LINKS = [
  { href: "/projects?new=1", label: "Create project", icon: FolderKanban },
  { href: "/boards?newCard=1", label: "Create task", icon: Zap },
  { href: "/boards?new=1", label: "Create board", icon: LayoutGrid },
  { href: "/monitoring?new=1", label: "Add monitored site", icon: Globe },
  { href: "/wiki?new=1", label: "Create wiki page", icon: BookOpen },
  { href: "/team?invite=1", label: "Invite teammate", icon: UserPlus },
];

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card p-5">
      <p className="mb-4 text-[0.8125rem] font-semibold text-text">{title}</p>
      <div className="h-[220px]">{children}</div>
    </div>
  );
}

export default function OverviewPage() {
  const { data, loading, error, refetch } = useApi<DashboardDto>("/api/dashboard", { pollMs: 60000 });

  if (loading && !data) {
    return (
      <>
        <PageHeader title="Overview" description="Loading your workspace…" />
        <SkeletonStats count={4} />
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        <PageHeader title="Overview" />
        <EmptyState
          icon={AlertTriangle}
          title="Failed to load the dashboard"
          description={error}
          action={<Button variant="secondary" onClick={() => void refetch()}>Retry</Button>}
        />
      </>
    );
  }

  const d = data!;

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-col">
            <span>Welcome back, {d.greeting.name}</span>
            <span className="mt-1 text-[0.8125rem] font-normal text-text-secondary">{d.greeting.date}</span>
          </span>
        }
        actions={
          <Button asChild>
            <Link href="/boards?newCard=1">
              <Plus /> New task
            </Link>
          </Button>
        }
      />

      {/* ---- Stats ---- */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={FolderKanban}
          label="Active projects"
          value={d.stats.activeProjects}
          hint={`${d.stats.totalProjects} total`}
          tone="accent"
          index={0}
        />
        <StatCard
          icon={ListTodo}
          label="Open tasks"
          value={d.stats.openTasks}
          hint={`${d.stats.completedTasks} completed`}
          tone="info"
          index={1}
        />
        <StatCard
          icon={AlertTriangle}
          label="Overdue tasks"
          value={d.stats.overdueTasks}
          hint={d.stats.overdueTasks > 0 ? "Needs attention" : "All on schedule"}
          tone={d.stats.overdueTasks > 0 ? "danger" : "success"}
          index={2}
        />
        <StatCard
          icon={Globe}
          label="Monitored sites"
          value={`${d.stats.monitorsUp}/${d.stats.monitorsTotal}`}
          hint={d.stats.monitorsDown > 0 ? `${d.stats.monitorsDown} offline` : "All systems online"}
          tone={d.stats.monitorsDown > 0 ? "danger" : "success"}
          index={3}
        />
      </div>

      {/* ---- Charts ---- */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Task dynamics — last 14 days">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={d.taskDynamics} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="gCreated" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gCompleted" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="date" tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={38} />
              <ChartTooltip
                contentStyle={{
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  fontSize: 12,
                  color: "var(--text)",
                }}
              />
              <Area type="monotone" dataKey="created" name="Created" stroke="var(--chart-2)" strokeWidth={2} fill="url(#gCreated)" />
              <Area type="monotone" dataKey="completed" name="Completed" stroke="var(--chart-1)" strokeWidth={2} fill="url(#gCompleted)" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Workspace activity — last 14 days">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.activityByDay} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="date" tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={38} />
              <ChartTooltip
                cursor={{ fill: "var(--surface-2)" }}
                contentStyle={{
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  fontSize: 12,
                  color: "var(--text)",
                }}
              />
              <Bar dataKey="count" name="Actions" fill="var(--chart-1)" radius={[5, 5, 0, 0]} maxBarSize={26} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* ---- Quick actions ---- */}
      <div className="mt-4 card p-5">
        <p className="mb-3.5 text-[0.8125rem] font-semibold text-text">Quick actions</p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
          {QUICK_LINKS.map((action) => (
            <Link
              key={action.href}
              href={action.href}
              className="group flex flex-col items-start gap-2.5 rounded-[10px] border border-border bg-surface-2 p-3.5 transition-all hover:border-border-strong hover:bg-surface hover:shadow-sm"
            >
              <span className="flex size-8 items-center justify-center rounded-[8px] bg-accent-soft text-accent transition-transform group-hover:scale-105">
                <action.icon className="size-4" strokeWidth={2} />
              </span>
              <span className="text-[0.75rem] font-medium text-text">{action.label}</span>
            </Link>
          ))}
        </div>
      </div>

      {/* ---- Bottom row ---- */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* My tasks */}
        <div className="card flex flex-col p-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[0.8125rem] font-semibold text-text">My open tasks</p>
            <Link href="/boards" className="inline-flex items-center gap-1 text-[0.75rem] font-medium text-accent hover:underline">
              Boards <ArrowRight className="size-3" />
            </Link>
          </div>
          {d.myTasks.length === 0 ? (
            <p className="py-6 text-center text-[0.8125rem] text-text-tertiary">No open tasks assigned to you.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {d.myTasks.map((t) => (
                <Link
                  key={t.id}
                  href={`/boards/${t.boardId}?card=${t.id}`}
                  className="flex items-center gap-2.5 rounded-[9px] border border-border px-3 py-2.5 transition-colors hover:border-border-strong hover:bg-surface-2"
                >
                  <CircleDot className="size-4 shrink-0 text-text-tertiary" />
                  <span className="min-w-0 flex-1 truncate text-[0.8125rem] text-text">{t.title}</span>
                  <Badge variant={PRIORITY_META[t.priority]?.className.replace("badge-", "") as never}>
                    {PRIORITY_META[t.priority]?.label}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Monitoring */}
        <div className="card flex flex-col p-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[0.8125rem] font-semibold text-text">Site monitoring</p>
            <Link href="/monitoring" className="inline-flex items-center gap-1 text-[0.75rem] font-medium text-accent hover:underline">
              All sites <ArrowRight className="size-3" />
            </Link>
          </div>
          {d.monitorOverview.length === 0 ? (
            <p className="py-6 text-center text-[0.8125rem] text-text-tertiary">No monitored sites yet.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {d.monitorOverview.map((m) => (
                <Link
                  key={m.id}
                  href={`/monitoring/${m.id}`}
                  className="flex items-center gap-2.5 rounded-[9px] border border-border px-3 py-2.5 transition-colors hover:border-border-strong hover:bg-surface-2"
                >
                  <span
                    className={cn(
                      "size-2 shrink-0 rounded-full",
                      m.status === "up" ? "bg-success" : m.status === "down" ? "bg-danger animate-pulse-dot" : "bg-warning"
                    )}
                  />
                  <span className="min-w-0 flex-1 truncate text-[0.8125rem] text-text">{m.name}</span>
                  <span className="text-[0.6875rem] tabular-nums text-text-secondary">
                    {m.responseMs != null ? `${m.responseMs} ms` : "—"}
                  </span>
                  <Badge variant={m.status === "up" ? "success" : m.status === "down" ? "danger" : "warning"}>
                    {MONITOR_STATUS[m.status].label}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Recent activity + notifications */}
        <div className="card flex flex-col p-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[0.8125rem] font-semibold text-text">Recent activity</p>
            <Link href="/activity" className="inline-flex items-center gap-1 text-[0.75rem] font-medium text-accent hover:underline">
              Log <ArrowRight className="size-3" />
            </Link>
          </div>
          {d.recentActivity.length === 0 ? (
            <p className="py-6 text-center text-[0.8125rem] text-text-tertiary">No activity yet.</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {d.recentActivity.slice(0, 7).map((a) => (
                <div key={a.id} className="flex items-start gap-2.5">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.75rem] text-text">
                      <span className="font-medium">{a.user?.name ?? "System"}</span>{" "}
                      <span className="text-text-secondary">{a.action.replace(/\./g, " · ")}</span>
                      {a.entityName && <span className="text-text-secondary"> — {a.entityName}</span>}
                    </p>
                    <p className="text-[0.6875rem] text-text-tertiary">{formatRelative(a.createdAt)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
