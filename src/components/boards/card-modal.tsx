"use client";

import * as React from "react";
import { tr } from "@/lib/i18n";
import {
  AtSign,
  Calendar,
  CheckSquare,
  Circle,
  MessageSquare,
  Paperclip,
  Plus,
  Save,
  Send,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { Dialog, DialogContent, DialogBody } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/primitives";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { cn, formatDateTime, formatRelative, PRIORITY_META } from "@/lib/utils";
import type { CardDetailDto, ChecklistDto, LabelDto, Priority, UserDto } from "@/lib/types";

const LABEL_COLORS = ["red", "orange", "amber", "green", "blue", "violet", "pink", "neutral"] as const;
const LABEL_COLOR_STYLE: Record<string, { bg: string; text: string }> = {
  red: { bg: "rgba(229,72,77,0.16)", text: "#e5484d" },
  orange: { bg: "rgba(242,139,55,0.16)", text: "#f28b37" },
  amber: { bg: "rgba(226,163,54,0.16)", text: "#e2a336" },
  green: { bg: "rgba(70,167,88,0.16)", text: "#46a758" },
  blue: { bg: "rgba(92,143,230,0.16)", text: "#5c8fe6" },
  violet: { bg: "rgba(158,119,237,0.16)", text: "#9e77ed" },
  pink: { bg: "rgba(232,105,170,0.16)", text: "#e869aa" },
  neutral: { bg: "var(--surface-3)", text: "var(--text-secondary)" },
};

function LabelChip({ label, onRemove }: { label: LabelDto; onRemove?: () => void }) {
  const style = LABEL_COLOR_STYLE[label.color] ?? LABEL_COLOR_STYLE.neutral;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.6875rem] font-medium"
      style={{ background: style.bg, color: style.text }}
    >
      {label.name}
      {onRemove && (
        <button onClick={onRemove} className="opacity-60 hover:opacity-100">
          <X className="size-3" />
        </button>
      )}
    </span>
  );
}

export function CardModal({
  cardId,
  boardId,
  open,
  onClose,
  onChanged,
  team,
  boardLabels,
  canManage,
}: {
  cardId: string | null;
  boardId: string;
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
  team: UserDto[];
  boardLabels: LabelDto[];
  canManage: boolean;
}) {
  const toast = useToast();
  const [card, setCard] = React.useState<CardDetailDto | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [priority, setPriority] = React.useState<Priority>("medium");
  const [dueDate, setDueDate] = React.useState("");
  const [savingDetails, setSavingDetails] = React.useState(false);
  const [comment, setComment] = React.useState("");
  const [sendingComment, setSendingComment] = React.useState(false);
  const [newChecklistTitle, setNewChecklistTitle] = React.useState("");
  const [newItemText, setNewItemText] = React.useState<Record<string, string>>({});
  const [newLabelName, setNewLabelName] = React.useState("");
  const [newLabelColor, setNewLabelColor] = React.useState<string>("red");
  const [showLabelForm, setShowLabelForm] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const load = React.useCallback(async () => {
    if (!cardId) return;
    setLoading(true);
    try {
      const res = await api.get<{ card: CardDetailDto }>(`/api/cards/${cardId}`);
      setCard(res.card);
      setTitle(res.card.title);
      setDescription(res.card.description);
      setPriority(res.card.priority);
      setDueDate(res.card.dueDate ? res.card.dueDate.slice(0, 10) : "");
    } catch (err) {
      toast.error("Could not load the task", err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [cardId, toast]);

  React.useEffect(() => {
    if (open && cardId) void load();
  }, [open, cardId, load]);

  async function saveDetails(patch?: Partial<{ title: string; description: string; priority: Priority; dueDate: string | null; completed: boolean }>) {
    if (!card) return;
    const payload = patch ?? {
      title: title.trim(),
      description: description.trim(),
      priority,
      dueDate: dueDate ? new Date(dueDate).toISOString() : null,
    };
    setSavingDetails(true);
    try {
      await api.patch(`/api/cards/${card.id}`, payload);
      await load();
      onChanged();
      if (!patch) toast.success(tr("a.abf95a8778"));
    } catch (err) {
      toast.error("Could not save the task", err instanceof Error ? err.message : undefined);
    } finally {
      setSavingDetails(false);
    }
  }

  async function toggleAssignee(userId: string) {
    if (!card) return;
    const exists = card.assignees.some((a) => a.id === userId);
    const next = exists ? card.assignees.filter((a) => a.id !== userId).map((a) => a.id) : [...card.assignees.map((a) => a.id), userId];
    await saveDetails({} as never).catch(() => {});
    try {
      await api.patch(`/api/cards/${card.id}`, { assigneeIds: next });
      await load();
      onChanged();
    } catch (err) {
      toast.error("Could not update assignees", err instanceof Error ? err.message : undefined);
    }
  }

  async function toggleLabel(labelId: string) {
    if (!card) return;
    const exists = card.labels.some((l) => l.id === labelId);
    const next = exists ? card.labels.filter((l) => l.id !== labelId).map((l) => l.id) : [...card.labels.map((l) => l.id), labelId];
    try {
      await api.patch(`/api/cards/${card.id}`, { labelIds: next });
      await load();
    } catch (err) {
      toast.error("Could not update labels", err instanceof Error ? err.message : undefined);
    }
  }

  async function createLabel() {
    if (!newLabelName.trim() || !card) return;
    try {
      const res = await api.post<{ label: LabelDto }>(`/api/boards/${boardId}/labels`, {
        name: newLabelName.trim(),
        color: newLabelColor,
      });
      await api.patch(`/api/cards/${card.id}`, { labelIds: [...card.labels.map((l) => l.id), res.label.id] });
      setNewLabelName("");
      setShowLabelForm(false);
      await load();
      onChanged();
    } catch (err) {
      toast.error("Could not create the label", err instanceof Error ? err.message : undefined);
    }
  }

  async function addChecklist() {
    if (!card || !newChecklistTitle.trim()) return;
    try {
      await api.post(`/api/cards/${card.id}/checklists`, { title: newChecklistTitle.trim() });
      setNewChecklistTitle("");
      await load();
    } catch (err) {
      toast.error("Could not add the checklist", err instanceof Error ? err.message : undefined);
    }
  }

  async function addChecklistItem(checklistId: string) {
    const text = (newItemText[checklistId] ?? "").trim();
    if (!text) return;
    try {
      await api.post(`/api/checklists/${checklistId}/items`, { text });
      setNewItemText((m) => ({ ...m, [checklistId]: "" }));
      await load();
    } catch (err) {
      toast.error("Could not add the item", err instanceof Error ? err.message : undefined);
    }
  }

  async function toggleChecklistItem(itemId: string, done: boolean) {
    try {
      await api.patch(`/api/checklist-items/${itemId}`, { done });
      await load();
    } catch {
      /* silent */
    }
  }

  async function deleteChecklistItem(itemId: string) {
    try {
      await api.delete(`/api/checklist-items/${itemId}`);
      await load();
    } catch {
      /* silent */
    }
  }

  async function deleteChecklist(checklistId: string) {
    try {
      await api.delete(`/api/checklists/${checklistId}`);
      await load();
    } catch {
      /* silent */
    }
  }

  async function sendComment() {
    if (!card || !comment.trim()) return;
    setSendingComment(true);
    try {
      await api.post(`/api/cards/${card.id}/comments`, { body: comment.trim() });
      setComment("");
      await load();
    } catch (err) {
      toast.error("Could not post the comment", err instanceof Error ? err.message : undefined);
    } finally {
      setSendingComment(false);
    }
  }

  async function uploadFile(file: File) {
    if (!card) return;
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await fetch(`/api/cards/${card.id}/attachments`, {
        method: "POST",
        headers: { "x-ritm-client": "1" },
        body: form,
      });
      const payload = await res.json();
      if (!payload.ok) throw new Error(payload.error ?? tr("a.299cb00a7a"));
      toast.success(tr("a.1e9721aa6e"));
      await load();
    } catch (err) {
      toast.error("Could not upload the file", err instanceof Error ? err.message : undefined);
    }
  }

  async function deleteAttachment(attachmentId: string) {
    if (!card) return;
    try {
      await api.delete(`/api/cards/${card.id}/attachments`, { attachmentId });
      await load();
    } catch {
      /* silent */
    }
  }

  async function deleteCard() {
    if (!card) return;
    try {
      await api.delete(`/api/cards/${card.id}`);
      toast.success(tr("a.fda9ea5dbc"));
      onClose();
      onChanged();
    } catch (err) {
      toast.error("Could not delete the task", err instanceof Error ? err.message : undefined);
    }
  }

  const checklistProgress = (cl: ChecklistDto) => {
    const total = cl.items.length;
    const done = cl.items.filter((i) => i.done).length;
    return { total, done, percent: total > 0 ? Math.round((done / total) * 100) : 0 };
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        className="max-w-2xl"
        title={
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => canManage && title.trim() && title !== card?.title && void saveDetails()}
            disabled={!canManage}
            className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-base font-semibold text-text transition-colors hover:border-border focus:border-accent focus:outline-none"
          />
        }
        description={
          card ? (
            <span className="flex items-center gap-1.5 px-1">
              in <span className="font-medium text-text">{card.boardName}</span> · {card.columnName}
            </span>
          ) : undefined
        }
      >
        <DialogBody className="flex flex-col gap-6">
          {loading && !card ? (
            <div className="py-10 text-center text-[0.8125rem] text-text-tertiary">{tr("a.05f28a1ce0")}</div>
          ) : card ? (
            <>
              {/* Meta controls */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">{tr("a.502996d979")}</label>
                  <Select value={priority} onValueChange={(v) => { setPriority(v as Priority); if (canManage) void saveDetails({ priority: v as Priority }); }} disabled={!canManage}>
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
                  <label className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">{tr("a.2e79cbc13b")}</label>
                  <div className="flex items-center gap-2">
                    <Input
                      type="date"
                      value={dueDate}
                      disabled={!canManage}
                      onChange={(e) => setDueDate(e.target.value)}
                      onBlur={() => canManage && void saveDetails({ dueDate: dueDate ? new Date(dueDate).toISOString() : null })}
                    />
                    <Button
                      variant="ghost"
                      size="iconSm"
                      title={tr("a.bfd8b498aa")}
                      disabled={!canManage}
                      onClick={() => void saveDetails({ completed: !card.completedAt })}
                    >
                      <CheckSquare className={cn("size-4", card.completedAt ? "text-success" : "text-text-tertiary")} />
                    </Button>
                  </div>
                </div>
              </div>

              {/* Assignees */}
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">
                  <AtSign className="size-3.5" /> Assignees
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {team.map((u) => {
                    const assigned = card.assignees.some((a) => a.id === u.id);
                    return (
                      <button
                        key={u.id}
                        disabled={!canManage}
                        onClick={() => void toggleAssignee(u.id)}
                        className={cn(
                          "flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-2.5 text-[0.75rem] transition-colors",
                          assigned ? "border-accent bg-accent-soft text-accent-soft-text" : "border-border text-text-secondary hover:border-border-strong"
                        )}
                      >
                        <Avatar name={u.name} src={u.avatarPath} className="size-5" />
                        {u.name}
                      </button>
                    );
                  })}
                  {team.length === 0 && <span className="text-[0.75rem] text-text-tertiary">{tr("a.e69dff1360")}</span>}
                </div>
              </div>

              {/* Labels */}
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">
                  <Tag className="size-3.5" /> Labels
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {card.labels.map((l) => (
                    <LabelChip key={l.id} label={l} onRemove={canManage ? () => void toggleLabel(l.id) : undefined} />
                  ))}
                  {boardLabels
                    .filter((l) => !card.labels.some((cl) => cl.id === l.id))
                    .map((l) => (
                      <button
                        key={l.id}
                        disabled={!canManage}
                        onClick={() => void toggleLabel(l.id)}
                        className="rounded-full border border-dashed border-border-strong px-2.5 py-1 text-[0.6875rem] text-text-tertiary hover:border-accent hover:text-accent"
                      >
                        + {l.name}
                      </button>
                    ))}
                  {canManage && (
                    showLabelForm ? (
                      <span className="flex items-center gap-1.5">
                        <Input
                          value={newLabelName}
                          onChange={(e) => setNewLabelName(e.target.value)}
                          placeholder={tr("a.a841be481a")}
                          className="h-7 w-28 text-xs"
                          autoFocus
                          onKeyDown={(e) => e.key === "Enter" && void createLabel()}
                        />
                        <Select value={newLabelColor} onValueChange={setNewLabelColor}>
                          <SelectTrigger className="h-7 w-24 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {LABEL_COLORS.map((c) => (
                              <SelectItem key={c} value={c}>
                                <span className="flex items-center gap-1.5">
                                  <span className="size-2.5 rounded-full" style={{ background: LABEL_COLOR_STYLE[c].text }} />
                                  {c}
                                </span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button size="sm" onClick={() => void createLabel()}>{tr("a.ec211f7c20")}</Button>
                        <Button size="sm" variant="ghost" onClick={() => setShowLabelForm(false)}><X /></Button>
                      </span>
                    ) : (
                      <button
                        onClick={() => setShowLabelForm(true)}
                        className="rounded-full border border-dashed border-border-strong px-2.5 py-1 text-[0.6875rem] text-text-tertiary hover:border-accent hover:text-accent"
                      >
                        + New label
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Description */}
              <div>
                <p className="mb-2 text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">{tr("a.b5a7adde1a")}</p>
                <Textarea
                  value={description}
                  disabled={!canManage}
                  onChange={(e) => setDescription(e.target.value)}
                  onBlur={() => canManage && description !== card.description && void saveDetails()}
                  rows={4}
                  placeholder={tr("a.b95188ae78")}
                />
                {canManage && (
                  <div className="mt-2 flex justify-end">
                    <Button size="sm" variant="secondary" loading={savingDetails} onClick={() => void saveDetails()}>
                      <Save className="size-3.5" /> Save details
                    </Button>
                  </div>
                )}
              </div>

              {/* Checklists */}
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">
                  <CheckSquare className="size-3.5" /> Checklists
                </p>
                <div className="flex flex-col gap-3">
                  {card.checklists.map((cl) => {
                    const progress = checklistProgress(cl);
                    return (
                      <div key={cl.id} className="rounded-[10px] border border-border p-3">
                        <div className="mb-2 flex items-center gap-2">
                          <p className="flex-1 text-[0.8125rem] font-semibold text-text">{cl.title}</p>
                          <span className="text-[0.6875rem] tabular-nums text-text-tertiary">{progress.done}/{progress.total}</span>
                          {canManage && (
                            <button onClick={() => void deleteChecklist(cl.id)} className="rounded-md p-1 text-text-tertiary hover:bg-danger-soft hover:text-danger">
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="mb-2.5 h-1 w-full overflow-hidden rounded-full bg-surface-3">
                          <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${progress.percent}%` }} />
                        </div>
                        <div className="flex flex-col gap-1">
                          {cl.items.map((item) => (
                            <div key={item.id} className="group flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-surface-2">
                              <Checkbox
                                checked={item.done}
                                disabled={!canManage}
                                onCheckedChange={(v) => void toggleChecklistItem(item.id, v === true)}
                              />
                              <span className={cn("flex-1 text-[0.8125rem]", item.done ? "text-text-tertiary line-through" : "text-text")}>
                                {item.text}
                              </span>
                              {canManage && (
                                <button
                                  onClick={() => void deleteChecklistItem(item.id)}
                                  className="rounded p-0.5 text-text-tertiary opacity-0 hover:text-danger group-hover:opacity-100"
                                >
                                  <X className="size-3" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                        {canManage && (
                          <div className="mt-2 flex items-center gap-1.5">
                            <Input
                              value={newItemText[cl.id] ?? ""}
                              onChange={(e) => setNewItemText((m) => ({ ...m, [cl.id]: e.target.value }))}
                              placeholder={tr("a.159bad43e9")}
                              className="h-7 text-xs"
                              onKeyDown={(e) => e.key === "Enter" && void addChecklistItem(cl.id)}
                            />
                            <Button size="sm" variant="ghost" onClick={() => void addChecklistItem(cl.id)}><Plus /></Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {canManage && (
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={newChecklistTitle}
                        onChange={(e) => setNewChecklistTitle(e.target.value)}
                        placeholder={tr("a.665997639e")}
                        className="h-8"
                        onKeyDown={(e) => e.key === "Enter" && void addChecklist()}
                      />
                      <Button size="sm" variant="secondary" disabled={!newChecklistTitle.trim()} onClick={() => void addChecklist()}>
                        <Plus /> Checklist
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* Attachments */}
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">
                  <Paperclip className="size-3.5" /> Attachments
                </p>
                <div className="flex flex-col gap-1.5">
                  {card.attachments.map((a) => (
                    <div key={a.id} className="flex items-center gap-2.5 rounded-[9px] border border-border px-3 py-2">
                      <Paperclip className="size-4 text-text-tertiary" />
                      <a href={a.url} target="_blank" rel="noreferrer" className="flex-1 truncate text-[0.8125rem] text-accent hover:underline">
                        {a.fileName}
                      </a>
                      <span className="text-[0.6875rem] text-text-tertiary">{(a.size / 1024).toFixed(0)} KB</span>
                      {canManage && (
                        <button onClick={() => void deleteAttachment(a.id)} className="rounded p-1 text-text-tertiary hover:text-danger">
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {canManage && (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void uploadFile(f);
                          e.target.value = "";
                        }}
                      />
                      <Button size="sm" variant="secondary" className="self-start" onClick={() => fileInputRef.current?.click()}>
                        <Paperclip /> Attach file
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* Comments */}
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">
                  <MessageSquare className="size-3.5" /> Comments ({card.comments.length})
                </p>
                <div className="flex flex-col gap-3">
                  {card.comments.map((c) => (
                    <div key={c.id} className="flex gap-2.5">
                      <Avatar name={c.user.name} src={c.user.avatarPath} className="size-7" />
                      <div className="flex-1 rounded-[10px] border border-border px-3 py-2">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-[0.75rem] font-semibold text-text">{c.user.name}</p>
                          <p className="text-[0.6875rem] text-text-tertiary">{formatRelative(c.createdAt)}</p>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-[0.8125rem] text-text-secondary">{c.body}</p>
                      </div>
                    </div>
                  ))}
                  <div className="flex items-start gap-2.5">
                    <Textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      rows={2}
                      placeholder={tr("a.a071ce2328")}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void sendComment();
                      }}
                    />
                    <Button size="icon" loading={sendingComment} disabled={!comment.trim()} onClick={() => void sendComment()}>
                      <Send />
                    </Button>
                  </div>
                </div>
              </div>

              {/* Footer meta */}
              <div className="flex items-center justify-between border-t border-border pt-3 text-[0.6875rem] text-text-tertiary">
                <span>
                  Created {formatDateTime(card.createdAt)} by {card.boardName ? "a teammate" : ""}
                </span>
                {canManage && (
                  <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft" onClick={() => void deleteCard()}>
                    <Trash2 /> Delete task
                  </Button>
                )}
              </div>
            </>
          ) : (
            <div className="py-10 text-center text-[0.8125rem] text-text-tertiary">{tr("a.105d3e0939")}</div>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
