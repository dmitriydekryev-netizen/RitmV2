"use client";

import * as React from "react";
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
      toast.warning("Title required", "Please enter a page title.");
      return;
    }
    setSaving(true);
    try {
      const res = await api.post<{ page: { id: string } }>("/api/wiki", {
        title: form.title.trim(),
        content: form.content,
        categoryId: form.categoryId === "none" ? null : form.categoryId,
      });
      toast.success("Page created");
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
        description="Internal knowledge base — documentation, guides and processes."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus /> New page
          </Button>
        }
      />

      <div className="mb-5 w-full max-w-xs">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search the wiki…" icon={<Search />} />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-5">
          <TabsTrigger value="all"><BookOpen className="size-3.5" /> All pages</TabsTrigger>
          <TabsTrigger value="favorites"><Star className="size-3.5" /> Favorites</TabsTrigger>
          <TabsTrigger value="categories"><FileText className="size-3.5" /> Categories</TabsTrigger>
        </TabsList>

        <TabsContent value="all">
          {pagesApi.loading && !pagesApi.data ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
            </div>
          ) : pages.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title={query ? "Nothing found" : "The wiki is empty"}
              description={query ? "Try a different search query." : "Create the first page to start building your knowledge base."}
              action={!query ? <Button onClick={() => setCreateOpen(true)}><Plus /> Create page</Button> : undefined}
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
                      title={p.isFavorite ? "Remove from favorites" : "Add to favorites"}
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
            <EmptyState icon={Star} title="No favorites yet" description="Mark useful pages with the star icon to find them here quickly." />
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
              <EmptyState icon={FileText} title="No categories" description="Categories are created by administrators in the wiki settings." />
            )}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={createOpen} onOpenChange={(v) => { setCreateOpen(v); if (!v) router.replace("/wiki"); }}>
        <DialogContent title="Create wiki page" description="You can add content right after creating the page.">
          <DialogBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Title</label>
              <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Page title" autoFocus />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Category</label>
              <Select value={form.categoryId} onValueChange={(v) => setForm((f) => ({ ...f, categoryId: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No category</SelectItem>
                  {(categoriesApi.data?.categories ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Initial content</label>
              <Textarea
                rows={5}
                value={form.content}
                onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
                placeholder={"# Heading\nWrite in Markdown…"}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={() => void createPage()} loading={saving}>Create page</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
