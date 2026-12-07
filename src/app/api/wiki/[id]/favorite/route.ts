import { and, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { wikiFavorites, wikiPages } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

export const POST = createHandler({ module: "wiki", level: "view" }, async (ctx, params) => {
  const db = getDb();
  const pageRows = await db.select({ id: wikiPages.id }).from(wikiPages).where(eq(wikiPages.id, params.id)).limit(1);
  if (pageRows.length === 0) throw new ApiError(404, "Page not found.");

  const existing = await db
    .select({ pageId: wikiFavorites.pageId })
    .from(wikiFavorites)
    .where(and(eq(wikiFavorites.userId, ctx.user.id), eq(wikiFavorites.pageId, params.id)))
    .limit(1);

  if (existing.length > 0) {
    await db
      .delete(wikiFavorites)
      .where(and(eq(wikiFavorites.userId, ctx.user.id), eq(wikiFavorites.pageId, params.id)));
    return jsonOk({ favorite: false });
  }
  await db.insert(wikiFavorites).values({ userId: ctx.user.id, pageId: params.id });
  return jsonOk({ favorite: true });
});
