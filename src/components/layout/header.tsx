"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  BookOpen,
  Check,
  CheckCheck,
  ChevronDown,
  FolderKanban,
  Globe,
  Languages,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  Trash2,
  UserPlus,
  UserRound,
  Zap,
} from "lucide-react";
import { cn, formatRelative, initials } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTheme } from "@/components/theme-provider";
import { useLang, tr } from "@/lib/i18n";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import type { MeDto, NotificationDto } from "@/lib/types";
import { GlobalSearch } from "./global-search";

interface HeaderProps {
  me: MeDto;
  onOpenMobileMenu: () => void;
}

const QUICK_ACTIONS = [
  { href: "/projects?new=1", labelKey: "header.newProject", icon: FolderKanban },
  { href: "/boards?new=1", labelKey: "header.newBoard", icon: LayoutGrid },
  { href: "/boards?newCard=1", labelKey: "header.newTask", icon: Zap },
  { href: "/monitoring?new=1", labelKey: "header.addSite", icon: Globe },
  { href: "/wiki?new=1", labelKey: "header.newWikiPage", icon: BookOpen },
  { href: "/team?invite=1", labelKey: "header.inviteTeammate", icon: UserPlus },
];

export function Header({ me, onOpenMobileMenu }: HeaderProps) {
  const router = useRouter();
  const { theme, toggle } = useTheme();
  const { t, lang, setLang } = useLang();
  const toast = useToast();
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [quickOpen, setQuickOpen] = React.useState(false);
  const [notifications, setNotifications] = React.useState<NotificationDto[]>([]);
  const [unread, setUnread] = React.useState(0);

  // Near-real-time notification polling.
  React.useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const data = await api.get<{ rows: NotificationDto[]; unread: number }>("/api/notifications?limit=8");
        if (!alive) return;
        setNotifications(data.rows);
        setUnread(data.unread);
      } catch {
        /* silent */
      }
    }
    void load();
    const id = window.setInterval(load, 20000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  // Global keyboard shortcut: Cmd/Ctrl+K
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function markRead(id: string) {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)));
    setUnread((u) => Math.max(0, u - 1));
    try {
      await api.post(`/api/notifications/${id}/read`);
    } catch {
      /* silent */
    }
  }

  async function markAllRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
    setUnread(0);
    try {
      await api.post("/api/notifications/read-all");
    } catch {
      /* silent */
    }
  }

  async function clearAll() {
    setNotifications([]);
    setUnread(0);
    try {
      await api.delete("/api/notifications");
      toast.success(t("header.cleared"));
    } catch {
      /* silent */
    }
  }

  async function logout() {
    try {
      await api.post("/api/auth/logout");
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border bg-[var(--header-bg)] px-4 backdrop-blur-xl md:px-6">
      {/* Mobile menu button */}
      <button
        onClick={onOpenMobileMenu}
        className="rounded-lg p-2 text-text-secondary hover:bg-surface-2 hover:text-text md:hidden"
        aria-label={t("header.menu")}
      >
        <Menu className="size-5" />
      </button>

      {/* Search */}
      <button
        onClick={() => setSearchOpen(true)}
        className="group flex h-9 w-full max-w-md items-center gap-2.5 rounded-[9px] border border-border bg-surface px-3 text-left text-[0.8125rem] text-text-tertiary transition-colors hover:border-border-strong hover:text-text-secondary"
      >
        <Search className="size-4 shrink-0" />
        <span className="flex-1 truncate">{t("header.searchPlaceholder")}</span>
        <kbd className="hidden rounded-[5px] border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[0.625rem] text-text-tertiary sm:inline-block">
          ⌘K
        </kbd>
      </button>

      <div className="flex-1" />

      {/* Quick actions */}
      <div className="relative">
        <Button variant="primary" size="sm" onClick={() => setQuickOpen((v) => !v)} className="hidden sm:inline-flex">
          <Plus className="size-3.5" />
          {t("header.quickActions")}
          <ChevronDown className="size-3 opacity-70" />
        </Button>
        <Button
          variant="primary"
          size="iconSm"
          onClick={() => setQuickOpen((v) => !v)}
          className="sm:hidden"
          aria-label={t("header.quickActions")}
        >
          <Plus className="size-4" />
        </Button>
        <AnimatePresence>
          {quickOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setQuickOpen(false)} />
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.14 }}
                className="absolute right-0 z-50 mt-2 w-56 rounded-[10px] border border-border bg-surface p-1 shadow-[var(--shadow-lg)]"
              >
                {QUICK_ACTIONS.map((action) => (
                  <Link
                    key={action.href}
                    href={action.href}
                    onClick={() => setQuickOpen(false)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-[0.8125rem] text-text transition-colors hover:bg-surface-2"
                  >
                    <action.icon className="size-4 text-text-tertiary" strokeWidth={1.9} />
                    {t(action.labelKey)}
                  </Link>
                ))}
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>

      {/* Language toggle */}
      <button
        onClick={() => setLang(lang === "ru" ? "en" : "ru")}
        className="flex items-center gap-1 rounded-lg px-2 py-2 text-text-secondary transition-colors hover:bg-surface-2 hover:text-text"
        aria-label={t("header.changeLanguage")}
        title={t("header.changeLanguage")}
      >
        <Languages className="size-4" />
        <span className="text-[0.625rem] font-bold tracking-wider">{lang.toUpperCase()}</span>
      </button>

      {/* Theme toggle */}
      <button
        onClick={toggle}
        className="rounded-lg p-2 text-text-secondary transition-colors hover:bg-surface-2 hover:text-text"
        aria-label={t("header.toggleTheme")}
      >
        <motion.span
          key={theme}
          initial={{ rotate: -90, scale: 0.5, opacity: 0 }}
          animate={{ rotate: 0, scale: 1, opacity: 1 }}
          transition={{ duration: 0.28, ease: "easeOut" }}
          className="block"
        >
          {theme === "dark" ? <Sun className="size-4.5" /> : <Moon className="size-4.5" />}
        </motion.span>
      </button>

      {/* Notifications */}
      <div className="relative">
        <button
          onClick={() => setNotifOpen((v) => !v)}
          className="relative rounded-lg p-2 text-text-secondary transition-colors hover:bg-surface-2 hover:text-text"
          aria-label={t("header.notifications")}
        >
          <Bell className="size-4.5" />
          {unread > 0 && (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[0.5625rem] font-bold text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </button>
        <AnimatePresence>
          {notifOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.14 }}
                className="absolute right-0 z-50 mt-2 w-[350px] max-w-[calc(100vw-2rem)] rounded-[12px] border border-border bg-surface shadow-[var(--shadow-lg)]"
              >
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <p className="text-[0.8125rem] font-semibold text-text">{t("header.notifications")}</p>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={markAllRead}
                      className="rounded-md p-1.5 text-text-tertiary hover:bg-surface-2 hover:text-text"
                      title={t("header.markAllRead")}
                    >
                      <CheckCheck className="size-4" />
                    </button>
                    <button
                      onClick={clearAll}
                      className="rounded-md p-1.5 text-text-tertiary hover:bg-surface-2 hover:text-danger"
                      title={t("header.clearAll")}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
                <div className="max-h-[380px] overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 py-10 text-center">
                      <Bell className="size-8 text-text-tertiary" strokeWidth={1.4} />
                      <p className="text-[0.8125rem] text-text-secondary">{t("header.noNotifications")}</p>
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        onClick={() => {
                          void markRead(n.id);
                          setNotifOpen(false);
                          if (n.link) router.push(n.link);
                        }}
                        className={cn(
                          "flex w-full items-start gap-3 border-b border-border px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-surface-2",
                          !n.readAt && "bg-accent-soft/40"
                        )}
                      >
                        <span
                          className={cn(
                            "mt-1.5 size-2 shrink-0 rounded-full",
                            n.readAt ? "bg-border-strong" : "bg-accent animate-pulse-dot"
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[0.8125rem] font-medium text-text">{n.title}</p>
                          {n.body && <p className="mt-0.5 line-clamp-2 text-[0.75rem] text-text-secondary">{n.body}</p>}
                          <p className="mt-1 text-[0.6875rem] text-text-tertiary">{formatRelative(n.createdAt)}</p>
                        </div>
                        {!n.readAt && (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              void markRead(n.id);
                            }}
                            className="mt-1 rounded-md p-1 text-text-tertiary hover:bg-surface-3 hover:text-text"
                            title={tr("a.58111686a3")}
                          >
                            <Check className="size-3.5" />
                          </span>
                        )}
                      </button>
                    ))
                  )}
                </div>
                <Link
                  href="/notifications"
                  onClick={() => setNotifOpen(false)}
                  className="block border-t border-border px-4 py-2.5 text-center text-[0.75rem] font-medium text-accent hover:underline"
                >
                  {t("common.viewAll")}
                </Link>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>

      {/* Profile menu */}
      <div className="relative">
        <button
          onClick={() => setMenuOpen((v) => !v)}
          className="flex items-center gap-2 rounded-[9px] p-1 pr-2 transition-colors hover:bg-surface-2"
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-[0.6875rem] font-semibold text-accent-soft-text">
            {initials(me.user.name)}
          </span>
          <ChevronDown className="hidden size-3.5 text-text-tertiary sm:block" />
        </button>
        <AnimatePresence>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.14 }}
                className="absolute right-0 z-50 mt-2 w-60 rounded-[11px] border border-border bg-surface shadow-[var(--shadow-lg)]"
              >
                <div className="border-b border-border px-4 py-3">
                  <p className="truncate text-[0.8125rem] font-semibold text-text">{me.user.name}</p>
                  <p className="truncate text-[0.6875rem] text-text-secondary">
                    @{me.user.login} · <span className="capitalize">{me.user.role.replace("_", " ")}</span>
                  </p>
                </div>
                <div className="p-1">
                  <Link
                    href="/profile"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-[0.8125rem] text-text hover:bg-surface-2"
                  >
                    <UserRound className="size-4 text-text-tertiary" /> {t("header.profile")}
                  </Link>
                  <Link
                    href="/settings"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-[0.8125rem] text-text hover:bg-surface-2"
                  >
                    <Settings className="size-4 text-text-tertiary" /> {t("common.settings")}
                  </Link>
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      void logout();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-[0.8125rem] text-danger hover:bg-danger-soft"
                  >
                    <LogOut className="size-4" /> {t("header.logout")}
                  </button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>

      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} me={me} />
    </header>
  );
}
