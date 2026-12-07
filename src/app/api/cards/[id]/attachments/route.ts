import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { attachments, cards } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity } from "@/server/services/activity";

const MAX_SIZE = 10 * 1024 * 1024; // 10 MB

/** Upload an attachment for a card (multipart form, field "file"). */
export const POST = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const db = getDb();
  const cardRows = await db.select().from(cards).where(eq(cards.id, params.id)).limit(1);
  if (cardRows.length === 0) throw new ApiError(404, "Card not found.");

  const form = await ctx.req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "No file uploaded.");
  if (file.size > MAX_SIZE) throw new ApiError(413, "File must be smaller than 10 MB.");

  const { writeFile, mkdir } = await import("node:fs/promises");
  const pathMod = await import("node:path");
  const dir = pathMod.join(process.cwd(), "data", "uploads", "attachments");
  await mkdir(dir, { recursive: true });

  // Randomize stored name; keep the original name for display only.
  const storedName = `${randomBytes(12).toString("hex")}${pathMod.extname(file.name).slice(0, 10)}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(pathMod.join(dir, storedName), buffer);

  const [attachment] = await db
    .insert(attachments)
    .values({
      cardId: params.id,
      fileName: file.name.slice(0, 200) || "file",
      storedName,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      uploadedById: ctx.user.id,
    })
    .returning();

  await recordActivity({
    userId: ctx.user.id,
    action: "card.attachment_added",
    entityType: "card",
    entityId: params.id,
    entityName: cardRows[0].title,
    meta: { fileName: attachment.fileName, size: attachment.size },
    ip: ctx.ip,
  });

  return jsonOk({
    attachment: {
      id: attachment.id,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      size: attachment.size,
      createdAt: attachment.createdAt.toISOString(),
      url: `/api/files/attachments/${storedName}`,
    },
  }, { status: 201 });
});

export const DELETE = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  // params.id is the card id; body carries attachmentId for this simplified route.
  const body = (await ctx.req.json()) as { attachmentId?: string };
  if (!body.attachmentId) throw new ApiError(400, "attachmentId is required.");
  const db = getDb();
  const [deleted] = await db
    .delete(attachments)
    .where(eq(attachments.id, body.attachmentId))
    .returning();
  if (!deleted) throw new ApiError(404, "Attachment not found.");
  return jsonOk({ deleted: deleted.id });
});
