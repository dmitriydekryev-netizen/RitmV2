"use client";

import * as React from "react";
import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Archive, FolderKanban, LayoutGrid, MoreHorizontal, Pencil, Plus, Search, Trash2, Zap } from "lucide-react";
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
import { formatRelative } from "@/lib/utils";
import type { BoardDto, CardDto, Priority, ProjectDto } from "@/lib/types";

function BoardCard({ board, onEdit, onArchive, onDelete }: {
  board: BoardDto;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="card group relative flex flex-col p-5 transition-colors hover:border-border-strong"
    >
      <div className="flex items-start justify-between gap-3">
        <Link href={`/boards/${board.id}`} className="min-w-0 flex-1">
          <h3 className="truncate text-[0.9375rem] font-semibold tracking-[-0.01em] text-text transition-colors group-hover:text-accent">
            {board.name}
          </h3>
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="rounded-md p-1 text-text-tertiary opacity-0 transition-opacity hover:bg-surface-2 hover:text-text group-hover:opacity-100">
              <MoreHorizontal className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onEdit}><Pencil className="size-3.5" />{tr("a.7dce122004")}</DropdownMenuItem>
            <DropdownMenuItem onClick={onArchive}><Archive className="size-3.5" />{tr("a.e727b00944")}</DropdownMenuItem>
            <DropdownMenuItem destructive onClick={onDelete}><Trash2 className="size-3.5" />{tr("a.f2a6c498fb")}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {board.description && <p className="mt-2 line-clamp-2 text-[0.8125rem] text-text-secondary">{board.description}</p>}

      <div className="mt-4 flex items-center gap-1.5">
        {board.projectName && <Badge variant="accent">{board.projectName}</Badge>}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-border pt-3.5 text-[0.6875rem] text-text-tertiary">
        <span className="inline-flex items-center gap-1.5"><LayoutGrid className="size-3.5" /> {board.columnCount ?? 0} columns</span>
        <span className="inline-flex items-center gap-1.5"><FolderKanban className="size-3.5" /> {board.cardCount ?? 0} tasks</span>
        <span>Updated {formatRelative(board.updatedAt)}</span>
      </div>
    </motion.div>
  );
}

export default function BoardsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const boardsApi = useApi<{ boards: BoardDto[] }>("/api/boards");
  const projectsApi = useApi<{ projects: ProjectDto[] }>("/api/projects");

  const [query, setQuery] = React.useState("");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<BoardDto | null>(null);
  const [deleting, setDeleting] = React.useState<BoardDto | null>(null);
  const [deleteLoading, setDeleteLoading] = React.useState(false);
  const [form, setForm] = React.useState({ name: "", description: "", projectId: "none" });
  const [saving, setSaving] = React.useState(false);

  // Quick "new task" dialog state
  const [taskDialogOpen, setTaskDialogOpen] = React.useState(false);
  const [taskForm, setTaskForm] = React.useState({ boardId: "none", title: "", priority: "medium" as Priority, dueDate: "" });
  const [taskSaving, setTaskSaving] = React.useState(false);

  React.useEffect(() => {
    if (searchParams.get("new") === "1") {
      setEditing(null);
      setForm({ name: "", description: "", projectId: searchParams.get("project") ?? "none" });
      setDialogOpen(true);
    }
    if (searchParams.get("newCard") === "1") {
      setTaskDialogOpen(true);
    }
  }, [searchParams]);

  const boards = (boardsApi.data?.boards ?? []).filter((b) =>
    b.name.toLowerCase().includes(query.toLowerCase())
  );

  function openEdit(b: BoardDto) {
    setEditing(b);
    setForm({ name: b.name, description: b.description, projectId: b.projectId ?? "none" });
    setDialogOpen(true);
  }

  async function saveBoard() {
    if (!form.name.trim()) {
      toast.warning(tr("a.483caa9528"), tr("a.4cbea65acb"));
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        projectId: form.projectId === "none" ? null : form.projectId,
      };
      if (editing) {
        await api.patch(`/api/boards/${editing.id}`, payload);
        toast.success(tr("a.306f2e1985"));
      } else {
        const res = await api.post<{ board: BoardDto }>("/api/boards", { ...payload, template: "default" });
        toast.success(tr("a.7200e74476"));
        router.push(`/boards/${res.board.id}`);
        return;
      }
      setDialogOpen(false);
      void boardsApi.refetch();
    } catch (err) {
      toast.error("Could not save the board", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function archiveBoard(b: BoardDto) {
    try {
      await api.patch(`/api/boards/${b.id}`, { archived: !b.archivedAt });
      toast.success(b.archivedAt ? tr("a.3f06b77551") : tr("a.d419f51c16"));
      void boardsApi.refetch();
    } catch (err) {
      toast.error("Could not archive the board", err instanceof Error ? err.message : undefined);
    }
  }

  async function deleteBoard() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/api/boards/${deleting.id}`);
      toast.success(tr("a.b58391558c"));
      setDeleting(null);
      void boardsApi.refetch();
    } catch (err) {
      toast.error("Could not delete the board", err instanceof Error ? err.message : undefined);
    } finally {
      setDeleteLoading(false);
    }
  }

  async function createTask() {
    if (taskForm.boardId === "none" || !taskForm.title.trim()) {
      toast.warning(tr("a.13df578351"), tr("a.324c739c14"));
      return;
    }
    setTaskSaving(true);
    try {
      const res = await api.post<{ card: CardDto }>(`/api/boards/${taskForm.boardId}/cards`, {
        title: taskForm.title.trim(),
        priority: taskForm.priority,
        dueDate: taskForm.dueDate ? new Date(taskForm.dueDate).toISOString() : null,
      });
      toast.success(tr("a.57cae56e47"));
      setTaskDialogOpen(false);
      router.push(`/boards/${taskForm.boardId}?card=${res.card.id}`);
    } catch (err) {
      toast.error("Could not create the task", err instanceof Error ? err.message : undefined);
    } finally {
      setTaskSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Boards"
        description={tr("a.de0d5b662a")}
        actions={
          <>
            <Button variant="secondary" onClick={() => setTaskDialogOpen(true)}><Zap />{tr("a.fbd6d26c25")}</Button>
            <Button onClick={() => { setEditing(null); setForm({ name: "", description: "", projectId: "none" }); setDialogOpen(true); }}>
              <Plus />{tr("a.c7d7403714")}</Button>
          </>
        }
      />

      <div className="mb-5 w-full max-w-xs">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("a.f6f5bcedef")} icon={<Search />} />
      </div>

      {boardsApi.loading && !boardsApi.data ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : boards.length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title={query ? tr("a.aa87d15006") : tr("a.28161eb072")}
          description={query ? tr("a.7f51a220d2") : tr("a.7f0ea5a471")}
          action={
            !query ? (
              <Button onClick={() => { setEditing(null); setForm({ name: "", description: "", projectId: "none" }); setDialogOpen(true); }}>
                <Plus />{tr("a.a2fa01f93a")}</Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {boards.map((b) => (
            <BoardCard key={b.id} board={b} onEdit={() => openEdit(b)} onArchive={() => void archiveBoard(b)} onDelete={() => setDeleting(b)} />
          ))}
        </div>
      )}

      {/* Board dialog */}
      <Dialog open={dialogOpen} onOpenChange={(v) => { setDialogOpen(v); if (!v) router.replace("/boards"); }}>
        <DialogContent title={editing ? tr("a.3c556017a0") : tr("a.a2fa01f93a")} description={editing ? undefined : tr("a.2ea697da7d")}>
          <DialogBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">{tr("a.49ee308734")}</label>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder={tr("a.5587e2760a")} autoFocus />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">{tr("a.b5a7adde1a")}</label>
              <Textarea rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Optional" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">{tr("a.a31d8685ff")}</label>
              <Select value={form.projectId} onValueChange={(v) => setForm((f) => ({ ...f, projectId: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{tr("a.3556834c3f")}</SelectItem>
                  {(projectsApi.data?.projects ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDialogOpen(false)} disabled={saving}>{tr("a.ea4788705e")}</Button>
            <Button onClick={() => void saveBoard()} loading={saving}>{editing ? tr("a.daa6b483e9") : tr("a.a2fa01f93a")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Quick task dialog */}
      <Dialog open={taskDialogOpen} onOpenChange={(v) => { setTaskDialogOpen(v); if (!v) router.replace("/boards"); }}>
        <DialogContent title={tr("a.9c0f21d136")} description={tr("a.105f8a8d4f")}>
          <DialogBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">{tr("a.6036d0a8b8")}</label>
              <Select value={taskForm.boardId} onValueChange={(v) => setTaskForm((f) => ({ ...f, boardId: v }))}>
                <SelectTrigger><SelectValue placeholder={tr("a.ebf118745e")} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{tr("a.ebf118745e")}</SelectItem>
                  {(boardsApi.data?.boards ?? []).map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">{tr("a.b78a322350")}</label>
              <Input value={taskForm.title} onChange={(e) => setTaskForm((f) => ({ ...f, title: e.target.value }))} placeholder={tr("a.c6807d3d68")} autoFocus />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">{tr("a.502996d979")}</label>
                <Select value={taskForm.priority} onValueChange={(v) => setTaskForm((f) => ({ ...f, priority: v as Priority }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">{tr("a.28d0edd045")}</SelectItem>
                    <SelectItem value="medium">{tr("a.87f8a6ab85")}</SelectItem>
                    <SelectItem value="high">{tr("a.655d20c1ca")}</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">{tr("a.2e79cbc13b")}</label>
                <Input type="date" value={taskForm.dueDate} onChange={(e) => setTaskForm((f) => ({ ...f, dueDate: e.target.value }))} />
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setTaskDialogOpen(false)} disabled={taskSaving}>{tr("a.ea4788705e")}</Button>
            <Button onClick={() => void createTask()} loading={taskSaving}>{tr("a.9c0f21d136")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete board "${deleting?.name}"?`}
        description={tr("a.7afc63a5db")}
        confirmLabel={tr("a.15476bd160")}
        destructive
        loading={deleteLoading}
        onConfirm={deleteBoard}
      />
    </>
  );
}
