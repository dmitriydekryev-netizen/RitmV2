import { redirect } from "next/navigation";
import { getAuthContext } from "@/server/auth/session";
import { getModuleAccess, getUserSettings } from "@/server/auth/guard";
import { kickBackgroundChecks } from "@/server/monitoring/kick";
import { AppShell } from "@/components/layout/app-shell";
import type { MeDto } from "@/lib/types";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  kickBackgroundChecks();
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");

  const access = await getModuleAccess(ctx.user);
  const settings = await getUserSettings(ctx.user.id);
  const { passwordHash: _ph, ...user } = ctx.user;

  const me: MeDto = {
    user: {
      ...user,
      lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
      name: `${ctx.user.firstName} ${ctx.user.lastName}`.trim() || ctx.user.login,
    },
    access,
    settings: settings
      ? {
          theme: settings.theme,
          language: settings.language,
          notifyTaskAssigned: settings.notifyTaskAssigned,
          notifyTaskComments: settings.notifyTaskComments,
          notifyDeadlines: settings.notifyDeadlines,
          notifySiteDown: settings.notifySiteDown,
          notifySiteUp: settings.notifySiteUp,
          telegramNotifications: settings.telegramNotifications,
        }
      : null,
  };

  return <AppShell me={me}>{children}</AppShell>;
}
