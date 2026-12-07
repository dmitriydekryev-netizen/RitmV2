import { z } from "zod";
import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { boards, cards, projects, siteMonitors, users, wikiPages } from "@/server/db/schema";
import { createHandler, jsonOk } from "@/server/api-route";
import { can } from "@/server/auth/guard";

const querySchema = z.object({
  q: z.string().trim().min(1).max(120),
});

export const GET = createHandler({}, async (ctx) => {
  const { q } = querySchema.parse(Object.fromEntries(ctx.req.nextUrl.searchParams));
  const db = getDb();
  const pattern = `%${q}%`;
  const hits: Array<{ type: string; id: string; title: string; subtitle: string; link: string }> = [];
  const limit = 5;

  const canProjects = await can(ctx.user, "projects", "view");
  const canBoards = await can(ctx.user, "boards", "view");
  const canWiki = await can(ctx.user, "wiki", "view");
  const canMonitoring = await can(ctx.user, "monitoring", "view");
  const canTeam = await can(ctx.user, "team", "view");

  if (canProjects) {
    const rows = await db
      .select({ id: projects.id, name: projects.name, status: projects.status })
      .from(projects)
      .where(and(isNull(projects.archivedAt), ilike(projects.name, pattern)))
      .orderBy(desc(projects.updatedAt))
      .limit(limit);
    for (const r of rows) {
      hits.push({ type: "project", id: r.id, title: r.name, subtitle: `Project · ${r.status}`, link: `/projects/${r.id}` });
    }
  }

  if (canBoards) {
    const boardRows = await db
      .select({ id: boards.id, name: boards.name })
      .from(boards)
      .where(and(isNull(boards.archivedAt), ilike(boards.name, pattern)))
      .orderBy(desc(boards.updatedAt))
      .limit(limit);
    for (const r of boardRows) {
      hits.push({ type: "board", id: r.id, title: r.name, subtitle: "Board", link: `/boards/${r.id}` });
    }
    const cardRows = await db
      .select({ id: cards.id, title: cards.title, boardId: cards.boardId, boardName: boards.name })
      .from(cards)
      .innerJoin(boards, eq(cards.boardId, boards.id))
      .where(and(isNull(cards.archivedAt), ilike(cards.title, pattern)))
      .orderBy(desc(cards.updatedAt))
      .limit(limit);
    for (const r of cardRows) {
      hits.push({ type: "card", id: r.id, title: r.title, subtitle: `Task · ${r.boardName}`, link: `/boards/${r.boardId}?card=${r.id}` });
    }
  }

  if (canWiki) {
    const rows = await db
      .select({ id: wikiPages.id, title: wikiPages.title, slug: wikiPages.slug })
      .from(wikiPages)
      .where(or(ilike(wikiPages.title, pattern), ilike(wikiPages.content, pattern)))
      .orderBy(desc(wikiPages.updatedAt))
      .limit(limit);
    for (const r of rows) {
      hits.push({ type: "wiki", id: r.id, title: r.title, subtitle: "Wiki page", link: `/wiki/${r.id}` });
    }
  }

  if (canMonitoring) {
    const rows = await db
      .select({ id: siteMonitors.id, name: siteMonitors.name, url: siteMonitors.url, status: siteMonitors.status })
      .from(siteMonitors)
      .where(or(ilike(siteMonitors.name, pattern), ilike(siteMonitors.url, pattern)))
      .limit(limit);
    for (const r of rows) {
      hits.push({ type: "monitor", id: r.id, title: r.name, subtitle: `${r.url} · ${r.status}`, link: `/monitoring/${r.id}` });
    }
  }

  if (canTeam) {
    const rows = await db
      .select({ id: users.id, login: users.login, firstName: users.firstName, lastName: users.lastName, role: users.role })
      .from(users)
      .where(
        or(
          ilike(users.login, pattern),
          ilike(users.firstName, pattern),
          ilike(users.lastName, pattern),
          ilike(sql`coalesce(${users.email}, '')`, pattern)
        )
      )
      .limit(limit);
    for (const r of rows) {
      const name = `${r.firstName} ${r.lastName}`.trim() || r.login;
      hits.push({ type: "user", id: r.id, title: name, subtitle: `@${r.login} · ${r.role.replace("_", " ")}`, link: `/team?user=${r.id}` });
    }
  }

  return jsonOk({ hits });
});
