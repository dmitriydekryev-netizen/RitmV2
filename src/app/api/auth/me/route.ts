import { getAuthContext } from "@/server/auth/session";
import { getModuleAccess, getUserSettings } from "@/server/auth/guard";
import { handleApiError, jsonError, jsonOk } from "@/server/api-helpers";

export async function GET() {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Not authenticated.", 401);
    const access = await getModuleAccess(ctx.user);
    const settings = await getUserSettings(ctx.user.id);
    const { passwordHash: _ph, ...user } = ctx.user;
    return jsonOk({
      user: {
        ...user,
        name: `${ctx.user.firstName} ${ctx.user.lastName}`.trim() || ctx.user.login,
      },
      access,
      settings: settings
        ? {
            theme: settings.theme,
            notifyTaskAssigned: settings.notifyTaskAssigned,
            notifyTaskComments: settings.notifyTaskComments,
            notifyDeadlines: settings.notifyDeadlines,
            notifySiteDown: settings.notifySiteDown,
            notifySiteUp: settings.notifySiteUp,
            telegramNotifications: settings.telegramNotifications,
          }
        : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
