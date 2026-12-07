import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { wikiCategories, wikiFavorites, wikiPages, wikiVersions, users } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity } from "@/server/services/activity";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  content: z.string().max(200000).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  parentId: z.string().uuid().nullable().optional(),
});

export const GET = createHandler({ module: "wiki", level: "view" }, async (ctx, params) => {
  const db = getDb();
  const rows = await db
    .select({
      page: wikiPages,
      author: { id: users.id, login: users.login, firstName: users.firstName, lastName: users.lastName },
      categoryName: wikiCategories.name,
    })
    .from(wikiPages)
    .innerJoin(users, eq(wikiPages.authorId, users.id))
    .leftJoin(wikiCategories, eq(wikiPages.categoryId, wikiCategories.id))
    .where(eq(wikiPages.id, params.id))
    .limit(1);
  const row = rows[0];
  if (!row) throw new ApiError(404, "Page not found.");

  const fav = await db
    .select({ pageId: wikiFavorites.pageId })
    .from(wikiFavorites)
    .where(eq(wikiFavorites.userId, ctx.user.id));

  const versions = await db
    .select({
      id: wikiVersions.id,
      title: wikiVersions.title,
      createdAt: wikiVersions.createdAt,
      editedBy: { id: users.id, name: users.login },
    })
    .from(wikiVersions)
    .innerJoin(users, eq(wikiVersions.editedById, users.id))
    .where(eq(wikiVersions.pageId, row.page.id))
    .orderBy(desc(wikiVersions.createdAt))
    .limit(20);

  return jsonOk({
    page: {
      id: row.page.id,
      title: row.page.title,
      slug: row.page.slug,
      content: row.page.content,
      categoryId: row.page.categoryId,
      categoryName: row.categoryName,
      parentId: row.page.parentId,
      isRestricted: row.page.isRestricted,
      author: {
        id: row.author.id,
        name: `${row.author.firstName} ${row.author.lastName}`.trim() || row.author.login,
      },
      createdAt: row.page.createdAt.toISOString(),
      updatedAt: row.page.updatedAt.toISOString(),
      isFavorite: fav.some((f) => f.pageId === row.page.id),
      versions: versions.map((v) => ({
        id: v.id,
        title: v.title,
        createdAt: v.createdAt.toISOString(),
        editedBy: { id: v.editedBy.id, name: v.editedBy.name },
      })),
    },
  });
});

export const PATCH = createHandler({ module: "wiki", level: "manage" }, async (ctx, params) => {
  const body = patchSchema.parse(await ctx.req.json());
  const db = getDb();
  const rows = await db.select().from(wikiPages).where(eq(wikiPages.id, params.id)).limit(1);
  const page = rows[0];
  if (!page) throw new ApiError(404, "Page not found.");

  const update: Partial<typeof wikiPages.$inferInsert> = { updatedAt: new Date() };
  if (body.title !== undefined) update.title = body.title;
  if (body.content !== undefined) update.content = body.content;
  if (body.categoryId !== undefined) update.categoryId = body.categoryId;
  if (body.parentId !== undefined) update.parentId = body.parentId;

  const [updated] = await db.update(wikiPages).set(update).where(eq(wikiPages.id, page.id)).returning();

  // Keep edit history (version snapshot).
  await db.insert(wikiVersions).values({
    pageId: page.id,
    title: updated.title,
    content: updated.content,
    editedById: ctx.user.id,
  });

  await recordActivity({
    userId: ctx.user.id,
    action: "wiki.updated",
    entityType: "wiki",
    entityId: page.id,
    entityName: updated.title,
    ip: ctx.ip,
  });

  return jsonOk({ page: updated });
});

export const DELETE = createHandler({ module: "wiki", level: "manage" }, async (ctx, params) => {
  const db = getDb();
  const rows = await db.select().from(wikiPages).where(eq(wikiPages.id, params.id)).limit(1);
  const page = rows[0];
  if (!page) throw new ApiError(404, "Page not found.");

  await db.delete(wikiPages).where(eq(wikiPages.id, page.id));

  await recordActivity({
    userId: ctx.user.id,
    action: "wiki.deleted",
    entityType: "wiki",
    entityId: page.id,
    entityName: page.title,
    ip: ctx.ip,
  });
  return jsonOk({ deleted: page.id });
});
