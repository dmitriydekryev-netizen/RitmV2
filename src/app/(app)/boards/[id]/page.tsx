"use client";

import * as React from "react";
import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, LayoutGrid, Pencil, Settings } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogBody, DialogFooter } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoader } from "@/components/ui/spinner";
import { KanbanBoard } from "@/components/boards/kanban-board";
import { CardModal } from "@/components/boards/card-modal";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import type { BoardColumnDto, BoardDto, CardDto, LabelDto, MeDto, UserDto } from "@/lib/types";

interface BoardPayload {
  board: BoardDto;
  columns: BoardColumnDto[];
  labels: LabelDto[];
}

export default function BoardPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const toast = useToast();

  const boardApi = useApi<BoardPayload>(params.id ? `/api/boards/${params.id}` : null);
  const meApi = useApi<MeDto>("/api/auth/me");
  const teamApi = useApi<{ users: UserDto[] }>("/api/team");

  const [activeCardId, setActiveCardId] = React.useState<string | null>(null);
  const [editOpen, setEditOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleteLoading, setDeleteLoading] = React.useState(false);
  const [editForm, setEditForm] = React.useState({ name: "", description: "" });

  const board = boardApi.data?.board;
  const columns = boardApi.data?.columns ?? [];
  const labels = boardApi.data?.labels ?? [];
  const canManage = meApi.data?.access?.boards?.manage ?? false;

  // ?card=<id> deep link
  React.useEffect(() => {
    const cardId = searchParams.get("card");
    if (cardId) setActiveCardId(cardId);
  }, [searchParams]);

  React.useEffect(() => {
    if (board) setEditForm({ name: board.name, description: board.description });
  }, [board]);

  function openCard(card: CardDto) {
    setActiveCardId(card.id);
    const url = new URL(window.location.href);
    url.searchParams.set("card", card.id);
    window.history.replaceState({}, "", url.toString());
  }

  function closeCard() {
    setActiveCardId(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("card");
    window.history.replaceState({}, "", url.toString());
  }

  async function handleMoveCard(cardId: string, toColumnId: string, position: number) {
    await api.post(`/api/cards/${cardId}/move`, { columnId: toColumnId, position });
  }

  async function handleAddCard(columnId: string, title: string) {
    await api.post(`/api/boards/${params.id}/cards`, { title, columnId });
    void boardApi.refetch();
  }

  async function handleRenameColumn(columnId: string, name: string) {
    await api.patch(`/api/columns/${columnId}`, { name });
    void boardApi.refetch();
  }

  async function handleDeleteColumn(columnId: string) {
    try {
      await api.delete(`/api/columns/${columnId}`);
      void boardApi.refetch();
    } catch (err) {
      toast.error("Could not delete the column", err instanceof Error ? err.message : undefined);
    }
  }

  async function handleAddColumn(name: string) {
    await api.post(`/api/boards/${params.id}/columns`, { name });
    void boardApi.refetch();
  }

  async function saveBoard() {
    if (!board) return;
    try {
      await api.patch(`/api/boards/${board.id}`, {
        name: editForm.name.trim(),
        description: editForm.description.trim(),
      });
      toast.success(tr("a.306f2e1985"));
      setEditOpen(false);
      void boardApi.refetch();
    } catch (err) {
      toast.error("Could not update the board", err instanceof Error ? err.message : undefined);
    }
  }

  async function deleteBoard() {
    if (!board) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/api/boards/${board.id}`);
      toast.success(tr("a.b58391558c"));
      router.replace("/boards");
    } catch (err) {
      toast.error("Could not delete the board", err instanceof Error ? err.message : undefined);
      setDeleteLoading(false);
    }
  }

  if (boardApi.loading && !board) return <PageLoader label={tr("a.e73d5761d8")} />;
  if (boardApi.error || !board) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title={tr("a.659f4ff312")}
        description={boardApi.error ?? tr("a.316be115a8")}
        action={<Button asChild variant="secondary"><Link href="/boards"><ArrowLeft />{tr("a.fd69768e28")}</Link></Button>}
      />
    );
  }

  return (
    <>
      <Link href="/boards" className="mb-4 inline-flex items-center gap-1.5 text-[0.8125rem] text-text-secondary transition-colors hover:text-text">
        <ArrowLeft className="size-4" /> All boards
      </Link>

      <PageHeader
        title={
          <span className="flex items-center gap-2.5">
            <LayoutGrid className="size-6 text-accent" />
            {board.name}
          </span>
        }
        description={board.description || (board.projectName ? `Project: ${board.projectName}` : tr("a.cd5c60292a"))}
        actions={
          canManage ? (
            <>
              <Button variant="secondary" onClick={() => setEditOpen(true)}><Pencil />{tr("a.7dce122004")}</Button>
              <Button variant="destructive" onClick={() => setDeleteOpen(true)}><Settings className="hidden" />{tr("a.f2a6c498fb")}</Button>
            </>
          ) : undefined
        }
      />

      <div className="-mx-4 px-4 md:-mx-8 md:px-8">
        <KanbanBoard
          columns={columns}
          canManage={canManage}
          onCardClick={openCard}
          onMoveCard={handleMoveCard}
          onAddCard={handleAddCard}
          onRenameColumn={handleRenameColumn}
          onDeleteColumn={handleDeleteColumn}
          onAddColumn={handleAddColumn}
        />
      </div>

      <CardModal
        cardId={activeCardId}
        boardId={board.id}
        open={!!activeCardId}
        onClose={closeCard}
        onChanged={() => void boardApi.refetch()}
        team={teamApi.data?.users ?? []}
        boardLabels={labels}
        canManage={canManage}
      />

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent title={tr("a.3c556017a0")}>
          <DialogBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">{tr("a.49ee308734")}</label>
              <Input value={editForm.name} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} autoFocus />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">{tr("a.b5a7adde1a")}</label>
              <Textarea rows={3} value={editForm.description} onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setEditOpen(false)}>{tr("a.ea4788705e")}</Button>
            <Button onClick={() => void saveBoard()}>{tr("a.daa6b483e9")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete board "${board.name}"?`}
        description={tr("a.ff3c2b106c")}
        confirmLabel={tr("a.15476bd160")}
        destructive
        loading={deleteLoading}
        onConfirm={deleteBoard}
      />
    </>
  );
}
