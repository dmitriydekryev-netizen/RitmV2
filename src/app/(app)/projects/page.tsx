"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Archive, CalendarDays, FolderKanban, MoreHorizontal, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogBody, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/ui/confirm";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonCard } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { cn, formatDate, PRIORITY_META, PROJECT_STATUS_META } from "@/lib/utils";
import type { Priority, ProjectDto, ProjectStatus } from "@/lib/types";

function ProjectCard({ project, onEdit, onArchive, onDelete }: {
  project: ProjectDto;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const status = PROJECT_STATUS_META[project.status] ?? PROJECT_STATUS_META.planning;
  const priority = PRIORITY_META[project.priority] ?? PRIORITY_META.medium;
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="card group relative flex flex-col p-5 transition-colors hover:border-border-strong"
    >
      <div className="flex items-start justify-between gap-3">
        <Link href={`/projects/${project.id}`} className="min-w-0 flex-1">
          <h3 className="truncate text-[0.9375rem] font-semibold tracking-[-0.01em] text-text group-hover:text-accent transition-colors">
            {project.name}
          </h3>
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="rounded-md p-1 text-text-tertiary opacity-0 transition-opacity hover:bg-surface-2 hover:text-text group-hover:opacity-100">
              <MoreHorizontal className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onEdit}><Pencil className="size-3.5" /> Edit</DropdownMenuItem>
            <DropdownMenuItem onClick={onArchive}><Archive className="size-3.5" /> Archive</DropdownMenuItem>
            <DropdownMenuItem destructive onClick={onDelete}><Trash2 className="size-3.5" /> Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {project.description && (
        <p className="mt-2 line-clamp-2 text-[0.8125rem] leading-relaxed text-text-secondary">{project.description}</p>
      )}

      <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
        <Badge variant={status.className.replace("badge-", "") as never}>{status.label}</Badge>
        <Badge variant={priority.className.replace("badge-", "") as never}>{priority.label}</Badge>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-[0.6875rem] text-text-secondary">
          <span>Progress</span>
          <span className="tabular-nums font-medium">{project.progress ?? 0}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
          <div
            className="h-full rounded-full bg-accent transition-all duration-700"
            style={{ width: `${project.progress ?? 0}%` }}
          />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-border pt-3.5 text-[0.6875rem] text-text-tertiary">
        <span className="inline-flex items-center gap-1.5">
          <Users className="size-3.5" /> {project.memberCount ?? 1}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <FolderKanban className="size-3.5" /> {project.taskCount ?? 0} tasks
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="size-3.5" /> {project.dueDate ? formatDate(project.dueDate) : "No deadline"}
        </span>
      </div>
    </motion.div>
  );
}

interface ProjectFormValues {
  name: string;
  description: string;
  status: ProjectStatus;
  priority: Priority;
  startDate: string;
  dueDate: string;
}

function ProjectDialog({
  open,
  onOpenChange,
  project,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  project: ProjectDto | null;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [saving, setSaving] = React.useState(false);
  const [values, setValues] = React.useState<ProjectFormValues>({
    name: "",
    description: "",
    status: "planning",
    priority: "medium",
    startDate: "",
    dueDate: "",
  });

  React.useEffect(() => {
    if (open) {
      setValues({
        name: project?.name ?? "",
        description: project?.description ?? "",
        status: project?.status ?? "planning",
        priority: project?.priority ?? "medium",
        startDate: project?.startDate ? project.startDate.slice(0, 10) : "",
        dueDate: project?.dueDate ? project.dueDate.slice(0, 10) : "",
      });
    }
  }, [open, project]);

  async function save() {
    if (!values.name.trim()) {
      toast.warning("Name required", "Please enter a project name.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: values.name.trim(),
        description: values.description.trim(),
        status: values.status,
        priority: values.priority,
        startDate: values.startDate ? new Date(values.startDate).toISOString() : null,
        dueDate: values.dueDate ? new Date(values.dueDate).toISOString() : null,
      };
      if (project) {
        await api.patch(`/api/projects/${project.id}`, payload);
        toast.success("Project updated");
      } else {
        await api.post("/api/projects", payload);
        toast.success("Project created");
      }
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error("Could not save the project", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={project ? "Edit project" : "Create project"} description={project ? undefined : "Set up a new project for your team."}>
        <DialogBody className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[0.8125rem] font-medium">Name</label>
            <Input
              value={values.name}
              onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
              placeholder="Project name"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[0.8125rem] font-medium">Description</label>
            <Textarea
              value={values.description}
              onChange={(e) => setValues((v) => ({ ...v, description: e.target.value }))}
              placeholder="What is this project about?"
              rows={3}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Status</label>
              <Select value={values.status} onValueChange={(v) => setValues((s) => ({ ...s, status: v as ProjectStatus }))}>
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
              <Select value={values.priority} onValueChange={(v) => setValues((s) => ({ ...s, priority: v as Priority }))}>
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
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Start date</label>
              <Input type="date" value={values.startDate} onChange={(e) => setValues((v) => ({ ...v, startDate: e.target.value }))} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Due date</label>
              <Input type="date" value={values.dueDate} onChange={(e) => setValues((v) => ({ ...v, dueDate: e.target.value }))} />
            </div>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={() => void save()} loading={saving}>{project ? "Save changes" : "Create project"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function ProjectsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { data, loading, refetch } = useApi<{ projects: ProjectDto[] }>("/api/projects");
  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ProjectDto | null>(null);
  const [deleting, setDeleting] = React.useState<ProjectDto | null>(null);
  const [deleteLoading, setDeleteLoading] = React.useState(false);

  React.useEffect(() => {
    if (searchParams.get("new") === "1") {
      setEditing(null);
      setDialogOpen(true);
    }
  }, [searchParams]);

  const projects = (data?.projects ?? []).filter((p) => {
    const matchesQuery = p.name.toLowerCase().includes(query.toLowerCase());
    const matchesStatus = statusFilter === "all" || p.status === statusFilter;
    return matchesQuery && matchesStatus;
  });

  async function archiveProject(p: ProjectDto) {
    try {
      await api.patch(`/api/projects/${p.id}`, { status: p.status === "archived" ? "active" : "archived" });
      toast.success(p.status === "archived" ? "Project restored" : "Project archived");
      void refetch();
    } catch (err) {
      toast.error("Could not archive the project", err instanceof Error ? err.message : undefined);
    }
  }

  async function deleteProject() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/api/projects/${deleting.id}`);
      toast.success("Project deleted");
      setDeleting(null);
      void refetch();
    } catch (err) {
      toast.error("Could not delete the project", err instanceof Error ? err.message : undefined);
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Projects"
        description="Plan, track and deliver team projects."
        actions={
          <Button onClick={() => { setEditing(null); setDialogOpen(true); }}>
            <Plus /> New project
          </Button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="w-full max-w-xs">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects…"
            icon={<Search />}
          />
        </div>
        <div className="flex items-center gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="planning">Planning</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="on_hold">On hold</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={query || statusFilter !== "all" ? "No projects match your filters" : "No projects yet"}
          description={query || statusFilter !== "all" ? "Try adjusting the search or filters." : "Create your first project to start organizing the work."}
          action={
            !query && statusFilter === "all" ? (
              <Button onClick={() => { setEditing(null); setDialogOpen(true); }}><Plus /> Create project</Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              onEdit={() => { setEditing(p); setDialogOpen(true); }}
              onArchive={() => void archiveProject(p)}
              onDelete={() => setDeleting(p)}
            />
          ))}
        </div>
      )}

      <ProjectDialog
        open={dialogOpen}
        onOpenChange={(v) => {
          setDialogOpen(v);
          if (!v) router.replace("/projects");
        }}
        project={editing}
        onSaved={() => void refetch()}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete project "${deleting?.name}"?`}
        description="This permanently removes the project and its board links. Tasks on boards are kept. This action cannot be undone."
        confirmLabel="Delete project"
        destructive
        loading={deleteLoading}
        onConfirm={deleteProject}
      />
    </>
  );
}
