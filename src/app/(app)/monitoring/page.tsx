"use client";

import * as React from "react";
import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  Clock,
  Globe,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogBody, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/ui/confirm";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonCard } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { cn, formatDurationMs, formatRelative, formatUptime } from "@/lib/utils";
import type { MonitorDto, MonitorStatus } from "@/lib/types";

const STATUS_META: Record<MonitorStatus, { label: string; variant: "success" | "danger" | "warning" | "neutral"; dot: string }> = {
  up: { label: "Online", variant: "success", dot: "bg-success" },
  down: { label: "Offline", variant: "danger", dot: "bg-danger" },
  paused: { label: "Paused", variant: "neutral", dot: "bg-text-tertiary" },
  unknown: { label: "Pending", variant: "warning", dot: "bg-warning" },
};

function MonitorCard({ monitor, onEdit, onToggle, onDelete, onCheck }: {
  monitor: MonitorDto;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
  onCheck: () => void;
}) {
  const status = STATUS_META[monitor.status];
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="card group relative flex flex-col p-5 transition-colors hover:border-border-strong"
    >
      <div className="flex items-start justify-between gap-3">
        <Link href={`/monitoring/${monitor.id}`} className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <span className={cn("size-2.5 shrink-0 rounded-full", status.dot, monitor.status === "down" && "animate-pulse-dot")} />
            <h3 className="truncate text-[0.9375rem] font-semibold tracking-[-0.01em] text-text transition-colors group-hover:text-accent">
              {monitor.name}
            </h3>
          </div>
          <p className="mt-1 truncate pl-5 text-[0.75rem] text-text-tertiary">{monitor.url}</p>
        </Link>
        <div className="flex items-center gap-1">
          <Badge variant={status.variant}>{status.label}</Badge>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="rounded-md p-1 text-text-tertiary opacity-0 transition-opacity hover:bg-surface-2 hover:text-text group-hover:opacity-100">
                <MoreHorizontal className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onCheck}><RefreshCw className="size-3.5" />{tr("a.2c872e677f")}</DropdownMenuItem>
              <DropdownMenuItem onClick={onEdit}><Pencil className="size-3.5" />{tr("a.7dce122004")}</DropdownMenuItem>
              <DropdownMenuItem onClick={onToggle}>
                {monitor.enabled ? <><Pause className="size-3.5" />{tr("a.ea0ac313bf")}</> : <><Play className="size-3.5" />{tr("a.eaa927ebc6")}</>}
              </DropdownMenuItem>
              <DropdownMenuItem destructive onClick={onDelete}><Trash2 className="size-3.5" />{tr("a.f2a6c498fb")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {monitor.description && <p className="mt-2.5 line-clamp-2 text-[0.8125rem] text-text-secondary">{monitor.description}</p>}

      <div className="mt-4 grid grid-cols-3 gap-2">
        <div className="rounded-[9px] bg-surface-2 px-3 py-2">
          <p className="text-[0.625rem] font-medium uppercase tracking-wider text-text-tertiary">{tr("a.d64ed3e9c1")}</p>
          <p className="mt-0.5 text-[0.875rem] font-semibold tabular-nums text-text">{formatDurationMs(monitor.lastResponseMs)}</p>
        </div>
        <div className="rounded-[9px] bg-surface-2 px-3 py-2">
          <p className="text-[0.625rem] font-medium uppercase tracking-wider text-text-tertiary">{tr("a.d0ecc25ff2")}</p>
          <p className="mt-0.5 text-[0.875rem] font-semibold tabular-nums text-text">{formatUptime(monitor.uptimePercent ?? null)}</p>
        </div>
        <div className="rounded-[9px] bg-surface-2 px-3 py-2">
          <p className="text-[0.625rem] font-medium uppercase tracking-wider text-text-tertiary">{tr("a.d16dd01adf")}</p>
          <p className="mt-0.5 text-[0.875rem] font-semibold tabular-nums text-text">{monitor.intervalSec >= 3600 ? `${monitor.intervalSec / 3600}h` : `${Math.round(monitor.intervalSec / 60)}m`}</p>
        </div>
      </div>

      <div className="mt-3.5 flex items-center justify-between border-t border-border pt-3 text-[0.6875rem] text-text-tertiary">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="size-3.5" /> {monitor.lastCheckAt ? `Checked ${formatRelative(monitor.lastCheckAt)}` : tr("a.883ac3fd8c")}
        </span>
        {monitor.checkSsl && monitor.sslExpiresAt && (
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className={cn("size-3.5", monitor.sslValid ? "text-success" : "text-danger")} />
            SSL {formatRelative(monitor.sslExpiresAt)}
          </span>
        )}
      </div>

      {monitor.status === "down" && monitor.lastError && (
        <p className="mt-2.5 rounded-[8px] bg-danger-soft px-2.5 py-1.5 text-[0.6875rem] text-danger">{monitor.lastError}</p>
      )}
    </motion.div>
  );
}

interface MonitorForm {
  name: string;
  url: string;
  description: string;
  intervalSec: number;
  expectedStatus: number;
  checkSsl: boolean;
  notifyOnDown: boolean;
  notifyOnUp: boolean;
}

const DEFAULT_FORM: MonitorForm = {
  name: "",
  url: "",
  description: "",
  intervalSec: 300,
  expectedStatus: 200,
  checkSsl: true,
  notifyOnDown: true,
  notifyOnUp: true,
};

function MonitorDialog({
  open,
  onOpenChange,
  monitor,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  monitor: MonitorDto | null;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = React.useState<MonitorForm>(DEFAULT_FORM);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setForm(
        monitor
          ? {
              name: monitor.name,
              url: monitor.url,
              description: monitor.description,
              intervalSec: monitor.intervalSec,
              expectedStatus: monitor.expectedStatus,
              checkSsl: monitor.checkSsl,
              notifyOnDown: monitor.notifyOnDown,
              notifyOnUp: monitor.notifyOnUp,
            }
          : DEFAULT_FORM
      );
    }
  }, [open, monitor]);

  async function save() {
    if (!form.name.trim() || !form.url.trim()) {
      toast.warning(tr("a.13df578351"), tr("a.654e69877c"));
      return;
    }
    setSaving(true);
    try {
      if (monitor) {
        await api.patch(`/api/monitors/${monitor.id}`, form);
        toast.success(tr("a.3d06f6c5a9"));
      } else {
        await api.post("/api/monitors", form);
        toast.success(tr("a.cf314092ff"));
      }
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error("Could not save the monitor", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={monitor ? tr("a.b90a660758") : tr("a.82a1bdcafb")}
        description={tr("a.d2468e6d1c")}
      >
        <DialogBody className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[0.8125rem] font-medium">{tr("a.49ee308734")}</label>
            <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder={tr("a.339e247d55")} autoFocus />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[0.8125rem] font-medium">{tr("a.e6b391a8d2")}</label>
            <Input value={form.url} onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))} placeholder="https://example.com" />
            <p className="text-[0.6875rem] text-text-tertiary">Only public HTTP/HTTPS addresses are allowed (SSRF protection).</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[0.8125rem] font-medium">{tr("a.b5a7adde1a")}</label>
            <Textarea rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Optional" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">{tr("a.e77aee61e2")}</label>
              <Select value={String(form.intervalSec)} onValueChange={(v) => setForm((f) => ({ ...f, intervalSec: Number(v) }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="60">{tr("a.5f86190bdd")}</SelectItem>
                  <SelectItem value="300">{tr("a.e2f640bf5d")}</SelectItem>
                  <SelectItem value="900">{tr("a.cb2531191d")}</SelectItem>
                  <SelectItem value="1800">{tr("a.4f6969a709")}</SelectItem>
                  <SelectItem value="3600">{tr("a.02fd27d295")}</SelectItem>
                  <SelectItem value="21600">{tr("a.ccd21fd3ff")}</SelectItem>
                  <SelectItem value="86400">{tr("a.c512b68543")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">{tr("a.f43b3810c1")}</label>
              <Input
                type="number"
                value={form.expectedStatus}
                onChange={(e) => setForm((f) => ({ ...f, expectedStatus: Number(e.target.value) || 200 }))}
              />
            </div>
          </div>
          <div className="flex flex-col gap-3 rounded-[10px] border border-border p-3.5">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="text-[0.8125rem] text-text">{tr("a.1c1c8d3750")}</span>
              <Switch checked={form.checkSsl} onCheckedChange={(v) => setForm((f) => ({ ...f, checkSsl: v }))} />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="text-[0.8125rem] text-text">{tr("a.31452248e0")}</span>
              <Switch checked={form.notifyOnDown} onCheckedChange={(v) => setForm((f) => ({ ...f, notifyOnDown: v }))} />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="text-[0.8125rem] text-text">{tr("a.cd2d9d975b")}</span>
              <Switch checked={form.notifyOnUp} onCheckedChange={(v) => setForm((f) => ({ ...f, notifyOnUp: v }))} />
            </label>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={saving}>{tr("a.ea4788705e")}</Button>
          <Button onClick={() => void save()} loading={saving}>{monitor ? tr("a.daa6b483e9") : tr("a.f96cbe7327")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function MonitoringPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { data, loading, refetch } = useApi<{ monitors: MonitorDto[] }>("/api/monitors", { pollMs: 30000 });

  const [query, setQuery] = React.useState("");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<MonitorDto | null>(null);
  const [deleting, setDeleting] = React.useState<MonitorDto | null>(null);
  const [deleteLoading, setDeleteLoading] = React.useState(false);

  React.useEffect(() => {
    if (searchParams.get("new") === "1") {
      setEditing(null);
      setDialogOpen(true);
    }
  }, [searchParams]);

  const monitors = (data?.monitors ?? []).filter((m) =>
    (m.name + m.url).toLowerCase().includes(query.toLowerCase())
  );
  const upCount = (data?.monitors ?? []).filter((m) => m.status === "up").length;
  const downCount = (data?.monitors ?? []).filter((m) => m.status === "down").length;

  async function toggleMonitor(m: MonitorDto) {
    try {
      await api.patch(`/api/monitors/${m.id}`, { enabled: !m.enabled });
      toast.success(m.enabled ? tr("a.dcd458367d") : tr("a.3aeefc7e89"));
      void refetch();
    } catch (err) {
      toast.error("Could not update the monitor", err instanceof Error ? err.message : undefined);
    }
  }

  async function checkNow(m: MonitorDto) {
    try {
      await api.post(`/api/monitors/${m.id}/checks`);
      toast.success(tr("a.58b67376fe"), `${m.name} has been checked.`);
      void refetch();
    } catch (err) {
      toast.error(tr("a.85e5e1c789"), err instanceof Error ? err.message : undefined);
    }
  }

  async function deleteMonitor() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/api/monitors/${deleting.id}`);
      toast.success(tr("a.81b10ba8e1"));
      setDeleting(null);
      void refetch();
    } catch (err) {
      toast.error("Could not delete the monitor", err instanceof Error ? err.message : undefined);
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Monitoring"
        description="Server-side availability, response time, DNS and SSL checks — running 24/7 in the background."
        actions={
          <Button onClick={() => { setEditing(null); setDialogOpen(true); }}>
            <Plus />{tr("a.c9bf00d6ab")}</Button>
        }
      />

      {/* Summary strip */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="card flex items-center gap-3 p-4">
          <span className="flex size-9 items-center justify-center rounded-full bg-success-soft"><Globe className="size-4.5 text-success" /></span>
          <div>
            <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">{tr("a.54f664c70c")}</p>
            <p className="text-lg font-semibold tabular-nums text-text">{upCount}</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="flex size-9 items-center justify-center rounded-full bg-danger-soft"><AlertTriangle className="size-4.5 text-danger" /></span>
          <div>
            <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">{tr("a.8d9da4bc0e")}</p>
            <p className="text-lg font-semibold tabular-nums text-text">{downCount}</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 p-4">
          <span className="flex size-9 items-center justify-center rounded-full bg-accent-soft"><Activity className="size-4.5 text-accent" /></span>
          <div>
            <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">{tr("a.e20825ebcb")}</p>
            <p className="text-lg font-semibold tabular-nums text-text">{data?.monitors.length ?? 0}</p>
          </div>
        </div>
      </div>

      <div className="mb-5 w-full max-w-xs">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("a.2123f92842")} icon={<Search />} />
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : monitors.length === 0 ? (
        <EmptyState
          icon={Globe}
          title={query ? tr("a.dbcda8e7c6") : tr("a.0fb417cad4")}
          description={query ? tr("a.7f51a220d2") : tr("a.e556c28713")}
          action={!query ? <Button onClick={() => { setEditing(null); setDialogOpen(true); }}><Plus />{tr("a.c9bf00d6ab")}</Button> : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {monitors.map((m) => (
            <MonitorCard
              key={m.id}
              monitor={m}
              onEdit={() => { setEditing(m); setDialogOpen(true); }}
              onToggle={() => void toggleMonitor(m)}
              onDelete={() => setDeleting(m)}
              onCheck={() => void checkNow(m)}
            />
          ))}
        </div>
      )}

      <MonitorDialog
        open={dialogOpen}
        onOpenChange={(v) => { setDialogOpen(v); if (!v) router.replace("/monitoring"); }}
        monitor={editing}
        onSaved={() => void refetch()}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete monitor "${deleting?.name}"?`}
        description={tr("a.c2def5d44d")}
        confirmLabel={tr("a.f9fcefd002")}
        destructive
        loading={deleteLoading}
        onConfirm={deleteMonitor}
      />
    </>
  );
}
