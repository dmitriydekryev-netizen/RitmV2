"use client";

import * as React from "react";
import { tr } from "@/lib/i18n";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  KeyboardSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  CheckSquare,
  Clock,
  GripVertical,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { cn, formatDate, PRIORITY_META } from "@/lib/utils";
import { Avatar, AvatarStack } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { BoardColumnDto, CardDto } from "@/lib/types";

/* ---------------- Card view ---------------- */

function CardBadges({ card }: { card: CardDto }) {
  const priority = PRIORITY_META[card.priority];
  const overdue = card.dueDate && !card.completedAt && new Date(card.dueDate) < new Date();
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {card.priority !== "medium" && (
        <Badge variant={priority?.className.replace("badge-", "") as never}>{priority?.label}</Badge>
      )}
      {card.labels.map((l) => (
        <span
          key={l.id}
          className="inline-flex items-center rounded-full px-2 py-0.5 text-[0.625rem] font-medium"
          style={{
            background: `var(--label-${l.color}, var(--surface-3))`,
            color: l.color === "neutral" ? "var(--text-secondary)" : `var(--label-${l.color}-text, var(--text))`,
          }}
        >
          {l.name}
        </span>
      ))}
      {card.dueDate && (
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.625rem] font-medium",
            overdue ? "bg-danger-soft text-danger" : card.completedAt ? "bg-success-soft text-success" : "bg-surface-3 text-text-secondary"
          )}
        >
          <Clock className="size-3" /> {formatDate(card.dueDate)}
        </span>
      )}
      {(card.checklistTotal ?? 0) > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-surface-3 px-2 py-0.5 text-[0.625rem] font-medium text-text-secondary">
          <CheckSquare className="size-3" /> {card.checklistDone}/{card.checklistTotal}
        </span>
      )}
      {(card.commentCount ?? 0) > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-surface-3 px-2 py-0.5 text-[0.625rem] font-medium text-text-secondary">
          <MessageSquare className="size-3" /> {card.commentCount}
        </span>
      )}
      {(card.attachmentCount ?? 0) > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-surface-3 px-2 py-0.5 text-[0.625rem] font-medium text-text-secondary">
          <Paperclip className="size-3" /> {card.attachmentCount}
        </span>
      )}
    </div>
  );
}

export function KanbanCardView({
  card,
  onClick,
  dragging,
}: {
  card: CardDto;
  onClick?: () => void;
  dragging?: boolean;
}) {
  return (
    <div
      onClick={onClick}
      className={cn(
        "kanban-card cursor-pointer px-3 py-2.5",
        dragging && "dragging",
        card.completedAt && "opacity-75"
      )}
    >
      <div className="flex items-start gap-1.5">
        <p className={cn("flex-1 text-[0.8125rem] font-medium leading-snug text-text", card.completedAt && "line-through")}>
          {card.title}
        </p>
        {card.priority === "critical" && <span className="mt-1 size-2 shrink-0 rounded-full bg-danger" />}
      </div>
      <CardBadges card={card} />
      {card.assignees.length > 0 && (
        <div className="mt-2.5">
          <AvatarStack users={card.assignees.map((a) => ({ id: a.id, name: a.name, avatar: a.avatarPath }))} size="size-6" />
        </div>
      )}
    </div>
  );
}

function SortableCard({ card, onClick }: { card: CardDto; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { type: "card", card },
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("relative touch-none", isDragging && "opacity-40")}
    >
      <div
        {...attributes}
        {...listeners}
        className="absolute -left-1 top-2 z-10 cursor-grab rounded-md p-0.5 text-text-tertiary opacity-0 hover:text-text focus-visible:opacity-100 group-hover/card:opacity-100 active:cursor-grabbing"
        aria-label="Drag card"
      >
        <GripVertical className="size-3.5" />
      </div>
      <KanbanCardView card={card} onClick={onClick} />
    </div>
  );
}

/* ---------------- Column ---------------- */

function Column({
  column,
  onAddCard,
  onRenameColumn,
  onDeleteColumn,
  onCardClick,
  canManage,
}: {
  column: BoardColumnDto;
  onAddCard: (title: string) => void;
  onRenameColumn: (name: string) => void;
  onDeleteColumn: () => void;
  onCardClick: (card: CardDto) => void;
  canManage: boolean;
}) {
  const { setNodeRef, isOver } = useSortable({
    id: `column-${column.id}`,
    data: { type: "column", column },
  });
  const [adding, setAdding] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [renaming, setRenaming] = React.useState(false);
  const [renameValue, setRenameValue] = React.useState(column.name);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (adding) inputRef.current?.focus();
  }, [adding]);

  const overWip = column.wipLimit != null && column.cards.length > column.wipLimit;

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "kanban-column flex w-[300px] shrink-0 flex-col gap-2.5 p-2.5",
        isOver && "drag-over"
      )}
    >
      {/* Column header */}
      <div className="flex items-center gap-1.5 px-1 pt-0.5">
        <span className={cn(
          "size-2 rounded-full",
          column.color === "info" ? "bg-info" :
          column.color === "success" ? "bg-success" :
          column.color === "warning" ? "bg-warning" :
          column.color === "danger" ? "bg-danger" :
          column.color === "accent" ? "bg-accent" : "bg-text-tertiary"
        )} />
        {renaming ? (
          <input
            autoFocus
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onBlur={() => {
              setRenaming(false);
              if (renameValue.trim() && renameValue !== column.name) onRenameColumn(renameValue.trim());
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") {
                setRenameValue(column.name);
                setRenaming(false);
              }
            }}
            className="h-6 flex-1 rounded-md border border-accent bg-surface px-1.5 text-[0.8125rem] font-semibold text-text outline-none"
          />
        ) : (
          <button
            className="flex-1 truncate text-left text-[0.8125rem] font-semibold text-text"
            onDoubleClick={() => canManage && setRenaming(true)}
            title={canManage ? tr("a.7fea68aa48") : undefined}
          >
            {column.name}
          </button>
        )}
        <span className="text-[0.6875rem] tabular-nums text-text-tertiary">
          {column.cards.length}
          {column.wipLimit != null && `/${column.wipLimit}`}
        </span>
        {canManage && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="rounded-md p-1 text-text-tertiary hover:bg-surface-2 hover:text-text">
                <MoreHorizontal className="size-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => { setRenameValue(column.name); setRenaming(true); }}>{tr("a.5819cfc676")}</DropdownMenuItem>
              <DropdownMenuItem destructive onClick={onDeleteColumn}><Trash2 className="size-3.5" />{tr("a.f722b0bbb0")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {overWip && (
        <p className="rounded-[7px] bg-danger-soft px-2 py-1 text-[0.6875rem] font-medium text-danger">
          WIP limit exceeded ({column.cards.length}/{column.wipLimit})
        </p>
      )}

      {/* Cards */}
      <SortableContext items={column.cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <div className="flex max-h-[calc(100vh-280px)] flex-col gap-2 overflow-y-auto pb-1 min-h-[42px]">
          {column.cards.map((card) => (
            <div key={card.id} className="group/card">
              <SortableCard card={card} onClick={() => onCardClick(card)} />
            </div>
          ))}
        </div>
      </SortableContext>

      {/* Add card */}
      {canManage &&
        (adding ? (
          <div className="flex flex-col gap-2 rounded-[9px] border border-border bg-surface p-2">
            <Input
              ref={inputRef}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tr("a.277dc00fe9")}
              onKeyDown={(e) => {
                if (e.key === "Enter" && title.trim()) {
                  onAddCard(title.trim());
                  setTitle("");
                }
                if (e.key === "Escape") {
                  setAdding(false);
                  setTitle("");
                }
              }}
            />
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                disabled={!title.trim()}
                onClick={() => {
                  if (title.trim()) {
                    onAddCard(title.trim());
                    setTitle("");
                  }
                }}
              >{tr("a.ec211f7c20")}</Button>
              <Button size="sm" variant="ghost" onClick={() => { setAdding(false); setTitle(""); }}>{tr("a.ea4788705e")}</Button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="flex items-center gap-1.5 rounded-[8px] px-2 py-1.5 text-[0.8125rem] text-text-tertiary transition-colors hover:bg-surface-2 hover:text-text"
          >
            <Plus className="size-4" /> Add task
          </button>
        ))}
    </div>
  );
}

/* ---------------- Board ---------------- */

export interface KanbanBoardProps {
  columns: BoardColumnDto[];
  canManage: boolean;
  onCardClick: (card: CardDto) => void;
  onMoveCard: (cardId: string, toColumnId: string, position: number) => Promise<void>;
  onAddCard: (columnId: string, title: string) => Promise<void>;
  onRenameColumn: (columnId: string, name: string) => Promise<void>;
  onDeleteColumn: (columnId: string) => Promise<void>;
  onAddColumn: (name: string) => Promise<void>;
}

export function KanbanBoard({
  columns,
  canManage,
  onCardClick,
  onMoveCard,
  onAddCard,
  onRenameColumn,
  onDeleteColumn,
  onAddColumn,
}: KanbanBoardProps) {
  const [localColumns, setLocalColumns] = React.useState<BoardColumnDto[]>(columns);
  const [activeCard, setActiveCard] = React.useState<CardDto | null>(null);
  const [newColumnName, setNewColumnName] = React.useState("");
  const [addingColumn, setAddingColumn] = React.useState(false);

  React.useEffect(() => {
    setLocalColumns(columns);
  }, [columns]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const allIds = React.useMemo(
    () => localColumns.flatMap((c) => [c.id, ...c.cards.map((card) => card.id)]),
    [localColumns]
  );

  function findColumnByCard(id: string): BoardColumnDto | undefined {
    return localColumns.find((c) => c.cards.some((card) => card.id === id));
  }

  function onDragStart(event: DragStartEvent) {
    const data = event.active.data.current;
    if (data?.type === "card") setActiveCard(data.card as CardDto);
  }

  function onDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const activeCol = findColumnByCard(activeId);
    if (!activeCol) return;

    // Moving over another card → same or different column
    const overCol = findColumnByCard(overId) ?? localColumns.find((c) => c.id === overId);
    if (!overCol) return;

    if (activeCol.id !== overCol.id) {
      setLocalColumns((cols) => {
        const from = cols.find((c) => c.id === activeCol.id);
        const to = cols.find((c) => c.id === overCol.id);
        if (!from || !to) return cols;
        const moving = from.cards.find((c) => c.id === activeId);
        if (!moving) return cols;
        const overIndex = to.cards.findIndex((c) => c.id === overId);
        const insertAt = overId.startsWith("column-") || overIndex < 0 ? to.cards.length : overIndex;
        return cols.map((c) => {
          if (c.id === from.id) return { ...c, cards: c.cards.filter((x) => x.id !== activeId) };
          if (c.id === to.id) {
            const next = [...c.cards];
            next.splice(insertAt, 0, moving);
            return { ...c, cards: next };
          }
          return c;
        });
      });
    }
  }

  async function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveCard(null);
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const activeCol = findColumnByCard(activeId);
    if (!activeCol) return;
    const overCol = findColumnByCard(overId) ?? localColumns.find((c) => c.id === overId);
    if (!overCol) return;

    const overIndex = overCol.cards.findIndex((c) => c.id === overId);
    const position = overId.startsWith("column-") || overIndex < 0 ? overCol.cards.length : overIndex;

    // Optimistic state is already applied by onDragOver; persist to server.
    try {
      await onMoveCard(activeId, overCol.id, position);
    } catch {
      setLocalColumns(columns); // rollback
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
    >
      <div className="flex items-start gap-4 overflow-x-auto pb-6 pt-1">
        {localColumns.map((column) => (
          <Column
            key={column.id}
            column={column}
            canManage={canManage}
            onCardClick={onCardClick}
            onAddCard={(title) => onAddCard(column.id, title)}
            onRenameColumn={(name) => onRenameColumn(column.id, name)}
            onDeleteColumn={() => onDeleteColumn(column.id)}
          />
        ))}

        {canManage && (
          <div className="w-[260px] shrink-0">
            {addingColumn ? (
              <div className="card flex flex-col gap-2 p-3">
                <Input
                  autoFocus
                  value={newColumnName}
                  onChange={(e) => setNewColumnName(e.target.value)}
                  placeholder={tr("a.710b83fcac")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && newColumnName.trim()) {
                      void onAddColumn(newColumnName.trim());
                      setNewColumnName("");
                    }
                    if (e.key === "Escape") setAddingColumn(false);
                  }}
                />
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    disabled={!newColumnName.trim()}
                    onClick={() => {
                      if (newColumnName.trim()) {
                        void onAddColumn(newColumnName.trim());
                        setNewColumnName("");
                      }
                    }}
                  >
                    Add column
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setAddingColumn(false)}>{tr("a.ea4788705e")}</Button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setAddingColumn(true)}
                className="flex w-full items-center gap-2 rounded-[12px] border border-dashed border-border-strong px-3.5 py-2.5 text-[0.8125rem] text-text-tertiary transition-colors hover:border-accent hover:text-accent"
              >
                <Plus className="size-4" /> Add column
              </button>
            )}
          </div>
        )}
      </div>

      <DragOverlay dropAnimation={{ duration: 160, easing: "ease-out" }}>
        {activeCard ? (
          <div className="w-[280px]">
            <KanbanCardView card={activeCard} dragging />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
