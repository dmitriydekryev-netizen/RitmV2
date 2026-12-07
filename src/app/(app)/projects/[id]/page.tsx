"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  FolderKanban,
  LayoutGrid,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogBody, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoader } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { cn, formatDateTime, formatRelative, PRIORITY_META, PROJECT_STATUS_META, ROLE_LABELS } from "@/lib/utils";
import type { Priority, ProjectDto, ProjectStatus, UserDto } from "@/lib/types";

interface ProjectDetail extends ProjectDto {
  boards: Array<{ id: string; name: string; archivedAt: string | null }>;
}

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { data, loading, error, refetch } = useApi<{ project: ProjectDetail }>(params.id ? `/api/projects/${params.id}` : null);
  const activity = useApi<{ rows: Array<{ id: string; action: string; user: { name: string } | null; createdAt: string; entityName: string | null }> }>(
    params.id ? `/api/activity?limit=12` : null
  );
  const team = useApi<{ users: UserDto[] }>("/api/team");

  const [editOpen, setEditOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [addMemberOpen, setAddMemberOpen] = React.useState(false);
  const [deleteLoading, setDeleteLoading] = React.useState(false);
  const [form, setForm] = React.useState({ name: "", description: "", status: "active" as ProjectStatus, priority: "medium" as Priority, dueDate: "" });
  const [saving, setSaving] = React.useState(false);

  const project = data?.project;

  React.useEffect(() => {
    if (project) {
      setForm({
        name: project.name,
        description: project.description,
        status: project.status,
        priority: project.priority,
        dueDate: project.dueDate ? project.dueDate.slice(0, 10) : "",
      });
    }
  }, [project]);

  async function save() {
    if (!project) return;
    setSaving(true);
    try {
      await api.patch(`/api/projects/${project.id}`, {
        name: form.name.trim(),
        description: form.description.trim(),
        status: form.status,
        priority: form.priority,
        dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : null,
      });
      toast.success("Project updated");
      setEditOpen(false);
      void refetch();
    } catch (err) {
      toast.error("Could not save changes", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!project) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/api/projects/${project.id}`);
      toast.success("Project deleted");
      router.replace("/projects");
    } catch (err) {
      toast.error("Could not delete the project", err instanceof Error ? err.message : undefined);
      setDeleteLoading(false);
    }
  }

  async function addMember(userId: string) {
    if (!project) return;
    try {
      await api.post(`/api/projects/${project.id}/members`, { userId });
      toast.success("Member added");
      setAddMemberOpen(false);
      void refetch();
    } catch (err) {
      toast.error("Could not add the member", err instanceof Error ? err.message : undefined);
    }
  }

  async function removeMember(userId: string) {
    if (!project) return;
    try {
      await api.delete(`/api/projects/${project.id}/members`, { userId });
      toast.success("Member removed");
      void refetch();
    } catch (err) {
      toast.error("Could not remove the member", err instanceof Error ? err.message : undefined);
    }
  }

  if (loading && !project) return <PageLoader label="Loading project…" />;
  if (error || !project) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Project not found"
        description={error ?? "It may have been deleted."}
        action={<Button asChild variant="secondary"><Link href="/projects"><ArrowLeft /> Back to projects</Link></Button>}
      />
    );
  }

  const status = PROJECT_STATUS_META[project.status] ?? PROJECT_STATUS_META.planning;
  const priority = PRIORITY_META[project.priority] ?? PRIORITY_META.medium;
  const candidates = (team.data?.users ?? []).filter(
    (u) => u.status === "active" && !project.members?.some((m) => m.id === u.id)
  );

  return (
    <>
      <Link href="/projects" className="mb-4 inline-flex items-center gap-1.5 text-[0.8125rem] text-text-secondary transition-colors hover:text-text">
        <ArrowLeft className="size-4" /> All projects
      </Link>

      <PageHeader
        title={project.name}
        description={project.description || "No description provided."}
        actions={
          <>
            <Button variant="secondary" onClick={() => setEditOpen(true)}><Pencil /> Edit</Button>
            <Button variant="destructive" onClick={() => setDeleteOpen(true)}><Trash2 /> Delete</Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Main info */}
        <div className="flex flex-col gap-4 lg:col-span-2">
          <div className="card p-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={status.className.replace("badge-", "") as never}>{status.label}</Badge>
              <Badge variant={priority.className.replace("badge-", "") as never}>{priority.label} priority</Badge>
              <span className="ml-auto text-[0.75rem] text-text-tertiary">Updated {formatRelative(project.updatedAt)}</span>
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between text-[0.8125rem]">
                <span className="font-medium text-text">Overall progress</span>
                <span className="tabular-nums text-text-secondary">
                  {project.completedTaskCount ?? 0} / {project.taskCount ?? 0} tasks · {project.progress ?? 0}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-3">
                <div className="h-full rounded-full bg-accent transition-all duration-700" style={{ width: `${project.progress ?? 0}%` }} />
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4 border-t border-border pt-4 sm:grid-cols-4">
              <div>
                <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">Start date</p>
                <p className="mt-1 text-[0.8125rem] text-text">{project.startDate ? formatDateTime(project.startDate) : "—"}</p>
              </div>
              <div>
                <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">Due date</p>
                <p className={cn("mt-1 text-[0.8125rem]", project.dueDate ? "text-text" : "text-text-tertiary")}>
                  {project.dueDate ? formatDateTime(project.dueDate) : "—"}
                </p>
              </div>
              <div>
                <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">Owner</p>
                <p className="mt-1 text-[0.8125rem] text-text">{project.owner?.name ?? "—"}</p>
              </div>
              <div>
                <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">Created</p>
                <p className="mt-1 text-[0.8125rem] text-text">{formatDateTime(project.createdAt)}</p>
              </div>
            </div>
          </div>

          {/* Boards */}
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[0.8125rem] font-semibold text-text">Linked boards</p>
              <Button asChild variant="ghost" size="sm">
                <Link href={`/boards?new=1&project=${project.id}`}><Plus /> New board</Link>
              </Button>
            </div>
            {project.boards.length === 0 ? (
              <p className="py-4 text-center text-[0.8125rem] text-text-tertiary">No boards linked to this project yet.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {project.boards.map((b) => (
                  <Link
                    key={b.id}
                    href={`/boards/${b.id}`}
                    className="flex items-center gap-2.5 rounded-[9px] border border-border px-3.5 py-2.5 transition-colors hover:border-border-strong hover:bg-surface-2"
                  >
                    <LayoutGrid className="size-4 text-text-tertiary" />
                    <span className="flex-1 text-[0.8125rem] font-medium text-text">{b.name}</span>
                    {b.archivedAt && <Badge variant="neutral">Archived</Badge>}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Activity */}
          <div className="card p-5">
            <p className="mb-3 text-[0.8125rem] font-semibold text-text">Recent activity</p>
            {(activity.data?.rows ?? []).filter((a) => a.action.startsWith("project.")).length === 0 ? (
              <p className="py-4 text-center text-[0.8125rem] text-text-tertiary">No project activity yet.</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {(activity.data?.rows ?? [])
                  .filter((a) => a.action.startsWith("project."))
                  .map((a) => (
                    <div key={a.id} className="flex items-start gap-2.5">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[0.75rem] text-text">
                          <span className="font-medium">{a.user?.name ?? "System"}</span>{" "}
                          <span className="text-text-secondary">{a.action.replace("project.", "").replace(/_/g, " ")}</span>
                        </p>
                        <p className="text-[0.6875rem] text-text-tertiary">{formatRelative(a.createdAt)}</p>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar: members */}
        <div className="flex flex-col gap-4">
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[0.8125rem] font-semibold text-text">Team members</p>
              <Button variant="ghost" size="sm" onClick={() => setAddMemberOpen(true)}><UserPlus /> Add</Button>
            </div>
            <div className="flex flex-col gap-2">
              {(project.members ?? []).map((m) => (
                <div key={m.id} className="flex items-center gap-2.5 rounded-[9px] border border-border px-3 py-2">
                  <Avatar name={m.name} src={m.avatarPath} className="size-7" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.8125rem] font-medium text-text">{m.name}</p>
                    <p className="truncate text-[0.6875rem] text-text-tertiary">@{m.login}</p>
                  </div>
                  <button
                    onClick={() => void removeMember(m.id)}
                    className="rounded-md p-1 text-text-tertiary opacity-0 transition-opacity hover:bg-danger-soft hover:text-danger group-hover:opacity-100"
                    style={{ opacity: 1 }}
                    title="Remove member"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Edit dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent title="Edit project">
          <DialogBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Name</label>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Description</label>
              <Textarea rows={3} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">Status</label>
                <Select value={form.status} onValueChange={(v) => setForm((f) => ({ ...f, status: v as ProjectStatus }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="planning">Planning</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="on_hold">On hold</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">Priority</label>
                <Select value={form.priority} onValueChange={(v) => setForm((f) => ({ ...f, priority: v as Priority }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Due date</label>
              <Input type="date" value={form.dueDate} onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setEditOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={() => void save()} loading={saving}>Save changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add member dialog */}
      <Dialog open={addMemberOpen} onOpenChange={setAddMemberOpen}>
        <DialogContent title="Add team member" description="Add an active team member to this project.">
          <DialogBody className="flex flex-col gap-2">
            {candidates.length === 0 ? (
              <p className="py-6 text-center text-[0.8125rem] text-text-tertiary">
                Everyone on the team is already a member of this project.
              </p>
            ) : (
              candidates.map((u) => (
                <button
                  key={u.id}
                  onClick={() => void addMember(u.id)}
                  className="flex items-center gap-2.5 rounded-[9px] border border-border px-3 py-2.5 text-left transition-colors hover:border-border-strong hover:bg-surface-2"
                >
                  <Avatar name={u.name} src={u.avatarPath} className="size-8" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.8125rem] font-medium text-text">{u.name}</p>
                    <p className="truncate text-[0.6875rem] text-text-tertiary">@{u.login} · {ROLE_LABELS[u.role]}</p>
                  </div>
                  <Plus className="size-4 text-text-tertiary" />
                </button>
              ))
            )}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete project "${project.name}"?`}
        description="This action cannot be undone. Linked boards stay available but lose the project link."
        confirmLabel="Delete project"
        destructive
        loading={deleteLoading}
        onConfirm={remove}
      />
    </>
  );
}
