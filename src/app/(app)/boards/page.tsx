"use client";

import * as React from "react";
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
            <DropdownMenuItem onClick={onEdit}><Pencil className="size-3.5" /> Edit</DropdownMenuItem>
            <DropdownMenuItem onClick={onArchive}><Archive className="size-3.5" /> Archive</DropdownMenuItem>
            <DropdownMenuItem destructive onClick={onDelete}><Trash2 className="size-3.5" /> Delete</DropdownMenuItem>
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
      toast.warning("Name required", "Please enter a board name.");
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
        toast.success("Board updated");
      } else {
        const res = await api.post<{ board: BoardDto }>("/api/boards", { ...payload, template: "default" });
        toast.success("Board created");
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
      toast.success(b.archivedAt ? "Board restored" : "Board archived");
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
      toast.success("Board deleted");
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
      toast.warning("Missing fields", "Select a board and enter a task title.");
      return;
    }
    setTaskSaving(true);
    try {
      const res = await api.post<{ card: CardDto }>(`/api/boards/${taskForm.boardId}/cards`, {
        title: taskForm.title.trim(),
        priority: taskForm.priority,
        dueDate: taskForm.dueDate ? new Date(taskForm.dueDate).toISOString() : null,
      });
      toast.success("Task created");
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
        description="Kanban boards for day-to-day execution."
        actions={
          <>
            <Button variant="secondary" onClick={() => setTaskDialogOpen(true)}><Zap /> New task</Button>
            <Button onClick={() => { setEditing(null); setForm({ name: "", description: "", projectId: "none" }); setDialogOpen(true); }}>
              <Plus /> New board
            </Button>
          </>
        }
      />

      <div className="mb-5 w-full max-w-xs">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search boards…" icon={<Search />} />
      </div>

      {boardsApi.loading && !boardsApi.data ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : boards.length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title={query ? "No boards match your search" : "No boards yet"}
          description={query ? "Try a different search term." : "Create a kanban board to organize tasks with drag & drop."}
          action={
            !query ? (
              <Button onClick={() => { setEditing(null); setForm({ name: "", description: "", projectId: "none" }); setDialogOpen(true); }}>
                <Plus /> Create board
              </Button>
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
        <DialogContent title={editing ? "Edit board" : "Create board"} description={editing ? undefined : "A new kanban board with default columns."}>
          <DialogBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Name</label>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Board name" autoFocus />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Description</label>
              <Textarea rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Optional" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Linked project</label>
              <Select value={form.projectId} onValueChange={(v) => setForm((f) => ({ ...f, projectId: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No project</SelectItem>
                  {(projectsApi.data?.projects ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={() => void saveBoard()} loading={saving}>{editing ? "Save changes" : "Create board"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Quick task dialog */}
      <Dialog open={taskDialogOpen} onOpenChange={(v) => { setTaskDialogOpen(v); if (!v) router.replace("/boards"); }}>
        <DialogContent title="Create task" description="The task is added to the selected board.">
          <DialogBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Board</label>
              <Select value={taskForm.boardId} onValueChange={(v) => setTaskForm((f) => ({ ...f, boardId: v }))}>
                <SelectTrigger><SelectValue placeholder="Select a board" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Select a board</SelectItem>
                  {(boardsApi.data?.boards ?? []).map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Title</label>
              <Input value={taskForm.title} onChange={(e) => setTaskForm((f) => ({ ...f, title: e.target.value }))} placeholder="What needs to be done?" autoFocus />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">Priority</label>
                <Select value={taskForm.priority} onValueChange={(v) => setTaskForm((f) => ({ ...f, priority: v as Priority }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">Due date</label>
                <Input type="date" value={taskForm.dueDate} onChange={(e) => setTaskForm((f) => ({ ...f, dueDate: e.target.value }))} />
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setTaskDialogOpen(false)} disabled={taskSaving}>Cancel</Button>
            <Button onClick={() => void createTask()} loading={taskSaving}>Create task</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete board "${deleting?.name}"?`}
        description="All columns and tasks on this board will be permanently deleted. This action cannot be undone."
        confirmLabel="Delete board"
        destructive
        loading={deleteLoading}
        onConfirm={deleteBoard}
      />
    </>
  );
}
