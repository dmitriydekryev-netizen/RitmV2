import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { projectMembers, users, projects } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity, notify } from "@/server/services/activity";

const schema = z.object({ userId: z.string().uuid() });

export const POST = createHandler({ module: "projects", level: "manage" }, async (ctx, params) => {
  const body = schema.parse(await ctx.req.json());
  const db = getDb();
  const projectRows = await db.select().from(projects).where(eq(projects.id, params.id)).limit(1);
  const project = projectRows[0];
  if (!project) throw new ApiError(404, "Project not found.");

  const userRows = await db.select().from(users).where(eq(users.id, body.userId)).limit(1);
  const user = userRows[0];
  if (!user) throw new ApiError(404, "User not found.");

  await db.insert(projectMembers).values({ projectId: project.id, userId: user.id }).onConflictDoNothing();

  await notify({
    userId: user.id,
    type: "project_invite",
    title: `Added to project: ${project.name}`,
    body: `You have been added as a project member.`,
    link: `/projects/${project.id}`,
  });
  await recordActivity({
    userId: ctx.user.id,
    action: "project.member_added",
    entityType: "project",
    entityId: project.id,
    entityName: project.name,
    meta: { userId: user.id, login: user.login },
    ip: ctx.ip,
  });

  return jsonOk({ added: user.id });
});

export const DELETE = createHandler({ module: "projects", level: "manage" }, async (ctx, params) => {
  const body = schema.parse(await ctx.req.json());
  const db = getDb();
  await db
    .delete(projectMembers)
    .where(and(eq(projectMembers.projectId, params.id), eq(projectMembers.userId, body.userId)));

  await recordActivity({
    userId: ctx.user.id,
    action: "project.member_removed",
    entityType: "project",
    entityId: params.id,
    meta: { userId: body.userId },
    ip: ctx.ip,
  });
  return jsonOk({ removed: body.userId });
});
