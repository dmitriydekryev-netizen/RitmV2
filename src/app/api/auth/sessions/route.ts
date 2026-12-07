import { createHandler, jsonOk } from "@/server/api-route";
import { listUserSessions, revokeAllSessions } from "@/server/auth/session";
import { recordActivity } from "@/server/services/activity";

export const GET = createHandler({}, async (ctx) => {
  const rows = await listUserSessions(ctx.user.id);
  return jsonOk({ sessions: rows.map((s) => ({ ...s, current: s.id === ctx.sessionId })) });
});

export const DELETE = createHandler({}, async (ctx) => {
  await revokeAllSessions(ctx.user.id, ctx.sessionId);
  await recordActivity({
    userId: ctx.user.id,
    action: "auth.sessions_revoked",
    entityType: "user",
    entityId: ctx.user.id,
    entityName: ctx.user.login,
    ip: ctx.ip,
  });
  return jsonOk({ revoked: true });
});
