import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { wikiCategories, wikiFavorites, wikiPages, users, wikiVersions } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity } from "@/server/services/activity";
import type { WikiPageDto } from "@/lib/types";

function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "page"
  );
}

const createSchema = z.object({
  title: z.string().trim().min(1).max(180),
  content: z.string().max(200000).default(""),
  categoryId: z.string().uuid().nullable().optional(),
  parentId: z.string().uuid().nullable().optional(),
});

export const GET = createHandler({ module: "wiki", level: "view" }, async (ctx) => {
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
    .orderBy(desc(wikiPages.updatedAt))
    .limit(200);

  const favRows = await db
    .select({ pageId: wikiFavorites.pageId })
    .from(wikiFavorites)
    .where(eq(wikiFavorites.userId, ctx.user.id));
  const favSet = new Set(favRows.map((f) => f.pageId));

  const pages: WikiPageDto[] = rows.map((r) => ({
    id: r.page.id,
    title: r.page.title,
    slug: r.page.slug,
    categoryId: r.page.categoryId,
    categoryName: r.categoryName,
    parentId: r.page.parentId,
    author: {
      id: r.author.id,
      name: `${r.author.firstName} ${r.author.lastName}`.trim() || r.author.login,
    },
    createdAt: r.page.createdAt.toISOString(),
    updatedAt: r.page.updatedAt.toISOString(),
    isFavorite: favSet.has(r.page.id),
    excerpt: r.page.content.replace(/[#*`>\[\]!]/g, "").slice(0, 140),
  }));

  return jsonOk({ pages });
});

export const POST = createHandler({ module: "wiki", level: "manage" }, async (ctx) => {
  const body = createSchema.parse(await ctx.req.json());
  const db = getDb();

  let slug = slugify(body.title);
  const existing = await db.select({ id: wikiPages.id }).from(wikiPages).where(eq(wikiPages.slug, slug)).limit(1);
  if (existing.length > 0) slug = `${slug}-${Date.now().toString(36)}`;

  const [page] = await db
    .insert(wikiPages)
    .values({
      title: body.title,
      slug,
      content: body.content,
      categoryId: body.categoryId ?? null,
      parentId: body.parentId ?? null,
      authorId: ctx.user.id,
    })
    .returning();

  await db.insert(wikiVersions).values({
    pageId: page.id,
    title: page.title,
    content: page.content,
    editedById: ctx.user.id,
  });

  await recordActivity({
    userId: ctx.user.id,
    action: "wiki.created",
    entityType: "wiki",
    entityId: page.id,
    entityName: page.title,
    ip: ctx.ip,
  });

  return jsonOk({ page }, { status: 201 });
});
