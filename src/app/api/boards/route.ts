import { z } from "zod";
import { desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { boardColumns, boards, projects } from "@/server/db/schema";
import { createHandler, jsonOk } from "@/server/api-route";
import { recordActivity } from "@/server/services/activity";
import type { BoardDto } from "@/lib/types";

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).default(""),
  projectId: z.string().uuid().nullable().optional(),
  template: z.enum(["default", "empty"]).default("default"),
});

export const GET = createHandler({ module: "boards", level: "view" }, async () => {
  const db = getDb();
  const rows = await db
    .select({
      board: boards,
      projectName: projects.name,
    })
    .from(boards)
    .leftJoin(projects, eq(boards.projectId, projects.id))
    .where(isNull(boards.archivedAt))
    .orderBy(desc(boards.updatedAt));

  const result: BoardDto[] = [];
  for (const row of rows) {
    const b = row.board;
    const [agg] = await db.execute<{ columns: string; cards: string }>(sql`
      select (select count(*) from board_columns where board_id = ${b.id})::int as columns,
             (select count(*) from cards where board_id = ${b.id} and archived_at is null)::int as cards
    `);
    result.push({
      id: b.id,
      name: b.name,
      description: b.description,
      projectId: b.projectId,
      projectName: row.projectName,
      createdById: b.createdById,
      archivedAt: b.archivedAt?.toISOString() ?? null,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
      columnCount: Number(agg?.columns ?? 0),
      cardCount: Number(agg?.cards ?? 0),
    });
  }
  return jsonOk({ boards: result });
});

export const POST = createHandler({ module: "boards", level: "manage" }, async (ctx) => {
  const body = createSchema.parse(await ctx.req.json());
  const db = getDb();

  const [board] = await db
    .insert(boards)
    .values({
      name: body.name,
      description: body.description,
      projectId: body.projectId ?? null,
      createdById: ctx.user.id,
    })
    .returning();

  if (body.template === "default") {
    const defaults = [
      { name: "Backlog", color: "neutral" },
      { name: "In Progress", color: "info" },
      { name: "Review", color: "warning" },
      { name: "Done", color: "success" },
    ];
    for (let i = 0; i < defaults.length; i++) {
      await db.insert(boardColumns).values({
        boardId: board.id,
        name: defaults[i].name,
        color: defaults[i].color,
        position: i,
      });
    }
  }

  await recordActivity({
    userId: ctx.user.id,
    action: "board.created",
    entityType: "board",
    entityId: board.id,
    entityName: board.name,
    ip: ctx.ip,
  });

  return jsonOk({ board }, { status: 201 });
});
