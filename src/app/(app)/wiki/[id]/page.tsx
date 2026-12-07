"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Bold,
  Code,
  Eye,
  Heading1,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  MessageSquareQuote,
  Pencil,
  Save,
  Star,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoader } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Markdown } from "@/components/wiki/markdown";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { cn, formatDateTime, formatRelative } from "@/lib/utils";
import type { WikiPageDetailDto } from "@/lib/types";

export default function WikiDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { data, loading, error, refetch } = useApi<{ page: WikiPageDetailDto }>(params.id ? `/api/wiki/${params.id}` : null);

  const [editing, setEditing] = React.useState(false);
  const [tab, setTab] = React.useState<"write" | "preview">("write");
  const [title, setTitle] = React.useState("");
  const [content, setContent] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleteLoading, setDeleteLoading] = React.useState(false);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  const page = data?.page;

  React.useEffect(() => {
    if (page) {
      setTitle(page.title);
      setContent(page.content);
    }
  }, [page]);

  function insert(before: string, after = "", block = false) {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = content.slice(start, end);
    const inserted = block
      ? `${before}\n${selected || "text"}\n${after}`
      : `${before}${selected || "text"}${after}`;
    const next = content.slice(0, start) + inserted + content.slice(end);
    setContent(next);
    window.setTimeout(() => {
      ta.focus();
      const pos = start + before.length + (selected || "text").length;
      ta.setSelectionRange(pos, pos);
    }, 0);
  }

  async function save() {
    if (!page) return;
    if (!title.trim()) {
      toast.warning("Title required");
      return;
    }
    setSaving(true);
    try {
      await api.patch(`/api/wiki/${page.id}`, { title: title.trim(), content });
      toast.success("Page saved");
      setEditing(false);
      void refetch();
    } catch (err) {
      toast.error("Could not save the page", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function toggleFavorite() {
    if (!page) return;
    try {
      await api.post(`/api/wiki/${page.id}/favorite`);
      void refetch();
    } catch {
      /* silent */
    }
  }

  async function remove() {
    if (!page) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/api/wiki/${page.id}`);
      toast.success("Page deleted");
      router.replace("/wiki");
    } catch (err) {
      toast.error("Could not delete the page", err instanceof Error ? err.message : undefined);
      setDeleteLoading(false);
    }
  }

  if (loading && !page) return <PageLoader label="Loading page…" />;
  if (error || !page) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Page not found"
        description={error ?? "It may have been deleted."}
        action={<Button asChild variant="secondary"><Link href="/wiki"><ArrowLeft /> Back to wiki</Link></Button>}
      />
    );
  }

  return (
    <>
      <Link href="/wiki" className="mb-4 inline-flex items-center gap-1.5 text-[0.8125rem] text-text-secondary transition-colors hover:text-text">
        <ArrowLeft className="size-4" /> Wiki
      </Link>

      <PageHeader
        title={
          editing ? (
            <Input value={title} onChange={(e) => setTitle(e.target.value)} className="h-11 max-w-xl text-base" />
          ) : (
            page.title
          )
        }
        description={
          <span className="flex flex-wrap items-center gap-2 text-[0.75rem]">
            {page.categoryName && <Badge variant="neutral">{page.categoryName}</Badge>}
            <span>by {page.author.name}</span>
            <span>·</span>
            <span>updated {formatRelative(page.updatedAt)}</span>
          </span>
        }
        actions={
          editing ? (
            <>
              <Button variant="secondary" onClick={() => { setEditing(false); setTitle(page.title); setContent(page.content); }}>
                <X /> Cancel
              </Button>
              <Button loading={saving} onClick={() => void save()}>
                <Save /> Save page
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={() => void toggleFavorite()}>
                <Star className={cn(page.isFavorite && "fill-warning text-warning")} /> {page.isFavorite ? "Favorited" : "Favorite"}
              </Button>
              <Button variant="secondary" onClick={() => setEditing(true)}><Pencil /> Edit</Button>
              <Button variant="destructive" onClick={() => setDeleteOpen(true)}><Trash2 /> Delete</Button>
            </>
          )
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_260px]">
        {/* Content */}
        <div className="card min-w-0 p-6 md:p-8">
          {editing ? (
            <Tabs value={tab} onValueChange={(v) => setTab(v as "write" | "preview")}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <TabsList>
                  <TabsTrigger value="write"><Pencil className="size-3.5" /> Write</TabsTrigger>
                  <TabsTrigger value="preview"><Eye className="size-3.5" /> Preview</TabsTrigger>
                </TabsList>
                {/* Toolbar */}
                <div className="flex flex-wrap items-center gap-0.5 rounded-[9px] border border-border bg-surface-2 p-1">
                  {[
                    { icon: Heading1, label: "Heading 1", action: () => insert("# ", "", true), block: true },
                    { icon: Heading2, label: "Heading 2", action: () => insert("## ", "", true), block: true },
                    { icon: Bold, label: "Bold", action: () => insert("**", "**") },
                    { icon: Italic, label: "Italic", action: () => insert("*", "*") },
                    { icon: List, label: "Bullet list", action: () => insert("- ", "", true), block: true },
                    { icon: ListOrdered, label: "Numbered list", action: () => insert("1. ", "", true), block: true },
                    { icon: MessageSquareQuote, label: "Quote", action: () => insert("> ", "", true), block: true },
                    { icon: Code, label: "Code block", action: () => insert("```\n", "\n```", true), block: true },
                    { icon: Link2, label: "Link", action: () => insert("[", "](https://)") },
                    { icon: Table2, label: "Table", action: () => insert("| Column | Column |\n| --- | --- |\n| Cell | Cell |", "", true), block: true },
                  ].map((t) => (
                    <button
                      key={t.label}
                      onClick={t.action}
                      title={t.label}
                      className="rounded-md p-1.5 text-text-secondary transition-colors hover:bg-surface hover:text-text"
                    >
                      <t.icon className="size-4" />
                    </button>
                  ))}
                </div>
              </div>

              <TabsContent value="write">
                <textarea
                  ref={textareaRef}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write in Markdown…"
                  className="min-h-[520px] w-full resize-y rounded-[10px] border border-border bg-surface px-4 py-3 font-mono text-[0.8125rem] leading-relaxed text-text outline-none transition-colors focus:border-accent"
                />
              </TabsContent>
              <TabsContent value="preview">
                <div className="min-h-[520px]">
                  {content.trim() ? (
                    <Markdown content={content} />
                  ) : (
                    <p className="py-16 text-center text-[0.8125rem] text-text-tertiary">Nothing to preview yet.</p>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          ) : page.content.trim() ? (
            <Markdown content={page.content} />
          ) : (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <p className="text-[0.875rem] text-text-secondary">This page has no content yet.</p>
              <Button onClick={() => setEditing(true)}><Pencil /> Start writing</Button>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="flex flex-col gap-4">
          <div className="card p-5">
            <p className="mb-3 text-[0.8125rem] font-semibold text-text">Page info</p>
            <dl className="flex flex-col gap-2 text-[0.8125rem]">
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">Author</dt>
                <dd className="truncate text-text">{page.author.name}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">Created</dt>
                <dd className="text-text">{formatDateTime(page.createdAt)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">Updated</dt>
                <dd className="text-text">{formatDateTime(page.updatedAt)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">Slug</dt>
                <dd className="max-w-[55%] truncate font-mono text-xs text-text">{page.slug}</dd>
              </div>
            </dl>
          </div>

          {page.versions && page.versions.length > 0 && (
            <div className="card p-5">
              <p className="mb-3 text-[0.8125rem] font-semibold text-text">Edit history</p>
              <div className="flex flex-col gap-2.5">
                {page.versions.slice(0, 8).map((v) => (
                  <div key={v.id} className="flex items-start gap-2">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
                    <div className="min-w-0">
                      <p className="truncate text-[0.75rem] text-text">
                        <span className="font-medium">{v.editedBy.name}</span> edited
                      </p>
                      <p className="text-[0.6875rem] text-text-tertiary">{formatRelative(v.createdAt)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete page "${page.title}"?`}
        description="The page and its edit history will be permanently removed."
        confirmLabel="Delete page"
        destructive
        loading={deleteLoading}
        onConfirm={remove}
      />
    </>
  );
}
