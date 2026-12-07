"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  FolderKanban,
  Globe,
  Languages,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Megaphone,
  Moon,
  Search,
  Sparkles,
  Sun,
  User,
  UserPlus,
  FileText,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";
import { Spinner } from "@/components/ui/spinner";
import { Kbd } from "@/components/ui/primitives";
import { useTheme } from "@/components/theme-provider";
import { useLang } from "@/lib/i18n";
import type { MeDto } from "@/lib/types";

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

const TYPE_KEYS: Record<SearchHit["type"], string> = {
  project: "search.projects",
  board: "search.boards",
  card: "search.tasks",
  wiki: "search.wiki",
  monitor: "search.monitoring",
  user: "search.people",
};

interface PaletteAction {
  id: string;
  label: string;
  icon: LucideIcon;
  run: () => void;
}

export function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void; me?: MeDto }) {
  const router = useRouter();
  const { theme, toggle } = useTheme();
  const { t, lang, setLang } = useLang();
  const [query, setQuery] = React.useState("");
  const [hits, setHits] = React.useState<SearchHit[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const debounceRef = React.useRef<number | undefined>(undefined);

  React.useEffect(() => {
    if (open) {
      setQuery("");
      setHits([]);
      setActive(0);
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
    setActive(0);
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

  function go(link: string) {
    onClose();
    router.push(link);
  }

  const actions: PaletteAction[] = React.useMemo(() => {
    const list: PaletteAction[] = [
      { id: "nav-overview", label: t("nav.overview"), icon: LayoutDashboard, run: () => go("/overview") },
      { id: "nav-projects", label: t("nav.projects"), icon: FolderKanban, run: () => go("/projects") },
      { id: "nav-boards", label: t("nav.boards"), icon: LayoutGrid, run: () => go("/boards") },
      { id: "nav-news", label: t("tab.news"), icon: Megaphone, run: () => go("/news") },
      { id: "nav-arena", label: t("tab.arena"), icon: Sparkles, run: () => go("/assistant") },
      { id: "nav-monitoring", label: t("nav.monitoring"), icon: Globe, run: () => go("/monitoring") },
      { id: "nav-wiki", label: t("nav.wiki"), icon: BookOpen, run: () => go("/wiki") },
      { id: "act-project", label: t("header.newProject"), icon: FolderKanban, run: () => go("/projects?new=1") },
      { id: "act-board", label: t("header.newBoard"), icon: LayoutGrid, run: () => go("/boards?new=1") },
      { id: "act-task", label: t("header.newTask"), icon: Zap, run: () => go("/boards?newCard=1") },
      { id: "act-site", label: t("header.addSite"), icon: Globe, run: () => go("/monitoring?new=1") },
      { id: "act-invite", label: t("header.inviteTeammate"), icon: UserPlus, run: () => go("/team?invite=1") },
      {
        id: "toggle-theme",
        label: `${t("header.toggleTheme")} · ${theme === "dark" ? t("header.light") : t("header.dark")}`,
        icon: theme === "dark" ? Sun : Moon,
        run: () => {
          toggle();
          onClose();
        },
      },
      {
        id: "toggle-lang",
        label: `${t("header.changeLanguage")} · ${lang === "ru" ? "English" : "Русский"}`,
        icon: Languages,
        run: () => {
          setLang(lang === "ru" ? "en" : "ru");
          onClose();
        },
      },
    ];
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, theme, lang]);

  const filteredActions = query.trim().length < 2 ? actions : [];
  const grouped = hits.reduce<Record<string, SearchHit[]>>((acc, hit) => {
    (acc[hit.type] ??= []).push(hit);
    return acc;
  }, {});
  const flatHits = hits;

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
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActive((a) => Math.min(a + 1, (query.trim().length < 2 ? actions.length : flatHits.length) - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActive((a) => Math.max(a - 1, 0));
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    if (query.trim().length < 2) actions[active]?.run();
                    else if (flatHits[active]) go(flatHits[active].link);
                  }
                }}
                placeholder={t("search.placeholder")}
                className="h-13 flex-1 bg-transparent text-[0.875rem] text-text outline-none placeholder:text-text-tertiary"
              />
              <Kbd>Esc</Kbd>
            </div>

            <div className="max-h-[420px] overflow-y-auto p-2">
              {query.trim().length < 2 ? (
                <div>
                  <p className="px-2.5 pb-1 pt-2 text-[0.625rem] font-semibold uppercase tracking-wider text-text-tertiary">
                    {t("search.actions")}
                  </p>
                  {filteredActions.map((action, i) => (
                    <button
                      key={action.id}
                      onClick={action.run}
                      onMouseEnter={() => setActive(i)}
                      className={cn(
                        "group flex w-full items-center gap-3 rounded-[8px] px-2.5 py-2 text-left transition-colors",
                        i === active ? "bg-surface-2" : "hover:bg-surface-2"
                      )}
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-surface-2 text-text-secondary group-hover:bg-surface-3">
                        <action.icon className="size-4" strokeWidth={1.8} />
                      </span>
                      <span className="truncate text-[0.8125rem] font-medium text-text">{action.label}</span>
                    </button>
                  ))}
                  <p className="px-3 pb-2 pt-3 text-center text-[0.6875rem] text-text-tertiary">
                    <Kbd>↑</Kbd> <Kbd>↓</Kbd> {t("search.hint")}
                  </p>
                </div>
              ) : hits.length === 0 && !loading ? (
                <p className="px-3 py-8 text-center text-[0.8125rem] text-text-tertiary">
                  {t("search.noResults")} “{query}”.
                </p>
              ) : (
                Object.entries(grouped).map(([type, group]) => (
                  <div key={type} className="mb-1.5">
                    <p className="px-2.5 pb-1 pt-2 text-[0.625rem] font-semibold uppercase tracking-wider text-text-tertiary">
                      {t(TYPE_KEYS[type as SearchHit["type"]])}
                    </p>
                    {group.map((hit) => {
                      const Icon = ICONS[hit.type];
                      const idx = flatHits.indexOf(hit);
                      return (
                        <button
                          key={`${hit.type}-${hit.id}`}
                          onClick={() => go(hit.link)}
                          onMouseEnter={() => setActive(idx)}
                          className={cn(
                            "group flex w-full items-center gap-3 rounded-[8px] px-2.5 py-2 text-left transition-colors",
                            idx === active ? "bg-surface-2" : "hover:bg-surface-2"
                          )}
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
  const { t } = useLang();
  return (
    <div className={cn("flex flex-col items-center gap-2 py-10 text-center", className)}>
      <Search className="size-8 text-text-tertiary" strokeWidth={1.4} />
      <p className="text-[0.8125rem] text-text-secondary">{t("search.noResults")}</p>
    </div>
  );
}
