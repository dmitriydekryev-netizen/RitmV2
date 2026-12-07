import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { revokeUserSession } from "@/server/auth/session";
import { recordActivity } from "@/server/services/activity";

export const DELETE = createHandler({}, async (ctx, params) => {
  if (params.id === ctx.sessionId) {
    throw new ApiError(400, "Use sign-out to end the current session.");
  }
  await revokeUserSession(ctx.user.id, params.id);
  await recordActivity({
    userId: ctx.user.id,
    action: "auth.session_revoked",
    entityType: "user",
    entityId: ctx.user.id,
    entityName: ctx.user.login,
    meta: { sessionId: params.id },
    ip: ctx.ip,
  });
  return jsonOk({ revoked: params.id });
});
