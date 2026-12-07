"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Globe,
  Info,
  MessageSquare,
  Trash2,
  UserPlus,
  Zap,
} from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonTable } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { cn, formatDateTime, formatRelative } from "@/lib/utils";
import type { NotificationDto } from "@/lib/types";

const TYPE_META: Record<string, { icon: React.ElementType; label: string; className: string }> = {
  task_assigned: { icon: Zap, label: "Task assigned", className: "text-info bg-info-soft" },
  task_status: { icon: Check, label: "Status change", className: "text-info bg-info-soft" },
  task_comment: { icon: MessageSquare, label: "Comment", className: "text-info bg-info-soft" },
  task_due_soon: { icon: AlertTriangle, label: "Deadline soon", className: "text-warning bg-warning-soft" },
  task_overdue: { icon: AlertTriangle, label: "Overdue", className: "text-danger bg-danger-soft" },
  site_down: { icon: Globe, label: "Site down", className: "text-danger bg-danger-soft" },
  site_up: { icon: Globe, label: "Site restored", className: "text-success bg-success-soft" },
  project_invite: { icon: UserPlus, label: "Project", className: "text-accent bg-accent-soft" },
  user_invited: { icon: UserPlus, label: "Team", className: "text-accent bg-accent-soft" },
  system: { icon: Info, label: "System", className: "text-text-secondary bg-surface-3" },
};

export default function NotificationsPage() {
  const router = useRouter();
  const toast = useToast();
  const { data, loading, refetch } = useApi<{ rows: NotificationDto[]; unread: number }>("/api/notifications?limit=100", {
    pollMs: 30000,
  });
  const [tab, setTab] = React.useState("all");

  const rows = data?.rows ?? [];
  const unreadRows = rows.filter((r) => !r.readAt);
  const visible = tab === "unread" ? unreadRows : rows;

  async function markRead(id: string) {
    try {
      await api.post(`/api/notifications/${id}/read`);
      void refetch();
    } catch {
      /* silent */
    }
  }

  async function markAllRead() {
    try {
      await api.post("/api/notifications/read-all");
      toast.success("All notifications marked as read");
      void refetch();
    } catch {
      /* silent */
    }
  }

  async function clearAll() {
    try {
      await api.delete("/api/notifications");
      toast.success("Notifications cleared");
      void refetch();
    } catch {
      /* silent */
    }
  }

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Everything that needs your attention — tasks, deadlines, site monitoring and system events."
        actions={
          <>
            <Button variant="secondary" onClick={() => void markAllRead()} disabled={unreadRows.length === 0}>
              <CheckCheck /> Mark all read
            </Button>
            <Button variant="destructive" onClick={() => void clearAll()} disabled={rows.length === 0}>
              <Trash2 /> Clear all
            </Button>
          </>
        }
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-5">
          <TabsTrigger value="all">All ({rows.length})</TabsTrigger>
          <TabsTrigger value="unread">
            Unread ({unreadRows.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value={tab}>
          {loading && !data ? (
            <SkeletonTable rows={6} />
          ) : visible.length === 0 ? (
            <EmptyState
              icon={tab === "unread" ? CheckCheck : BellOff}
              title={tab === "unread" ? "All caught up" : "No notifications"}
              description={
                tab === "unread"
                  ? "You have no unread notifications."
                  : "Notifications about tasks, sites and team events will appear here."
              }
            />
          ) : (
            <div className="card overflow-hidden">
              <div className="divide-y divide-border">
                {visible.map((n) => {
                  const meta = TYPE_META[n.type] ?? TYPE_META.system;
                  const Icon = meta.icon;
                  return (
                    <div
                      key={n.id}
                      className={cn(
                        "group flex items-start gap-3.5 px-4 py-4 transition-colors hover:bg-surface-2/50 sm:px-5",
                        !n.readAt && "bg-accent-soft/30"
                      )}
                    >
                      <span className={cn("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[10px]", meta.className)}>
                        <Icon className="size-4.5" strokeWidth={1.9} />
                      </span>
                      <button
                        className="min-w-0 flex-1 text-left"
                        onClick={() => {
                          void markRead(n.id);
                          if (n.link) router.push(n.link);
                        }}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <p className={cn("text-[0.875rem] text-text", !n.readAt ? "font-semibold" : "font-medium")}>
                            {n.title}
                          </p>
                          <Badge variant="neutral">{meta.label}</Badge>
                          {!n.readAt && <span className="size-2 rounded-full bg-accent" />}
                        </div>
                        {n.body && <p className="mt-1 line-clamp-2 text-[0.8125rem] text-text-secondary">{n.body}</p>}
                        <p className="mt-1.5 text-[0.6875rem] text-text-tertiary">
                          {formatDateTime(n.createdAt)} · {formatRelative(n.createdAt)}
                        </p>
                      </button>
                      {!n.readAt && (
                        <button
                          onClick={() => void markRead(n.id)}
                          className="mt-1 rounded-md p-1.5 text-text-tertiary opacity-0 transition-opacity hover:bg-surface-2 hover:text-text group-hover:opacity-100"
                          title="Mark as read"
                        >
                          <Check className="size-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
