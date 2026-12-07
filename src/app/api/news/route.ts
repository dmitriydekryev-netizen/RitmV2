import { z } from "zod";
import { and, desc, eq, ilike, inArray, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { newsLikes, newsPosts, users } from "@/server/db/schema";
import { createHandler, jsonOk } from "@/server/api-route";

const createSchema = z.object({
  title: z.string().min(2).max(200),
  content: z.string().max(20000).default(""),
  category: z.string().max(40).default("general"),
  pinned: z.boolean().optional(),
});

export const GET = createHandler({}, async (ctx) => {
  const db = getDb();
  const { searchParams } = new URL(ctx.req.url);
  const q = searchParams.get("q")?.trim();
  const category = searchParams.get("category")?.trim();
  const filters = [];
  if (q) filters.push(ilike(newsPosts.title, `%${q}%`));
  if (category && category !== "all") filters.push(eq(newsPosts.category, category));

  const rows = await db
    .select({
      id: newsPosts.id,
      title: newsPosts.title,
      content: newsPosts.content,
      category: newsPosts.category,
      pinned: newsPosts.pinned,
      views: newsPosts.views,
      authorId: newsPosts.authorId,
      createdAt: newsPosts.createdAt,
      updatedAt: newsPosts.updatedAt,
      authorFirstName: users.firstName,
      authorLastName: users.lastName,
      authorLogin: users.login,
      likes: sql<number>`(select count(*)::int from ${newsLikes} where ${newsLikes.postId} = ${newsPosts.id})`,
      liked: sql<boolean>`(select count(*) > 0 from ${newsLikes} where ${newsLikes.postId} = ${newsPosts.id} and ${newsLikes.userId} = ${ctx.user.id})`,
    })
    .from(newsPosts)
    .leftJoin(users, eq(users.id, newsPosts.authorId))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(newsPosts.pinned), desc(newsPosts.createdAt))
    .limit(100);

  if (rows.length) {
    await db
      .update(newsPosts)
      .set({ views: sql`${newsPosts.views} + 1` })
      .where(inArray(newsPosts.id, rows.map((r) => r.id)));
  }

  return jsonOk({
    rows: rows.map((r) => ({
      ...r,
      authorName: `${r.authorFirstName ?? ""} ${r.authorLastName ?? ""}`.trim() || r.authorLogin,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    })),
  });
});

export const POST = createHandler({}, async (ctx) => {
  const body = createSchema.parse(await ctx.req.json());
  const db = getDb();
  const canPin = ctx.user.role === "super_admin" || ctx.user.role === "admin";
  const [row] = await db
    .insert(newsPosts)
    .values({
      title: body.title,
      content: body.content,
      category: body.category,
      pinned: canPin && !!body.pinned,
      authorId: ctx.user.id,
    })
    .returning();
  return jsonOk({ post: { ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(), likes: 0, liked: false, authorName: `${ctx.user.firstName} ${ctx.user.lastName}`.trim() || ctx.user.login } });
});
