import { and, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  activityEvents,
  boardColumns,
  boards,
  cardAssignees,
  cards,
  notifications,
  projects,
  siteMonitors,
  users,
} from "@/server/db/schema";
import { createHandler, jsonOk } from "@/server/api-route";
import { listActivity, listNotifications } from "@/server/services/activity";
import type { DashboardDto } from "@/lib/types";

export const GET = createHandler({}, async (ctx) => {
  const db = getDb();
  const now = new Date();
  const day = 24 * 3600_000;

  // ---- Core counts (raw SQL aggregates) ----
  const [countRow] = await db.execute<{
    active_projects: string;
    total_projects: string;
    open_tasks: string;
    completed_tasks: string;
    overdue_tasks: string;
    team_members: string;
    monitors_up: string;
    monitors_down: string;
    monitors_total: string;
  }>(sql`
    select
      (select count(*) from projects where archived_at is null and status in ('active','planning','on_hold')) as active_projects,
      (select count(*) from projects where archived_at is null) as total_projects,
      (select count(*) from cards where archived_at is null and completed_at is null) as open_tasks,
      (select count(*) from cards where completed_at is not null) as completed_tasks,
      (select count(*) from cards where archived_at is null and completed_at is null and due_date < now()) as overdue_tasks,
      (select count(*) from users where status = 'active') as team_members,
      (select count(*) from site_monitors where status = 'up') as monitors_up,
      (select count(*) from site_monitors where status = 'down') as monitors_down,
      (select count(*) from site_monitors) as monitors_total
  `);
  const c = countRow ?? ({} as Record<string, string>);
  const num = (v: unknown) => Number(v ?? 0);

  // ---- Task dynamics: last 14 days ----
  const since14 = new Date(now.getTime() - 13 * day);
  const createdRows = await db.execute<{ day: string; count: string }>(sql`
    select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day, count(*)::int as count
    from cards where created_at >= ${since14}
    group by 1 order by 1
  `);
  const completedRows = await db.execute<{ day: string; count: string }>(sql`
    select to_char(date_trunc('day', completed_at), 'YYYY-MM-DD') as day, count(*)::int as count
    from cards where completed_at >= ${since14}
    group by 1 order by 1
  `);
  const createdMap = new Map(createdRows.map((r) => [r.day, num(r.count)]));
  const completedMap = new Map(completedRows.map((r) => [r.day, num(r.count)]));
  const taskDynamics: DashboardDto["taskDynamics"] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getTime() - i * day);
    const key = d.toISOString().slice(0, 10);
    taskDynamics.push({
      date: d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
      created: createdMap.get(key) ?? 0,
      completed: completedMap.get(key) ?? 0,
    });
  }

  // ---- Activity by day (last 14 days) ----
  const activityRows = await db.execute<{ day: string; count: string }>(sql`
    select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day, count(*)::int as count
    from activity_events where created_at >= ${since14}
    group by 1 order by 1
  `);
  const activityMap = new Map(activityRows.map((r) => [r.day, num(r.count)]));
  const activityByDay = taskDynamics.map((d, i) => {
    const key = new Date(now.getTime() - (13 - i) * day).toISOString().slice(0, 10);
    return { date: d.date, count: activityMap.get(key) ?? 0 };
  });

  // ---- Monitor overview ----
  const monitors = await db
    .select({
      id: siteMonitors.id,
      name: siteMonitors.name,
      status: siteMonitors.status,
      lastResponseMs: siteMonitors.lastResponseMs,
      totalChecks: siteMonitors.totalChecks,
      totalFailures: siteMonitors.totalFailures,
    })
    .from(siteMonitors)
    .orderBy(desc(siteMonitors.updatedAt))
    .limit(6);
  const monitorOverview = monitors.map((m) => ({
    id: m.id,
    name: m.name,
    status: m.status,
    responseMs: m.lastResponseMs,
    uptimePercent: m.totalChecks > 0 ? ((m.totalChecks - m.totalFailures) / m.totalChecks) * 100 : null,
  }));

  // ---- My open tasks (assigned, soonest deadline first) ----
  const myTaskRows = await db
    .select({
      id: cards.id,
      boardId: cards.boardId,
      columnId: cards.columnId,
      title: cards.title,
      priority: cards.priority,
      dueDate: cards.dueDate,
      completedAt: cards.completedAt,
      createdAt: cards.createdAt,
    })
    .from(cardAssignees)
    .innerJoin(cards, eq(cardAssignees.cardId, cards.id))
    .where(and(eq(cardAssignees.userId, ctx.user.id), isNull(cards.archivedAt), isNull(cards.completedAt)))
    .orderBy(cards.dueDate)
    .limit(6);

  const recentActivity = await listActivity({ limit: 8 });
  const recent = await listNotifications(ctx.user.id, { limit: 6 });

  const activityDto: DashboardDto["recentActivity"] = recentActivity.map((a) => ({
    id: a.id,
    action: a.action,
    entityType: a.entityType,
    entityId: a.entityId,
    entityName: a.entityName,
    meta: (a.meta as Record<string, unknown> | null) ?? null,
    ip: a.ip,
    createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : String(a.createdAt),
    user: a.user
      ? {
          id: a.user.id,
          name: `${a.user.firstName} ${a.user.lastName}`.trim() || a.user.login,
          login: a.user.login,
          role: a.user.role,
        }
      : null,
  }));

  const notificationDto: DashboardDto["recentNotifications"] = recent.rows.map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body,
    link: n.link,
    readAt: n.readAt?.toISOString() ?? null,
    createdAt: n.createdAt.toISOString(),
  }));

  const firstName = ctx.user.firstName || ctx.user.login;
  const greeting = {
    name: firstName,
    date: now.toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
  };

  return jsonOk<DashboardDto>({
    greeting,
    stats: {
      activeProjects: num(c.active_projects),
      totalProjects: num(c.total_projects),
      openTasks: num(c.open_tasks),
      completedTasks: num(c.completed_tasks),
      overdueTasks: num(c.overdue_tasks),
      teamMembers: num(c.team_members),
      monitorsUp: num(c.monitors_up),
      monitorsDown: num(c.monitors_down),
      monitorsTotal: num(c.monitors_total),
      unreadNotifications: recent.unread,
    },
    taskDynamics,
    activityByDay,
    recentActivity: activityDto,
    recentNotifications: notificationDto,
    monitorOverview,
    myTasks: myTaskRows.map((t) => ({
      id: t.id,
      boardId: t.boardId,
      columnId: t.columnId,
      title: t.title,
      priority: t.priority,
      dueDate: t.dueDate?.toISOString() ?? null,
      startDate: null,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.createdAt.toISOString(),
      completedAt: null,
      description: "",
      position: 0,
      assignees: [],
      labels: [],
    })),
  });
});
