import { getAuthContext, destroySession, getClientMeta } from "@/server/auth/session";
import { recordActivity } from "@/server/services/activity";
import { handleApiError, assertMutationAllowed, jsonOk } from "@/server/api-helpers";

export async function POST(req: Request) {
  try {
    await assertMutationAllowed(req);
    const ctx = await getAuthContext();
    const meta = await getClientMeta();
    if (ctx) {
      await recordActivity({
        userId: ctx.user.id,
        action: "auth.logout",
        entityType: "user",
        entityId: ctx.user.id,
        entityName: ctx.user.login,
        ip: meta.ip,
      });
    }
    await destroySession();
    return jsonOk({ loggedOut: true });
  } catch (err) {
    return handleApiError(err);
  }
}
