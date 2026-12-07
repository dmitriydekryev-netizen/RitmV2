"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Globe,
  RefreshCw,
  Shield,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoader } from "@/components/ui/spinner";
import { SkeletonCard } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { cn, formatDateTime, formatDurationMs, formatRelative, formatUptime } from "@/lib/utils";
import type { IncidentDto, MonitorDto, SiteCheckDto } from "@/lib/types";

interface ChecksPayload {
  hours: number;
  stats: {
    total: number;
    up: number;
    down: number;
    uptimePercent: number | null;
    avgResponseMs: number | null;
    downtimeSec: number;
  };
  checks: SiteCheckDto[];
}

interface MonitorPayload {
  monitor: MonitorDto;
  incidents: IncidentDto[];
}

function formatDowntime(sec: number): string {
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m`;
  return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`;
}

const PERIODS = [
  { hours: 24, label: "24 hours" },
  { hours: 24 * 7, label: "7 days" },
  { hours: 24 * 30, label: "30 days" },
  { hours: 24 * 90, label: "90 days" },
];

export default function MonitorDetailPage() {
  const params = useParams<{ id: string }>();
  const toast = useToast();
  const monitorApi = useApi<MonitorPayload>(params.id ? `/api/monitors/${params.id}` : null, { pollMs: 30000 });
  const [hours, setHours] = React.useState(24);
  const checksApi = useApi<ChecksPayload>(params.id ? `/api/monitors/${params.id}/checks?hours=${hours}` : null);

  const monitor = monitorApi.data?.monitor;
  const incidents = monitorApi.data?.incidents ?? [];
  const stats = checksApi.data?.stats;

  async function checkNow() {
    if (!monitor) return;
    try {
      await api.post(`/api/monitors/${monitor.id}/checks`);
      toast.success("Check completed");
      void monitorApi.refetch();
      void checksApi.refetch();
    } catch (err) {
      toast.error("Check failed", err instanceof Error ? err.message : undefined);
    }
  }

  if (monitorApi.loading && !monitor) return <PageLoader label="Loading monitor…" />;
  if (!monitor) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Monitor not found"
        description={monitorApi.error ?? "It may have been deleted."}
        action={<Button asChild variant="secondary"><Link href="/monitoring"><ArrowLeft /> Back to monitoring</Link></Button>}
      />
    );
  }

  const isUp = monitor.status === "up";
  const chartData = (checksApi.data?.checks ?? [])
    .filter((c) => c.responseMs != null)
    .map((c) => ({
      time: new Date(c.checkedAt).toLocaleString("en-GB", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }),
      response: c.responseMs,
      ok: c.ok,
    }));

  return (
    <>
      <Link href="/monitoring" className="mb-4 inline-flex items-center gap-1.5 text-[0.8125rem] text-text-secondary transition-colors hover:text-text">
        <ArrowLeft className="size-4" /> All sites
      </Link>

      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <span className={cn("size-3 rounded-full", isUp ? "bg-success" : monitor.status === "down" ? "bg-danger animate-pulse-dot" : "bg-warning")} />
            {monitor.name}
          </span>
        }
        description={monitor.url}
        actions={
          <Button variant="secondary" onClick={() => void checkNow()}>
            <RefreshCw /> Check now
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="card p-4">
          <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">Status</p>
          <div className="mt-1.5">
            <Badge variant={isUp ? "success" : monitor.status === "down" ? "danger" : "warning"}>
              {isUp ? "Online" : monitor.status === "down" ? "Offline" : "Pending"}
            </Badge>
          </div>
        </div>
        <div className="card p-4">
          <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">Response time</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-text">{formatDurationMs(monitor.lastResponseMs)}</p>
        </div>
        <div className="card p-4">
          <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">Uptime (period)</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-text">{formatUptime(stats?.uptimePercent ?? null)}</p>
        </div>
        <div className="card p-4">
          <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">Avg response</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-text">{formatDurationMs(stats?.avgResponseMs ?? null)}</p>
        </div>
        <div className="card p-4">
          <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">Downtime (period)</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-text">{formatDowntime(stats?.downtimeSec ?? 0)}</p>
        </div>
      </div>

      {/* SSL + details */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-[0.8125rem] font-semibold text-text">Response time</p>
            <div className="flex items-center gap-1 rounded-[9px] border border-border p-0.5">
              {PERIODS.map((p) => (
                <button
                  key={p.hours}
                  onClick={() => setHours(p.hours)}
                  className={cn(
                    "rounded-[7px] px-2.5 py-1 text-[0.6875rem] font-medium transition-colors",
                    hours === p.hours ? "bg-accent-soft text-accent-soft-text" : "text-text-secondary hover:text-text"
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          {checksApi.loading && !checksApi.data ? (
            <SkeletonCard />
          ) : chartData.length === 0 ? (
            <p className="py-12 text-center text-[0.8125rem] text-text-tertiary">No check data for this period yet.</p>
          ) : (
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="time" tickLine={false} axisLine={false} minTickGap={40} />
                  <YAxis tickLine={false} axisLine={false} width={52} unit="ms" />
                  <ChartTooltip
                    contentStyle={{
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      borderRadius: 10,
                      fontSize: 12,
                      color: "var(--text)",
                    }}
                  />
                  <Line type="monotone" dataKey="response" name="Response" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <div className="card p-5">
            <p className="mb-3 text-[0.8125rem] font-semibold text-text">SSL certificate</p>
            {monitor.sslExpiresAt ? (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2.5">
                  {monitor.sslValid ? (
                    <Shield className="size-5 text-success" />
                  ) : (
                    <ShieldAlert className="size-5 text-danger" />
                  )}
                  <div>
                    <p className="text-[0.8125rem] font-medium text-text">
                      {monitor.sslValid ? "Valid certificate" : "Certificate problem"}
                    </p>
                    <p className="text-[0.6875rem] text-text-secondary">
                      Issued by {monitor.sslIssuer ?? "unknown authority"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-[9px] bg-surface-2 px-3 py-2 text-[0.75rem]">
                  <span className="text-text-secondary">Expires</span>
                  <span className="font-medium text-text">{formatDateTime(monitor.sslExpiresAt)}</span>
                </div>
              </div>
            ) : (
              <p className="text-[0.8125rem] text-text-tertiary">
                {monitor.checkSsl ? "No SSL data yet — waiting for the first check." : "SSL checks are disabled for this site."}
              </p>
            )}
          </div>

          <div className="card p-5">
            <p className="mb-3 text-[0.8125rem] font-semibold text-text">Monitor details</p>
            <dl className="flex flex-col gap-2 text-[0.8125rem]">
              <div className="flex justify-between"><dt className="text-text-secondary">URL</dt><dd className="max-w-[60%] truncate text-text">{monitor.url}</dd></div>
              <div className="flex justify-between"><dt className="text-text-secondary">Interval</dt><dd className="text-text">{monitor.intervalSec >= 3600 ? `${monitor.intervalSec / 3600}h` : `${Math.round(monitor.intervalSec / 60)}m`}</dd></div>
              <div className="flex justify-between"><dt className="text-text-secondary">Expected status</dt><dd className="text-text">{monitor.expectedStatus}</dd></div>
              <div className="flex justify-between"><dt className="text-text-secondary">Last check</dt><dd className="text-text">{monitor.lastCheckAt ? formatRelative(monitor.lastCheckAt) : "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-text-secondary">Total checks</dt><dd className="tabular-nums text-text">{monitor.totalChecks}</dd></div>
              <div className="flex justify-between"><dt className="text-text-secondary">Total failures</dt><dd className="tabular-nums text-text">{monitor.totalFailures}</dd></div>
            </dl>
          </div>
        </div>
      </div>

      {/* History tabs */}
      <div className="mt-4 card p-5">
        <Tabs defaultValue="checks">
          <TabsList>
            <TabsTrigger value="checks"><Clock className="size-3.5" /> Check history</TabsTrigger>
            <TabsTrigger value="incidents"><AlertTriangle className="size-3.5" /> Incidents ({incidents.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="checks">
            {(checksApi.data?.checks ?? []).length === 0 ? (
              <p className="py-10 text-center text-[0.8125rem] text-text-tertiary">No checks recorded for this period.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Result</TableHead>
                    <TableHead>Status code</TableHead>
                    <TableHead>Response</TableHead>
                    <TableHead>DNS</TableHead>
                    <TableHead>SSL</TableHead>
                    <TableHead>Error</TableHead>
                    <TableHead>Checked at</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(checksApi.data?.checks ?? []).slice().reverse().slice(0, 50).map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        {c.ok ? (
                          <span className="inline-flex items-center gap-1.5 text-success"><CheckCircle2 className="size-4" /> OK</span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-danger"><XCircle className="size-4" /> Fail</span>
                        )}
                      </TableCell>
                      <TableCell className="tabular-nums">{c.statusCode ?? "—"}</TableCell>
                      <TableCell className="tabular-nums">{formatDurationMs(c.responseMs)}</TableCell>
                      <TableCell>{c.dnsOk ? "✓" : "✗"}</TableCell>
                      <TableCell>
                        {c.sslOk == null ? "—" : c.sslOk ? (
                          <span className="text-success">✓</span>
                        ) : (
                          <span className="text-danger">✗ {c.sslDaysLeft != null ? `(${c.sslDaysLeft}d)` : ""}</span>
                        )}
                      </TableCell>
                      <TableCell className="max-w-[240px] truncate text-text-secondary">{c.error ?? "—"}</TableCell>
                      <TableCell className="whitespace-nowrap text-text-secondary">{formatDateTime(c.checkedAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TabsContent>

          <TabsContent value="incidents">
            {incidents.length === 0 ? (
              <p className="py-10 text-center text-[0.8125rem] text-text-tertiary">No incidents — the site has been stable. 🎉</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Started</TableHead>
                    <TableHead>Resolved</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {incidents.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell className="whitespace-nowrap">{formatDateTime(i.startedAt)}</TableCell>
                      <TableCell className="whitespace-nowrap">{i.endedAt ? formatDateTime(i.endedAt) : <Badge variant="danger">Ongoing</Badge>}</TableCell>
                      <TableCell className="tabular-nums">{formatDowntime(i.durationSec ?? 0)}</TableCell>
                      <TableCell className="max-w-[320px] truncate text-text-secondary">{i.reason ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
