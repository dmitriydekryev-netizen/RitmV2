import { z } from "zod";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { boards, cards, projectMembers, projects, users } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity } from "@/server/services/activity";
import type { ProjectDto } from "@/lib/types";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(4000).optional(),
  status: z.enum(["planning", "active", "on_hold", "completed", "archived"]).optional(),
  priority: z.enum(["low", "medium", "high", "critical"]).optional(),
  startDate: z.string().datetime().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
  ownerId: z.string().uuid().optional(),
});

export const GET = createHandler({ module: "projects", level: "view" }, async (ctx, params) => {
  const db = getDb();
  const rows = await db.select().from(projects).where(eq(projects.id, params.id)).limit(1);
  const p = rows[0];
  if (!p) throw new ApiError(404, "Project not found.");

  const ownerRows = await db
    .select({ id: users.id, login: users.login, firstName: users.firstName, lastName: users.lastName, avatarPath: users.avatarPath, role: users.role })
    .from(users)
    .where(eq(users.id, p.ownerId))
    .limit(1);

  const members = await db
    .select({
      id: users.id,
      login: users.login,
      firstName: users.firstName,
      lastName: users.lastName,
      avatarPath: users.avatarPath,
      role: users.role,
      isOwner: projectMembers.isOwner,
    })
    .from(projectMembers)
    .innerJoin(users, eq(projectMembers.userId, users.id))
    .where(eq(projectMembers.projectId, p.id));

  const projectBoards = await db
    .select({ id: boards.id, name: boards.name, archivedAt: boards.archivedAt })
    .from(boards)
    .where(eq(boards.projectId, p.id))
    .orderBy(boards.createdAt);

  const [taskAgg] = await db.execute<{ total: string; done: string }>(sql`
    select count(*)::int as total,
           count(*) filter (where c.completed_at is not null)::int as done
    from boards b join cards c on c.board_id = b.id
    where b.project_id = ${p.id} and c.archived_at is null
  `);
  const total = Number(taskAgg?.total ?? 0);
  const done = Number(taskAgg?.done ?? 0);

  const owner = ownerRows[0] ?? null;
  const dto: ProjectDto & { boards: typeof projectBoards } = {
    id: p.id,
    name: p.name,
    description: p.description,
    status: p.status,
    priority: p.priority,
    ownerId: p.ownerId,
    owner: owner
      ? ({
          ...owner,
          email: null,
          status: "active",
          telegramChatId: null,
          lastLoginAt: null,
          createdAt: p.createdAt.toISOString(),
          name: `${owner.firstName} ${owner.lastName}`.trim() || owner.login,
        } as never)
      : null,
    startDate: p.startDate?.toISOString() ?? null,
    dueDate: p.dueDate?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    archivedAt: p.archivedAt?.toISOString() ?? null,
    progress: total > 0 ? Math.round((done / total) * 100) : 0,
    taskCount: total,
    completedTaskCount: done,
    memberCount: members.length,
    members: members.map((m) => ({
      id: m.id,
      login: m.login,
      email: null,
      firstName: m.firstName,
      lastName: m.lastName,
      role: m.role,
      status: "active",
      avatarPath: m.avatarPath,
      telegramChatId: null,
      lastLoginAt: null,
      createdAt: p.createdAt.toISOString(),
      name: `${m.firstName} ${m.lastName}`.trim() || m.login,
    })) as never,
    boards: projectBoards,
  };

  return jsonOk({ project: dto });
});

export const PATCH = createHandler({ module: "projects", level: "manage" }, async (ctx, params) => {
  const body = patchSchema.parse(await ctx.req.json());
  const db = getDb();
  const rows = await db.select().from(projects).where(eq(projects.id, params.id)).limit(1);
  const project = rows[0];
  if (!project) throw new ApiError(404, "Project not found.");

  const update: Partial<typeof projects.$inferInsert> = { updatedAt: new Date() };
  if (body.name !== undefined) update.name = body.name;
  if (body.description !== undefined) update.description = body.description;
  if (body.status !== undefined) {
    update.status = body.status;
    update.archivedAt = body.status === "archived" ? new Date() : null;
  }
  if (body.priority !== undefined) update.priority = body.priority;
  if (body.startDate !== undefined) update.startDate = body.startDate ? new Date(body.startDate) : null;
  if (body.dueDate !== undefined) update.dueDate = body.dueDate ? new Date(body.dueDate) : null;
  if (body.ownerId !== undefined) {
    update.ownerId = body.ownerId;
    await db
      .insert(projectMembers)
      .values({ projectId: project.id, userId: body.ownerId, isOwner: true })
      .onConflictDoNothing();
  }

  const [updated] = await db.update(projects).set(update).where(eq(projects.id, project.id)).returning();

  await recordActivity({
    userId: ctx.user.id,
    action: "project.updated",
    entityType: "project",
    entityId: project.id,
    entityName: updated.name,
    meta: body as Record<string, unknown>,
    ip: ctx.ip,
  });

  return jsonOk({ project: updated });
});

export const DELETE = createHandler({ module: "projects", level: "manage" }, async (ctx, params) => {
  const db = getDb();
  const rows = await db.select().from(projects).where(eq(projects.id, params.id)).limit(1);
  const project = rows[0];
  if (!project) throw new ApiError(404, "Project not found.");

  await db.delete(projects).where(eq(projects.id, project.id));

  await recordActivity({
    userId: ctx.user.id,
    action: "project.deleted",
    entityType: "project",
    entityId: project.id,
    entityName: project.name,
    ip: ctx.ip,
  });
  return jsonOk({ deleted: project.id });
});
