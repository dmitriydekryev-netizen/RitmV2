"use client";

import * as React from "react";
import { tr } from "@/lib/i18n";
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
  "auth.login": { label: tr("a.8a84bf5a98"), variant: "success" },
  "auth.logout": { label: tr("a.e8e1a9b929"), variant: "neutral" },
  "auth.password_changed": { label: tr("a.a0a9abbdc8"), variant: "warning" },
  "auth.sessions_revoked": { label: tr("a.0d324c2098"), variant: "warning" },
  "auth.session_revoked": { label: tr("a.f73db2d0c0"), variant: "warning" },
  "project.created": { label: tr("a.8def48b42a"), variant: "accent" },
  "project.updated": { label: tr("a.c0ce88ee96"), variant: "info" },
  "project.deleted": { label: tr("a.a3c2932a81"), variant: "danger" },
  "project.member_added": { label: tr("a.527707c013"), variant: "info" },
  "project.member_removed": { label: tr("a.697c96459c"), variant: "warning" },
  "board.created": { label: tr("a.9959aa8cae"), variant: "accent" },
  "board.updated": { label: tr("a.a6be3b5eef"), variant: "info" },
  "board.archived": { label: tr("a.da550b5b36"), variant: "neutral" },
  "board.unarchived": { label: tr("a.1ffb2f0881"), variant: "info" },
  "board.deleted": { label: tr("a.56d7a2fd14"), variant: "danger" },
  "column.created": { label: tr("a.4e789e5e4c"), variant: "info" },
  "column.updated": { label: tr("a.3bd39a6dcc"), variant: "info" },
  "column.deleted": { label: tr("a.4368bda318"), variant: "danger" },
  "card.created": { label: tr("a.9b3aa1692c"), variant: "accent" },
  "card.updated": { label: tr("a.3d02de5847"), variant: "info" },
  "card.deleted": { label: tr("a.0123d2d944"), variant: "danger" },
  "card.attachment_added": { label: tr("a.ffe10ba9a4"), variant: "info" },
  "wiki.created": { label: tr("a.b2542450c2"), variant: "accent" },
  "wiki.updated": { label: tr("a.1915a0e377"), variant: "info" },
  "wiki.deleted": { label: tr("a.d3666fae01"), variant: "danger" },
  "monitor.created": { label: tr("a.44c4b309b3"), variant: "accent" },
  "monitor.updated": { label: tr("a.be24ac13f9"), variant: "info" },
  "monitor.deleted": { label: tr("a.ce939a1d10"), variant: "danger" },
  "monitor.down": { label: tr("a.70fbdc72c3"), variant: "danger" },
  "monitor.up": { label: tr("a.c6c53395f4"), variant: "success" },
  "user.invited": { label: tr("a.ca4a5fbd49"), variant: "accent" },
  "user.invite_revoked": { label: tr("a.5516554916"), variant: "warning" },
  "user.invite_accepted": { label: tr("a.071b330a32"), variant: "success" },
  "user.role_changed": { label: tr("a.a26b642756"), variant: "warning" },
  "user.blocked": { label: tr("a.e13851c02e"), variant: "danger" },
  "user.unblocked": { label: tr("a.3b502819e3"), variant: "success" },
  "user.updated": { label: tr("a.f64ff3c172"), variant: "info" },
  "user.deleted": { label: tr("a.cd00688569"), variant: "danger" },
  "profile.update": { label: tr("a.abd8bdaac0"), variant: "info" },
  "profile.avatar_updated": { label: tr("a.0ba049d145"), variant: "info" },
  "settings.update": { label: tr("a.a9b52388b6"), variant: "warning" },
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
        title={tr("a.d1e66f011e")}
        description={tr("a.e2abcbb9d5")}
      />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="w-full max-w-xs">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("a.7f18a32ac9")} icon={<Search />} />
        </div>
        <Select value={userFilter} onValueChange={setUserFilter}>
          <SelectTrigger className="w-full sm:w-56">
            <Filter className="size-3.5" />
            <SelectValue placeholder={tr("a.0d603cecbd")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{tr("a.0d603cecbd")}</SelectItem>
            {(teamApi.data?.users ?? []).map((u) => (
              <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading && !data ? (
        <SkeletonTable rows={8} />
      ) : rows.length === 0 ? (
        <EmptyState icon={Activity} title={tr("a.d0dd60c75f")} description={tr("a.c5b7514a9c")} />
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
