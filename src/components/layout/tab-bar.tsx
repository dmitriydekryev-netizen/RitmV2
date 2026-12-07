"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Bell,
  BookOpen,
  ChevronRight,
  FolderKanban,
  Globe,
  Home,
  LayoutGrid,
  LogOut,
  Megaphone,
  MoreHorizontal,
  Settings,
  Sparkles,
  Users,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { useLang, tr } from "@/lib/i18n";
import type { AccessModule, MeDto } from "@/lib/types";

interface TabItem {
  href: string;
  labelKey: string;
  icon: LucideIcon;
  module?: AccessModule;
}

const TABS: TabItem[] = [
  { href: "/overview", labelKey: "tab.home", icon: Home },
  { href: "/news", labelKey: "tab.news", icon: Megaphone },
  { href: "/wiki", labelKey: "tab.wiki", icon: BookOpen, module: "wiki" },
  { href: "/assistant", labelKey: "tab.arena", icon: Sparkles },
];

const MORE_ITEMS: { href: string; labelKey: string; icon: LucideIcon; module?: AccessModule }[] = [
  { href: "/boards", labelKey: "tab.boards", icon: LayoutGrid, module: "boards" },
  { href: "/projects", labelKey: "nav.projects", icon: FolderKanban, module: "projects" },
  { href: "/monitoring", labelKey: "nav.monitoring", icon: Globe, module: "monitoring" },
  { href: "/team", labelKey: "nav.team", icon: Users, module: "team" },
  { href: "/activity", labelKey: "nav.activity", icon: Activity, module: "activity" },
  { href: "/notifications", labelKey: "nav.notifications", icon: Bell },
  { href: "/settings", labelKey: "nav.settings", icon: Settings, module: "settings" },
  { href: "/profile", labelKey: "header.profile", icon: UserRound },
];

export function TabBar({ me }: { me: MeDto }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useLang();
  const [moreOpen, setMoreOpen] = React.useState(false);
  const can = (m?: AccessModule) => !m || !me.access || me.access[m]?.view !== false;

  const moreActive = MORE_ITEMS.some((i) => can(i.module) && pathname.startsWith(i.href));

  React.useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  return (
    <>
      {/* Liquid-glass floating tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))] pt-1 md:hidden">
        <div className="liquid-glass mx-auto flex max-w-md items-center justify-around rounded-[22px] px-1.5 py-1.5">
          {TABS.filter((tab) => can(tab.module)).map((tab) => {
            const active = pathname === tab.href || (tab.href !== "/overview" && pathname.startsWith(tab.href));
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={cn(
                  "relative flex flex-1 flex-col items-center gap-0.5 rounded-[16px] py-1.5 transition-colors",
                  active ? "text-accent" : "text-text-tertiary"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="tab-glow"
                    className="absolute inset-0 rounded-[16px] bg-accent-soft"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
                <tab.icon className="relative size-[22px]" strokeWidth={active ? 2.2 : 1.8} />
                <span className="relative text-[0.5625rem] font-semibold tracking-wide">
                  {t(tab.labelKey as never)}
                </span>
              </Link>
            );
          })}
          <button
            onClick={() => setMoreOpen(true)}
            className={cn(
              "relative flex flex-1 flex-col items-center gap-0.5 rounded-[16px] py-1.5 transition-colors",
              moreActive ? "text-accent" : "text-text-tertiary"
            )}
          >
            {moreActive && <span className="absolute inset-0 rounded-[16px] bg-accent-soft" />}
            <MoreHorizontal className="relative size-[22px]" strokeWidth={moreActive ? 2.2 : 1.8} />
            <span className="relative text-[0.5625rem] font-semibold tracking-wide">{t("tab.more")}</span>
          </button>
        </div>
      </nav>

      {/* "More" sheet */}
      <AnimatePresence>
        {moreOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-[var(--overlay)] md:hidden"
              onClick={() => setMoreOpen(false)}
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
              className="fixed inset-x-0 bottom-0 z-50 max-h-[82vh] overflow-y-auto rounded-t-[24px] border-t border-border bg-surface pb-[max(1rem,env(safe-area-inset-bottom))] md:hidden"
            >
              <div className="sticky top-0 flex items-center justify-between rounded-t-[24px] border-b border-border bg-surface/95 px-5 py-3.5 backdrop-blur-md">
                <p className="text-[0.9375rem] font-semibold text-text">{t("tab.more")}</p>
                <button
                  onClick={() => setMoreOpen(false)}
                  className="rounded-full bg-surface-2 p-1.5 text-text-secondary"
                  aria-label={t("common.close")}
                >
                  <X className="size-4" />
                </button>
              </div>

              <button
                onClick={() => {
                  setMoreOpen(false);
                  router.push("/profile");
                }}
                className="mx-4 mt-3 flex w-[calc(100%-2rem)] items-center gap-3 rounded-[14px] bg-surface-2 p-3 text-left"
              >
                <span className="gradient-brand flex size-11 items-center justify-center rounded-full text-[0.8125rem] font-bold text-white">
                  {initials(me.user.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.875rem] font-semibold text-text">{me.user.name}</span>
                  <span className="block truncate text-[0.75rem] text-text-secondary">
                    @{me.user.login} · {tr(`role.${me.user.role === "super_admin" ? "superAdmin" : me.user.role}`)}
                  </span>
                </span>
                <ChevronRight className="size-4 text-text-tertiary" />
              </button>

              <div className="mt-3 flex flex-col gap-1 px-4">
                {MORE_ITEMS.filter((i) => can(i.module)).map((item) => (
                  <button
                    key={item.href}
                    onClick={() => {
                      setMoreOpen(false);
                      router.push(item.href);
                    }}
                    className="flex items-center gap-3 rounded-[12px] px-3 py-3 text-left transition-colors active:bg-surface-2"
                  >
                    <span className="flex size-9 items-center justify-center rounded-[10px] bg-accent-soft text-accent">
                      <item.icon className="size-[18px]" strokeWidth={1.9} />
                    </span>
                    <span className="flex-1 text-[0.875rem] font-medium text-text">{t(item.labelKey as never)}</span>
                    <ChevronRight className="size-4 text-text-tertiary" />
                  </button>
                ))}
                <button
                  onClick={() => {
                    setMoreOpen(false);
                    void fetch("/api/auth/logout", { method: "POST", headers: { "x-ritm-client": "1" } }).then(() => {
                      window.location.href = "/login";
                    });
                  }}
                  className="mt-1 flex items-center gap-3 rounded-[12px] px-3 py-3 text-left text-danger transition-colors active:bg-danger-soft"
                >
                  <span className="flex size-9 items-center justify-center rounded-[10px] bg-danger-soft text-danger">
                    <LogOut className="size-[18px]" strokeWidth={1.9} />
                  </span>
                  <span className="flex-1 text-[0.875rem] font-medium">{t("header.logout")}</span>
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
