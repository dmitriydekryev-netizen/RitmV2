"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  FolderKanban,
  Globe,
  LayoutGrid,
  Search,
  User,
  FileText,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";
import { Spinner } from "@/components/ui/spinner";
import { Kbd } from "@/components/ui/primitives";

export interface SearchHit {
  type: "project" | "board" | "card" | "wiki" | "monitor" | "user";
  id: string;
  title: string;
  subtitle: string;
  link: string;
}

const ICONS: Record<SearchHit["type"], LucideIcon> = {
  project: FolderKanban,
  board: LayoutGrid,
  card: FileText,
  wiki: BookOpen,
  monitor: Globe,
  user: User,
};

const TYPE_LABELS: Record<SearchHit["type"], string> = {
  project: "Projects",
  board: "Boards",
  card: "Tasks",
  wiki: "Wiki",
  monitor: "Monitoring",
  user: "People",
};

export function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [hits, setHits] = React.useState<SearchHit[]>([]);
  const [loading, setLoading] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const debounceRef = React.useRef<number | undefined>(undefined);

  React.useEffect(() => {
    if (open) {
      setQuery("");
      setHits([]);
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  function onChange(value: string) {
    setQuery(value);
    window.clearTimeout(debounceRef.current);
    if (value.trim().length < 2) {
      setHits([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    debounceRef.current = window.setTimeout(async () => {
      try {
        const data = await api.get<{ hits: SearchHit[] }>(
          `/api/search?q=${encodeURIComponent(value.trim())}`
        );
        setHits(data.hits);
      } catch {
        setHits([]);
      } finally {
        setLoading(false);
      }
    }, 220);
  }

  function go(hit: SearchHit) {
    onClose();
    router.push(hit.link);
  }

  const grouped = hits.reduce<Record<string, SearchHit[]>>((acc, hit) => {
    (acc[hit.type] ??= []).push(hit);
    return acc;
  }, {});

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[60] bg-[var(--overlay)] backdrop-blur-[3px]"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.985 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="fixed left-1/2 top-[12vh] z-[61] w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-[14px] border border-border bg-surface shadow-[var(--shadow-lg)]"
          >
            <div className="flex items-center gap-3 border-b border-border px-4">
              {loading ? <Spinner className="size-4 text-accent" /> : <Search className="size-4 text-text-tertiary" />}
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => onChange(e.target.value)}
                placeholder="Search projects, tasks, wiki, sites and people…"
                className="h-13 flex-1 bg-transparent text-[0.875rem] text-text outline-none placeholder:text-text-tertiary"
              />
              <Kbd>Esc</Kbd>
            </div>

            <div className="max-h-[420px] overflow-y-auto p-2">
              {query.trim().length < 2 ? (
                <p className="px-3 py-8 text-center text-[0.8125rem] text-text-tertiary">
                  Type at least 2 characters to search across the workspace.
                </p>
              ) : hits.length === 0 && !loading ? (
                <p className="px-3 py-8 text-center text-[0.8125rem] text-text-tertiary">
                  No results found for “{query}”.
                </p>
              ) : (
                Object.entries(grouped).map(([type, group]) => (
                  <div key={type} className="mb-1.5">
                    <p className="px-2.5 pb-1 pt-2 text-[0.625rem] font-semibold uppercase tracking-wider text-text-tertiary">
                      {TYPE_LABELS[type as SearchHit["type"]]}
                    </p>
                    {group.map((hit) => {
                      const Icon = ICONS[hit.type];
                      return (
                        <button
                          key={`${hit.type}-${hit.id}`}
                          onClick={() => go(hit)}
                          className="group flex w-full items-center gap-3 rounded-[8px] px-2.5 py-2 text-left transition-colors hover:bg-surface-2"
                        >
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-surface-2 text-text-secondary group-hover:bg-surface-3">
                            <Icon className="size-4" strokeWidth={1.8} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[0.8125rem] font-medium text-text">{hit.title}</span>
                            {hit.subtitle && (
                              <span className="block truncate text-[0.6875rem] text-text-tertiary">{hit.subtitle}</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export function SearchEmpty({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-2 py-10 text-center", className)}>
      <Search className="size-8 text-text-tertiary" strokeWidth={1.4} />
      <p className="text-[0.8125rem] text-text-secondary">Nothing found</p>
    </div>
  );
}
