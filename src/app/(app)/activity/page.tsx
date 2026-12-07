"use client";

import * as React from "react";
import { Activity, Filter, Search } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonTable } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useApi } from "@/hooks/use-api";
import { cn, formatDateTime, formatRelative, ROLE_LABELS } from "@/lib/utils";
import type { ActivityDto, UserDto } from "@/lib/types";

const ACTION_META: Record<string, { label: string; variant: "accent" | "info" | "success" | "warning" | "danger" | "neutral" }> = {
  "auth.login": { label: "Signed in", variant: "success" },
  "auth.logout": { label: "Signed out", variant: "neutral" },
  "auth.password_changed": { label: "Changed password", variant: "warning" },
  "auth.sessions_revoked": { label: "Revoked sessions", variant: "warning" },
  "auth.session_revoked": { label: "Revoked a session", variant: "warning" },
  "project.created": { label: "Created project", variant: "accent" },
  "project.updated": { label: "Updated project", variant: "info" },
  "project.deleted": { label: "Deleted project", variant: "danger" },
  "project.member_added": { label: "Added project member", variant: "info" },
  "project.member_removed": { label: "Removed project member", variant: "warning" },
  "board.created": { label: "Created board", variant: "accent" },
  "board.updated": { label: "Updated board", variant: "info" },
  "board.archived": { label: "Archived board", variant: "neutral" },
  "board.unarchived": { label: "Restored board", variant: "info" },
  "board.deleted": { label: "Deleted board", variant: "danger" },
  "column.created": { label: "Created column", variant: "info" },
  "column.updated": { label: "Updated column", variant: "info" },
  "column.deleted": { label: "Deleted column", variant: "danger" },
  "card.created": { label: "Created task", variant: "accent" },
  "card.updated": { label: "Updated task", variant: "info" },
  "card.deleted": { label: "Deleted task", variant: "danger" },
  "card.attachment_added": { label: "Attached a file", variant: "info" },
  "wiki.created": { label: "Created wiki page", variant: "accent" },
  "wiki.updated": { label: "Edited wiki page", variant: "info" },
  "wiki.deleted": { label: "Deleted wiki page", variant: "danger" },
  "monitor.created": { label: "Added monitored site", variant: "accent" },
  "monitor.updated": { label: "Updated monitor", variant: "info" },
  "monitor.deleted": { label: "Deleted monitor", variant: "danger" },
  "monitor.down": { label: "Site went down", variant: "danger" },
  "monitor.up": { label: "Site recovered", variant: "success" },
  "user.invited": { label: "Invited teammate", variant: "accent" },
  "user.invite_revoked": { label: "Revoked invitation", variant: "warning" },
  "user.invite_accepted": { label: "Joined the team", variant: "success" },
  "user.role_changed": { label: "Changed role", variant: "warning" },
  "user.blocked": { label: "Blocked user", variant: "danger" },
  "user.unblocked": { label: "Unblocked user", variant: "success" },
  "user.updated": { label: "Updated user", variant: "info" },
  "user.deleted": { label: "Deleted user", variant: "danger" },
  "profile.update": { label: "Updated profile", variant: "info" },
  "profile.avatar_updated": { label: "Updated avatar", variant: "info" },
  "settings.update": { label: "Changed settings", variant: "warning" },
};

function actionMeta(action: string) {
  return (
    ACTION_META[action] ?? {
      label: action.replace(/\./g, " · "),
      variant: "neutral" as const,
    }
  );
}

export default function ActivityPage() {
  const [limit, setLimit] = React.useState(50);
  const { data, loading, refetch } = useApi<{ rows: ActivityDto[] }>(`/api/activity?limit=${limit}`);
  const teamApi = useApi<{ users: UserDto[] }>("/api/team");
  const [userFilter, setUserFilter] = React.useState("all");
  const [query, setQuery] = React.useState("");

  const rows = (data?.rows ?? []).filter((r) => {
    const matchesUser = userFilter === "all" || r.user?.id === userFilter;
    const haystack = `${r.action} ${r.entityName ?? ""} ${r.user?.name ?? ""} ${r.user?.login ?? ""}`.toLowerCase();
    return matchesUser && haystack.includes(query.toLowerCase());
  });

  return (
    <>
      <PageHeader
        title="Activity log"
        description="Audit trail of all significant actions across the platform. Entries are append-only."
      />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="w-full max-w-xs">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search activity…" icon={<Search />} />
        </div>
        <Select value={userFilter} onValueChange={setUserFilter}>
          <SelectTrigger className="w-full sm:w-56">
            <Filter className="size-3.5" />
            <SelectValue placeholder="All users" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All users</SelectItem>
            {(teamApi.data?.users ?? []).map((u) => (
              <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading && !data ? (
        <SkeletonTable rows={8} />
      ) : rows.length === 0 ? (
        <EmptyState icon={Activity} title="No activity found" description="Actions will appear here as your team works." />
      ) : (
        <>
          <div className="card overflow-hidden">
            <div className="divide-y divide-border">
              {rows.map((r) => {
                const meta = actionMeta(r.action);
                return (
                  <div key={r.id} className="flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-surface-2/50 sm:px-5">
                    <Avatar name={r.user?.name ?? "System"} className="size-8 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[0.8125rem] text-text">
                          <span className="font-semibold">{r.user?.name ?? "System"}</span>
                          <span className="text-text-secondary"> — </span>
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                        </p>
                        {r.entityName && (
                          <span className="max-w-[240px] truncate text-[0.75rem] text-text-secondary">
                            “{r.entityName}”
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[0.6875rem] text-text-tertiary">
                        {formatDateTime(r.createdAt)} · {formatRelative(r.createdAt)}
                        {r.ip ? ` · from ${r.ip}` : ""}
                      </p>
                    </div>
                    {r.user && (
                      <Badge variant="neutral" className="hidden sm:inline-flex">
                        {ROLE_LABELS[r.user.role]}
                      </Badge>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          {rows.length >= limit && (
            <div className="mt-4 flex justify-center">
              <Button variant="secondary" onClick={() => setLimit((l) => l + 50)}>
                Load more
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
