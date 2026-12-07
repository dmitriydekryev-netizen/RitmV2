import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { users } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity } from "@/server/services/activity";

const schema = z.object({
  firstName: z.string().trim().min(1).max(64).optional(),
  lastName: z.string().trim().max(64).optional(),
  email: z.union([z.string().email().max(254), z.literal("")]).optional(),
  telegramChatId: z.union([z.string().trim().max(64), z.literal("")]).optional(),
});

export const PATCH = createHandler({}, async (ctx) => {
  const body = schema.parse(await ctx.req.json());
  const db = getDb();

  if (body.email !== undefined && body.email !== "") {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, body.email))
      .limit(1);
    if (existing.length > 0 && existing[0].id !== ctx.user.id) {
      throw new ApiError(409, "This email is already in use.");
    }
  }

  const update: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
  if (body.firstName !== undefined) update.firstName = body.firstName;
  if (body.lastName !== undefined) update.lastName = body.lastName;
  if (body.email !== undefined) update.email = body.email === "" ? null : body.email;
  if (body.telegramChatId !== undefined) update.telegramChatId = body.telegramChatId === "" ? null : body.telegramChatId;

  const [row] = await db.update(users).set(update).where(eq(users.id, ctx.user.id)).returning();
  const { passwordHash: _ph, ...safe } = row;

  await recordActivity({
    userId: ctx.user.id,
    action: "profile.update",
    entityType: "user",
    entityId: ctx.user.id,
    entityName: ctx.user.login,
    meta: body,
    ip: ctx.ip,
  });

  return jsonOk({ user: safe });
});

/** Avatar upload (multipart form, field "avatar"). */
export const POST = createHandler({}, async (ctx) => {
  const form = await ctx.req.formData();
  const file = form.get("avatar");
  if (!(file instanceof File)) throw new ApiError(400, "No file uploaded.");
  if (file.size > 2 * 1024 * 1024) throw new ApiError(413, "Avatar must be smaller than 2 MB.");
  const allowed = ["image/png", "image/jpeg", "image/webp", "image/gif"];
  if (!allowed.includes(file.type)) throw new ApiError(415, "Only PNG, JPEG, WebP or GIF images are allowed.");

  const { writeFile, mkdir } = await import("node:fs/promises");
  const pathMod = await import("node:path");
  const dir = pathMod.join(process.cwd(), "data", "uploads", "avatars");
  await mkdir(dir, { recursive: true });
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : file.type === "image/gif" ? "gif" : "jpg";
  const storedName = `${ctx.user.id}-${Date.now()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(pathMod.join(dir, storedName), buffer);

  const db = getDb();
  const avatarPath = `/api/files/avatars/${storedName}`;
  const [row] = await db
    .update(users)
    .set({ avatarPath, updatedAt: new Date() })
    .where(eq(users.id, ctx.user.id))
    .returning();
  const { passwordHash: _ph, ...safe } = row;

  await recordActivity({
    userId: ctx.user.id,
    action: "profile.avatar_updated",
    entityType: "user",
    entityId: ctx.user.id,
    entityName: ctx.user.login,
    ip: ctx.ip,
  });

  return jsonOk({ user: safe, avatarPath });
});
