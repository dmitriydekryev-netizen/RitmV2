"use client";

import * as React from "react";
import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { BookOpen, Clock, FileText, Plus, Search, Star, User } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogBody, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonCard } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { cn, formatRelative } from "@/lib/utils";
import type { WikiCategoryDto, WikiPageDto } from "@/lib/types";

export default function WikiPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const pagesApi = useApi<{ pages: WikiPageDto[] }>("/api/wiki");
  const categoriesApi = useApi<{ categories: WikiCategoryDto[] }>("/api/wiki/categories");

  const [query, setQuery] = React.useState("");
  const [tab, setTab] = React.useState("all");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [form, setForm] = React.useState({ title: "", content: "", categoryId: "none" });
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (searchParams.get("new") === "1") {
      setCreateOpen(true);
    }
  }, [searchParams]);

  const pages = (pagesApi.data?.pages ?? []).filter((p) =>
    (p.title + (p.excerpt ?? "")).toLowerCase().includes(query.toLowerCase())
  );
  const favorites = pages.filter((p) => p.isFavorite);

  async function createPage() {
    if (!form.title.trim()) {
      toast.warning(tr("a.c7a075353c"), tr("a.b7cb4e9e75"));
      return;
    }
    setSaving(true);
    try {
      const res = await api.post<{ page: { id: string } }>("/api/wiki", {
        title: form.title.trim(),
        content: form.content,
        categoryId: form.categoryId === "none" ? null : form.categoryId,
      });
      toast.success(tr("a.bcb5e7ad75"));
      setCreateOpen(false);
      router.push(`/wiki/${res.page.id}`);
    } catch (err) {
      toast.error("Could not create the page", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function toggleFavorite(page: WikiPageDto) {
    try {
      await api.post(`/api/wiki/${page.id}/favorite`);
      void pagesApi.refetch();
    } catch {
      /* silent */
    }
  }

  return (
    <>
      <PageHeader
        title="Wiki"
        description={tr("a.beb46c388d")}
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus /> New page
          </Button>
        }
      />

      <div className="mb-5 w-full max-w-xs">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("a.79f9216724")} icon={<Search />} />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-5">
          <TabsTrigger value="all"><BookOpen className="size-3.5" />{tr("a.ffe61bebc3")}</TabsTrigger>
          <TabsTrigger value="favorites"><Star className="size-3.5" />{tr("a.d789869473")}</TabsTrigger>
          <TabsTrigger value="categories"><FileText className="size-3.5" />{tr("a.af1b98adf7")}</TabsTrigger>
        </TabsList>

        <TabsContent value="all">
          {pagesApi.loading && !pagesApi.data ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
            </div>
          ) : pages.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title={query ? tr("a.9076cbba1d") : tr("a.a4bbcc71b3")}
              description={query ? tr("a.7edbb3459b") : tr("a.016e05da16")}
              action={!query ? <Button onClick={() => setCreateOpen(true)}><Plus />{tr("a.f026d99bab")}</Button> : undefined}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {pages.map((p) => (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22 }}
                  className="card group relative flex flex-col p-5 transition-colors hover:border-border-strong"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/wiki/${p.id}`} className="min-w-0 flex-1">
                      <h3 className="truncate text-[0.9375rem] font-semibold text-text transition-colors group-hover:text-accent">
                        {p.title}
                      </h3>
                    </Link>
                    <button
                      onClick={() => void toggleFavorite(p)}
                      className="rounded-md p-1 transition-colors hover:bg-surface-2"
                      title={p.isFavorite ? tr("a.7188286e36") : tr("a.910885435d")}
                    >
                      <Star className={cn("size-4", p.isFavorite ? "fill-warning text-warning" : "text-text-tertiary")} />
                    </button>
                  </div>
                  {p.excerpt && <p className="mt-2 line-clamp-2 text-[0.8125rem] text-text-secondary">{p.excerpt}</p>}
                  <div className="mt-3.5 flex items-center gap-2">
                    {p.categoryName && <Badge variant="neutral">{p.categoryName}</Badge>}
                  </div>
                  <div className="mt-auto flex items-center justify-between border-t border-border pt-3.5 text-[0.6875rem] text-text-tertiary">
                    <span className="inline-flex items-center gap-1.5"><User className="size-3.5" /> {p.author.name}</span>
                    <span className="inline-flex items-center gap-1.5"><Clock className="size-3.5" /> {formatRelative(p.updatedAt)}</span>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="favorites">
          {favorites.length === 0 ? (
            <EmptyState icon={Star} title={tr("a.9fdd47653b")} description={tr("a.141a94b566")} />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {favorites.map((p) => (
                <Link key={p.id} href={`/wiki/${p.id}`} className="card p-5 transition-colors hover:border-border-strong">
                  <h3 className="truncate text-[0.9375rem] font-semibold text-text">{p.title}</h3>
                  <p className="mt-1 text-[0.75rem] text-text-tertiary">Updated {formatRelative(p.updatedAt)}</p>
                </Link>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="categories">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(categoriesApi.data?.categories ?? []).map((c) => {
              const count = pages.filter((p) => p.categoryId === c.id).length;
              return (
                <div key={c.id} className="card p-5">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-[9px] bg-accent-soft">
                      <FileText className="size-4 text-accent" />
                    </span>
                    <div>
                      <p className="text-[0.875rem] font-semibold text-text">{c.name}</p>
                      <p className="text-[0.75rem] text-text-tertiary">{c.pageCount ?? count} pages</p>
                    </div>
                  </div>
                </div>
              );
            })}
            {(categoriesApi.data?.categories ?? []).length === 0 && (
              <EmptyState icon={FileText} title={tr("a.87bdf2b173")} description={tr("a.7556c6dbbe")} />
            )}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={createOpen} onOpenChange={(v) => { setCreateOpen(v); if (!v) router.replace("/wiki"); }}>
        <DialogContent title={tr("a.7992bddd22")} description={tr("a.6298dbb447")}>
          <DialogBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">{tr("a.b78a322350")}</label>
              <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder={tr("a.12cb401e3a")} autoFocus />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">{tr("a.3adbdb3ac0")}</label>
              <Select value={form.categoryId} onValueChange={(v) => setForm((f) => ({ ...f, categoryId: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{tr("a.d79de24a93")}</SelectItem>
                  {(categoriesApi.data?.categories ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">{tr("a.fcf830e17b")}</label>
              <Textarea
                rows={5}
                value={form.content}
                onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
                placeholder={"# Heading\nWrite in Markdown…"}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={saving}>{tr("a.ea4788705e")}</Button>
            <Button onClick={() => void createPage()} loading={saving}>{tr("a.f026d99bab")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
