import { z } from "zod";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { boards, cardAssignees, cards, projectMembers, projects, users } from "@/server/db/schema";
import { createHandler, jsonOk } from "@/server/api-route";
import { recordActivity } from "@/server/services/activity";
import type { ProjectDto, UserDto } from "@/lib/types";

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(4000).default(""),
  status: z.enum(["planning", "active", "on_hold", "completed"]).default("planning"),
  priority: z.enum(["low", "medium", "high", "critical"]).default("medium"),
  startDate: z.string().datetime().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
  memberIds: z.array(z.string().uuid()).default([]),
});

export const GET = createHandler({ module: "projects", level: "view" }, async (ctx) => {
  const db = getDb();
  const rows = await db
    .select({
      project: projects,
      owner: {
        id: users.id,
        login: users.login,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
        avatarPath: users.avatarPath,
      },
    })
    .from(projects)
    .leftJoin(users, eq(projects.ownerId, users.id))
    .where(isNull(projects.archivedAt))
    .orderBy(desc(projects.updatedAt));

  const result: ProjectDto[] = [];
  for (const row of rows) {
    const p = row.project;
    const [taskAgg] = await db.execute<{ total: string; done: string }>(sql`
      select count(*)::int as total,
             count(*) filter (where c.completed_at is not null)::int as done
      from boards b join cards c on c.board_id = b.id
      where b.project_id = ${p.id} and c.archived_at is null
    `);
    const [memberAgg] = await db.execute<{ count: string }>(sql`
      select count(*)::int as count from project_members where project_id = ${p.id}
    `);
    const total = Number(taskAgg?.total ?? 0);
    const done = Number(taskAgg?.done ?? 0);
    result.push({
      id: p.id,
      name: p.name,
      description: p.description,
      status: p.status,
      priority: p.priority,
      ownerId: p.ownerId,
      owner: row.owner
        ? ({
            ...row.owner,
            email: null,
            status: "active",
            telegramChatId: null,
            lastLoginAt: null,
            createdAt: p.createdAt.toISOString(),
            name: `${row.owner.firstName} ${row.owner.lastName}`.trim() || row.owner.login,
          } as unknown as UserDto)
        : null,
      startDate: p.startDate?.toISOString() ?? null,
      dueDate: p.dueDate?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
      archivedAt: p.archivedAt?.toISOString() ?? null,
      progress: total > 0 ? Math.round((done / total) * 100) : 0,
      taskCount: total,
      completedTaskCount: done,
      memberCount: Number(memberAgg?.count ?? 0) + 1,
    });
  }
  return jsonOk({ projects: result });
});

export const POST = createHandler({ module: "projects", level: "manage" }, async (ctx) => {
  const body = createSchema.parse(await ctx.req.json());
  const db = getDb();

  const [project] = await db
    .insert(projects)
    .values({
      name: body.name,
      description: body.description,
      status: body.status,
      priority: body.priority,
      startDate: body.startDate ? new Date(body.startDate) : null,
      dueDate: body.dueDate ? new Date(body.dueDate) : null,
      ownerId: ctx.user.id,
    })
    .returning();

  await db.insert(projectMembers).values({ projectId: project.id, userId: ctx.user.id, isOwner: true });
  for (const userId of body.memberIds) {
    if (userId === ctx.user.id) continue;
    await db
      .insert(projectMembers)
      .values({ projectId: project.id, userId })
      .onConflictDoNothing();
  }

  await recordActivity({
    userId: ctx.user.id,
    action: "project.created",
    entityType: "project",
    entityId: project.id,
    entityName: project.name,
    ip: ctx.ip,
  });

  return jsonOk({ project }, { status: 201 });
});
