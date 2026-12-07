"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Bell,
  BookOpen,
  FolderKanban,
  Globe,
  LayoutDashboard,
  LayoutGrid,
  Megaphone,
  Settings,
  Sparkles,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLang, tr } from "@/lib/i18n";
import type { AccessModule, MeDto } from "@/lib/types";

interface NavItem {
  href: string;
  labelKey: string;
  icon: LucideIcon;
  module?: AccessModule;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/overview", labelKey: "nav.overview", icon: LayoutDashboard },
  { href: "/projects", labelKey: "nav.projects", icon: FolderKanban, module: "projects" },
  { href: "/boards", labelKey: "nav.boards", icon: LayoutGrid, module: "boards" },
  { href: "/news", labelKey: "tab.news", icon: Megaphone },
  { href: "/assistant", labelKey: "tab.arena", icon: Sparkles },
  { href: "/monitoring", labelKey: "nav.monitoring", icon: Globe, module: "monitoring" },
  { href: "/wiki", labelKey: "nav.wiki", icon: BookOpen, module: "wiki" },
  { href: "/team", labelKey: "nav.team", icon: Users, module: "team" },
  { href: "/activity", labelKey: "nav.activity", icon: Activity, module: "activity" },
  { href: "/notifications", labelKey: "nav.notifications", icon: Bell },
  { href: "/settings", labelKey: "nav.settings", icon: Settings, module: "settings" },
];

const ROLE_KEYS: Record<string, string> = {
  super_admin: "role.superAdmin",
  admin: "role.admin",
  manager: "role.manager",
  employee: "role.employee",
};

function BrandMark({ compact = false }: { compact?: boolean }) {
  const { t } = useLang();
  return (
    <Link href="/overview" className="flex items-center gap-2.5 px-1 select-none">
      <div className="gradient-brand flex size-8 shrink-0 items-center justify-center rounded-[9px] text-white shadow-[0_4px_12px_-2px_rgba(217,44,56,0.5)]">
        <Activity className="size-4.5" strokeWidth={2.3} />
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="text-[0.9375rem] font-semibold tracking-[-0.02em] text-text">Home Ritm</span>
          <span className="mt-0.5 text-[0.625rem] font-medium uppercase tracking-[0.12em] text-text-tertiary">
            {t("brand.workspace")}
          </span>
        </div>
      )}
    </Link>
  );
}

function NavLinks({
  pathname,
  access,
  compact,
  onNavigate,
}: {
  pathname: string;
  access: MeDto["access"] | undefined;
  compact: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useLang();
  return (
    <nav className="flex flex-col gap-0.5 px-3">
      {NAV_ITEMS.filter((item) => {
        if (!item.module || !access) return true;
        return access[item.module]?.view !== false;
      }).map((item) => {
        const active =
          pathname === item.href || (item.href !== "/overview" && pathname.startsWith(item.href));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            title={compact ? t(item.labelKey) : undefined}
            className={cn(
              "group relative flex items-center gap-2.5 rounded-[8px] px-2.5 py-[7px] text-[0.8125rem] font-medium transition-colors duration-150",
              active
                ? "bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)]"
                : "text-[var(--sidebar-text)] hover:bg-surface-2 hover:text-text"
            )}
          >
            {active && (
              <motion.span
                layoutId={compact ? undefined : "sidebar-active"}
                className="absolute left-0 top-1/2 h-4.5 w-[3px] -translate-y-1/2 rounded-r-full bg-accent"
              />
            )}
            <item.icon
              className={cn("size-4 shrink-0 transition-colors", active ? "text-accent" : "text-text-tertiary group-hover:text-text-secondary")}
              strokeWidth={1.9}
            />
            {!compact && <span className="truncate">{t(item.labelKey)}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

export function Sidebar({ me }: { me: MeDto }) {
  const pathname = usePathname();
  const { t } = useLang();
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col border-r border-[var(--sidebar-border)] bg-[var(--sidebar-bg)] lg:flex">
      <div className="flex h-16 items-center px-4">
        <BrandMark />
      </div>
      <div className="flex-1 overflow-y-auto py-2">
        <NavLinks pathname={pathname} access={me.access} compact={false} />
      </div>
      <div className="border-t border-[var(--sidebar-border)] p-4">
        <div className="rounded-[10px] bg-surface-2 p-3">
          <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">{t("sidebar.signedInAs")}</p>
          <p className="mt-1 truncate text-[0.8125rem] font-semibold text-text">{me.user.name}</p>
          <p className="truncate text-[0.6875rem] text-text-secondary">{t(ROLE_KEYS[me.user.role] ?? me.user.role)}</p>
        </div>
      </div>
    </aside>
  );
}

/** Icon rail for tablets. */
export function SidebarRail({ me }: { me: MeDto }) {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[72px] flex-col items-center border-r border-[var(--sidebar-border)] bg-[var(--sidebar-bg)] md:flex lg:hidden">
      <div className="flex h-16 items-center justify-center">
        <BrandMark compact />
      </div>
      <div className="flex-1 overflow-y-auto py-2 w-full">
        <NavLinks pathname={pathname} access={me.access} compact onNavigate={undefined} />
      </div>
    </aside>
  );
}

/** Mobile slide-over menu. */
export function MobileMenu({
  open,
  onClose,
  me,
}: {
  open: boolean;
  onClose: () => void;
  me: MeDto;
}) {
  const pathname = usePathname();
  const { t } = useLang();
  React.useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-[var(--overlay)] md:hidden"
            onClick={onClose}
          />
          <motion.aside
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "tween", duration: 0.22, ease: "easeOut" }}
            className="fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col border-r border-border bg-[var(--sidebar-bg)] md:hidden"
          >
            <div className="flex h-16 items-center justify-between px-4">
              <BrandMark />
              <button
                onClick={onClose}
                className="rounded-lg p-1.5 text-text-tertiary hover:bg-surface-2 hover:text-text"
                aria-label={tr("a.68f18f6b55")}
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-2">
              <NavLinks pathname={pathname} access={me.access} compact={false} onNavigate={onClose} />
            </div>
            <div className="border-t border-border p-4">
              <p className="text-[0.8125rem] font-semibold text-text">{me.user.name}</p>
              <p className="text-[0.6875rem] text-text-secondary">{t(ROLE_KEYS[me.user.role] ?? me.user.role)}</p>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
