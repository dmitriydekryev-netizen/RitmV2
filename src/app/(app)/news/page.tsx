"use client";

import * as React from "react";
import {
  Heart,
  Megaphone,
  Plus,
  Search,
  Trash2,
  Eye,
  Pin,
  PartyPopper,
  Rocket,
  GraduationCap,
  Building2,
  Users,
  Package,
  type LucideIcon,
} from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogBody, DialogFooter } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonCard } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { useLang, tr } from "@/lib/i18n";
import { api } from "@/lib/api";
import { cn, formatRelative } from "@/lib/utils";
import type { MeDto } from "@/lib/types";

interface NewsPost {
  id: string;
  title: string;
  content: string;
  category: string;
  pinned: boolean;
  views: number;
  likes: number;
  liked: boolean;
  authorName: string;
  authorId: string;
  createdAt: string;
}

const CATEGORY_META: Record<string, { labelKey: string; icon: LucideIcon; tile: string }> = {
  general: { labelKey: "news.cat.general", icon: Megaphone, tile: "from-[#8b5cf6] to-[#6d28d9]" },
  team: { labelKey: "news.cat.team", icon: PartyPopper, tile: "from-[#34d399] to-[#059669]" },
  product: { labelKey: "news.cat.product", icon: Package, tile: "from-[#60a5fa] to-[#2563eb]" },
  release: { labelKey: "news.cat.release", icon: Rocket, tile: "from-[#f472b6] to-[#db2777]" },
  development: { labelKey: "news.cat.development", icon: GraduationCap, tile: "from-[#fbbf24] to-[#d97706]" },
  office: { labelKey: "news.cat.office", icon: Building2, tile: "from-[#a78bfa] to-[#7c3aed]" },
};

const CHIPS = ["all", "team", "product", "release", "development", "office", "general"];

export default function NewsPage() {
  const { t } = useLang();
  const toast = useToast();
  const { data, loading, refetch } = useApi<{ rows: NewsPost[]; me?: MeDto }>("/api/news");
  const [q, setQ] = React.useState("");
  const [chip, setChip] = React.useState("all");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [content, setContent] = React.useState("");
  const [category, setCategory] = React.useState("general");
  const [saving, setSaving] = React.useState(false);

  const rows = (data?.rows ?? []).filter(
    (p) =>
      (chip === "all" || p.category === chip) &&
      (!q.trim() || p.title.toLowerCase().includes(q.trim().toLowerCase()))
  );

  async function createPost() {
    if (title.trim().length < 2) return;
    setSaving(true);
    try {
      await api.post("/api/news", { title: title.trim(), content: content.trim(), category });
      toast.success(t("news.created"));
      setCreateOpen(false);
      setTitle("");
      setContent("");
      void refetch();
    } catch {
      toast.error(t("common.error"));
    } finally {
      setSaving(false);
    }
  }

  async function toggleLike(post: NewsPost) {
    try {
      await api.post(`/api/news/${post.id}/like`);
      void refetch();
    } catch {
      /* silent */
    }
  }

  async function removePost(post: NewsPost) {
    try {
      await api.delete(`/api/news/${post.id}`);
      toast.success(t("news.deleted"));
      void refetch();
    } catch {
      toast.error(t("common.error"));
    }
  }

  return (
    <>
      <PageHeader
        title={t("news.title")}
        description={t("news.subtitle")}
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus /> {t("news.create")}
          </Button>
        }
      />

      {/* Search + chips */}
      <div className="mb-4 flex flex-col gap-3">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-tertiary" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("news.search")}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CHIPS.map((c) => (
            <button
              key={c}
              onClick={() => setChip(c)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-[0.75rem] font-medium transition-all",
                chip === c
                  ? "gradient-brand text-white shadow-[0_4px_12px_-2px_rgba(217,44,56,0.45)]"
                  : "border border-border bg-surface text-text-secondary hover:border-border-strong"
              )}
            >
              {c === "all" ? t("common.all") : t(CATEGORY_META[c]?.labelKey ?? c)}
            </button>
          ))}
        </div>
      </div>

      {/* Feed */}
      {loading && !data ? (
        <div className="flex flex-col gap-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState icon={Megaphone} title={t("news.empty")} description={t("news.emptyDesc")} />
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((post) => {
            const meta = CATEGORY_META[post.category] ?? CATEGORY_META.general;
            return (
              <article key={post.id} className="card card-hover flex gap-4 p-4">
                <div
                  className={cn(
                    "flex size-16 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br text-white shadow-sm",
                    meta.tile
                  )}
                >
                  <meta.icon className="size-7" strokeWidth={1.8} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="accent">{t(meta.labelKey)}</Badge>
                    <span className="text-[0.6875rem] text-text-tertiary">{formatRelative(post.createdAt)}</span>
                    {post.pinned && (
                      <span className="inline-flex items-center gap-1 text-[0.6875rem] font-medium text-accent">
                        <Pin className="size-3" /> {t("news.pinned")}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-[0.9375rem] font-semibold leading-snug text-text">{post.title}</h3>
                  {post.content && (
                    <p className="mt-1 line-clamp-2 text-[0.8125rem] text-text-secondary">{post.content}</p>
                  )}
                  <div className="mt-2.5 flex items-center gap-4 text-[0.75rem] text-text-tertiary">
                    <span className="inline-flex items-center gap-1.5">
                      <Eye className="size-3.5" /> {post.views}
                    </span>
                    <button
                      onClick={() => void toggleLike(post)}
                      className={cn(
                        "inline-flex items-center gap-1.5 transition-colors hover:text-accent",
                        post.liked && "text-accent"
                      )}
                    >
                      <Heart className={cn("size-3.5", post.liked && "fill-accent")} /> {post.likes}
                    </button>
                    <span className="ml-auto truncate">{post.authorName}</span>
                    <button
                      onClick={() => void removePost(post)}
                      className="rounded-md p-1 text-text-tertiary transition-colors hover:bg-danger-soft hover:text-danger"
                      aria-label={t("common.delete")}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent title={t("news.create")} description={t("news.createDesc")}>
          <DialogBody>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium text-text">{t("common.name")}</label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("news.title")} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium text-text">{t("news.category")}</label>
                <div className="flex flex-wrap gap-1.5">
                  {Object.keys(CATEGORY_META).map((c) => (
                    <button
                      key={c}
                      onClick={() => setCategory(c)}
                      className={cn(
                        "rounded-full px-3 py-1.5 text-[0.75rem] font-medium transition-colors",
                        category === c ? "bg-accent text-white" : "border border-border text-text-secondary"
                      )}
                    >
                      {t(CATEGORY_META[c].labelKey)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium text-text">{t("common.description")}</label>
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={5}
                  className="w-full rounded-[9px] border border-border bg-surface px-3 py-2 text-[0.8125rem] text-text outline-none transition-colors focus:border-accent"
                  placeholder={t("news.contentPlaceholder")}
                />
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button loading={saving} onClick={() => void createPost()}>
              {t("common.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
