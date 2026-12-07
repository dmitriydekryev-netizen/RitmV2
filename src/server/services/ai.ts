import crypto from "node:crypto";
import { and, asc, desc, eq, ilike, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  activityEvents,
  aiConfig,
  boards,
  boardColumns,
  cards,
  newsPosts,
  projects,
  projectMembers,
  siteMonitors,
  users,
  wikiPages,
} from "@/server/db/schema";
import { can } from "@/server/auth/guard";
import { recordActivity } from "@/server/services/activity";

type UserRow = typeof users.$inferSelect;

/* ============================= Provider config ============================= */

const DEFAULT_ARENA_BASE = "https://api.arena.ai/v1";
const DEFAULT_ARENA_MODEL = "coding-router-preview";

export interface ResolvedAiConfig {
  provider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  source: "env" | "settings" | "default";
}

function normalizeBase(url: string): string {
  let base = url.trim().replace(/\/+$/, "");
  if (!base) base = DEFAULT_ARENA_BASE;
  if (!base.endsWith("/v1")) base += "/v1";
  return base;
}

const ENC_PREFIX = "v1";

function encKey(): Buffer {
  return crypto
    .createHash("sha256")
    .update(process.env.SESSION_SECRET ?? "home-ritm-dev-secret")
    .digest();
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}.${iv.toString("base64url")}.${tag.toString("base64url")}.${enc.toString("base64url")}`;
}

export function decryptSecret(value: string): string {
  const [prefix, ivB, tagB, dataB] = value.split(".");
  if (prefix !== ENC_PREFIX || !ivB || !tagB || !dataB) return value;
  const decipher = crypto.createDecipheriv("aes-256-gcm", encKey(), new Uint8Array(Buffer.from(ivB, "base64url")));
  decipher.setAuthTag(new Uint8Array(Buffer.from(tagB, "base64url")));
  return Buffer.concat([decipher.update(new Uint8Array(Buffer.from(dataB, "base64url"))), decipher.final()]).toString("utf8");
}

/** Arena AI API is the primary provider; env overrides DB settings. */
export async function getAiConfig(): Promise<ResolvedAiConfig> {
  const arenaKey = process.env.ARENA_API_KEY || "";
  const envBase = process.env.ARENA_API_BASE_URL || process.env.OPENAI_BASE_URL || "";
  const envModel = process.env.AI_MODEL || "";
  if (arenaKey) {
    return {
      provider: "arena",
      baseUrl: normalizeBase(envBase || DEFAULT_ARENA_BASE),
      apiKey: arenaKey,
      model: envModel || DEFAULT_ARENA_MODEL,
      source: "env",
    };
  }
  // Explicitly configured key (e.g. Arena AI) beats generic env fallbacks.
  const db = getDb();
  const [row] = await db.select().from(aiConfig).where(eq(aiConfig.id, "default"));
  if (row?.apiKeyEnc) {
    let apiKey = "";
    try {
      apiKey = decryptSecret(row.apiKeyEnc);
    } catch {
      apiKey = "";
    }
    return {
      provider: row.provider,
      baseUrl: normalizeBase(row.baseUrl),
      apiKey,
      model: row.model || DEFAULT_ARENA_MODEL,
      source: "settings",
    };
  }
  const envKey = process.env.AI_API_KEY || process.env.OPENAI_API_KEY || "";
  if (envKey) {
    return {
      provider: envBase && !envBase.includes("arena") ? "custom" : "arena",
      baseUrl: normalizeBase(envBase || DEFAULT_ARENA_BASE),
      apiKey: envKey,
      model: envModel || DEFAULT_ARENA_MODEL,
      source: "env",
    };
  }
  // Built-in fallback: Neon AI gateway (OpenAI-compatible) provisioned with the database.
  const neonKey = process.env.NEON_AI_GATEWAY_TOKEN || "";
  const neonBase = process.env.NEON_AI_GATEWAY_BASE_URL || "";
  if (neonKey && neonBase) {
    return {
      provider: "neon",
      baseUrl: normalizeBase(neonBase),
      apiKey: neonKey,
      model: envModel || "",
      source: "env",
    };
  }
  return {
    provider: "arena",
    baseUrl: DEFAULT_ARENA_BASE,
    apiKey: "",
    model: envModel || DEFAULT_ARENA_MODEL,
    source: "default",
  };
}

/** GET {base}/models — what the Arena (or compatible) key can call. */
export async function listAiModels(): Promise<string[]> {
  const cfg = await getAiConfig();
  if (!cfg.apiKey) return [];
  try {
    const res = await fetch(`${cfg.baseUrl}/models`, {
      headers: { authorization: `Bearer ${cfg.apiKey}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: { id?: string }[] };
    return (data.data ?? []).map((m) => m.id ?? "").filter(Boolean);
  } catch {
    return [];
  }
}

export function pickModel(models: string[], chosen?: string | null): string {
  if (chosen && (!models.length || models.includes(chosen))) return chosen;
  const cfgModel = process.env.AI_MODEL;
  if (cfgModel && (!models.length || models.includes(cfgModel))) return cfgModel;
  for (const pref of ["coding-router-preview", "claude-sonnet", "gpt-4o", "claude-haiku", "gemini"]) {
    const hit = models.find((m) => m.toLowerCase().includes(pref));
    if (hit) return hit;
  }
  return models[0] || DEFAULT_ARENA_MODEL;
}

/* ============================= System prompts ============================= */

const BASE_PROMPT = `Ты «Арена» — ИИ-ассистент внутри закрытой рабочей платформы Home Ritm (проекты, канбан-доски и задачи, вики-база знаний, команда сотрудников, мониторинг сайтов, новости компании, уведомления).
Отвечай на языке пользователя (по умолчанию — русский). Будь кратким, конкретным и деловым. Используй Markdown для структуры: списки, **жирный**, \`код\`.
Не выдумывай данные платформы.`;

const CHAT_SYSTEM = `${BASE_PROMPT}
Ты в режиме «Чат» — просто ведёшь диалог, отвечаешь на вопросы и помогаешь формулировать тексты. Данные платформы не запрашиваешь — если нужны реальные цифры или действия, предложи переключиться в режим «Агент».`;

const AGENT_SYSTEM = `${BASE_PROMPT}
Ты в режиме «Агент» — у тебя есть инструменты для РЕАЛЬНЫХ операций с данными платформы (просмотр и создание проектов, задач, поиск по вики, публикация новостей, статусы мониторинга, команда, активность).
Всегда вызывай инструменты, когда нужны факты или действия. Действуй от имени текущего пользователя с его правами: если операция запрещена — честно сообщи об этом. После действий кратко отчитывайся, что сделано.`;

/* ============================= Agent tools ============================= */

const PRIORITY_ENUM = { type: "string", enum: ["low", "medium", "high", "critical"] } as const;

const TOOL_DEFS = [
  {
    type: "function",
    function: {
      name: "list_projects",
      description: "Список активных проектов платформы со статусом, приоритетом и владельцем.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_project",
      description: "Детали проекта по id: описание, статус, приоритет, участники, доски.",
      parameters: { type: "object", properties: { project_id: { type: "string" } }, required: ["project_id"] },
    },
  },
  {
    type: "function",
    function: {
      name: "create_project",
      description: "Создать проект. Требуются права управления проектами.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" },
          priority: PRIORITY_ENUM,
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_tasks",
      description: "Список задач (карточек) с досок: заголовок, колонка, доска, приоритет, срок, исполнители.",
      parameters: {
        type: "object",
        properties: {
          board_id: { type: "string" },
          project_id: { type: "string" },
          search: { type: "string" },
          limit: { type: "integer" },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_task",
      description: "Создать задачу на канбан-доске. Требуются права управления досками.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string" },
          board_id: { type: "string" },
          column_name: { type: "string", description: "Название колонки (столбца) на доске" },
          description: { type: "string" },
          priority: PRIORITY_ENUM,
          due_date: { type: "string", description: "Срок в формате ISO (YYYY-MM-DD)" },
        },
        required: ["title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_task",
      description: "Обновить задачу: заголовок, описание, приоритет, срок или колонку (переместить).",
      parameters: {
        type: "object",
        properties: {
          task_id: { type: "string" },
          title: { type: "string" },
          description: { type: "string" },
          priority: PRIORITY_ENUM,
          due_date: { type: "string" },
          column_name: { type: "string" },
        },
        required: ["task_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_wiki",
      description: "Поиск по базе знаний (вики-страницы).",
      parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_wiki_page",
      description: "Получить содержимое страницы вики по id или slug.",
      parameters: {
        type: "object",
        properties: { page_id: { type: "string" }, slug: { type: "string" } },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_team",
      description: "Список сотрудников: имя, логин, роль, статус, последний вход.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "create_news",
      description: "Опубликовать новость в ленте «Новости компании».",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string" },
          content: { type: "string" },
          category: { type: "string", enum: ["general", "team", "product", "release", "development", "office"] },
        },
        required: ["title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_monitoring",
      description: "Статусы мониторинга сайтов: доступность, время ответа, SSL.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_recent_activity",
      description: "Последние события активности платформы.",
      parameters: { type: "object", properties: { limit: { type: "integer" } }, required: [] },
    },
  },
] as const;

function ok(data: unknown): string {
  return JSON.stringify({ ok: true, data });
}
function fail(message: string): string {
  return JSON.stringify({ ok: false, error: message });
}

export async function runTool(user: UserRow, name: string, argsJson: string): Promise<string> {
  let args: Record<string, unknown> = {};
  try {
    args = argsJson ? (JSON.parse(argsJson) as Record<string, unknown>) : {};
  } catch {
    return fail("Invalid tool arguments JSON");
  }
  const db = getDb();
  try {
    switch (name) {
      case "list_projects": {
        if (!(await can(user, "projects", "view"))) return fail("Нет доступа к проектам");
        const rows = await db
          .select({
            id: projects.id,
            name: projects.name,
            status: projects.status,
            priority: projects.priority,
            description: projects.description,
            dueDate: projects.dueDate,
          })
          .from(projects)
          .where(isNull(projects.archivedAt))
          .limit(30);
        return ok(rows);
      }
      case "get_project": {
        if (!(await can(user, "projects", "view"))) return fail("Нет доступа к проектам");
        const id = String(args.project_id ?? "");
        const [row] = await db.select().from(projects).where(eq(projects.id, id));
        if (!row) return fail("Проект не найден");
        const members = await db
          .select({ name: users.firstName, login: users.login, isOwner: projectMembers.isOwner })
          .from(projectMembers)
          .innerJoin(users, eq(users.id, projectMembers.userId))
          .where(eq(projectMembers.projectId, id));
        const projectBoards = await db
          .select({ id: boards.id, name: boards.name })
          .from(boards)
          .where(eq(boards.projectId, id));
        return ok({ ...row, members, boards: projectBoards });
      }
      case "create_project": {
        if (!(await can(user, "projects", "manage"))) return fail("Нет прав управления проектами");
        const [project] = await db
          .insert(projects)
          .values({
            name: String(args.name ?? "").slice(0, 200),
            description: String(args.description ?? ""),
            priority: (args.priority as "low" | "medium" | "high" | "critical") ?? "medium",
            ownerId: user.id,
          })
          .returning();
        await db.insert(projectMembers).values({ projectId: project.id, userId: user.id, isOwner: true });
        await recordActivity({
          userId: user.id,
          action: "project.create",
          entityType: "project",
          entityId: project.id,
          entityName: project.name,
        });
        return ok({ id: project.id, name: project.name, status: project.status, priority: project.priority });
      }
      case "list_tasks": {
        if (!(await can(user, "boards", "view"))) return fail("Нет доступа к доскам");
        const limit = Math.min(Number(args.limit ?? 20), 50);
        const filters = [isNull(cards.archivedAt)];
        if (args.board_id) filters.push(eq(cards.boardId, String(args.board_id)));
        if (args.project_id) filters.push(eq(boards.projectId, String(args.project_id)));
        if (args.search) filters.push(ilike(cards.title, `%${String(args.search)}%`));
        const rows = await db
          .select({
            id: cards.id,
            title: cards.title,
            column: boardColumns.name,
            board: boards.name,
            priority: cards.priority,
            dueDate: cards.dueDate,
            completedAt: cards.completedAt,
          })
          .from(cards)
          .innerJoin(boardColumns, eq(boardColumns.id, cards.columnId))
          .innerJoin(boards, eq(boards.id, cards.boardId))
          .where(and(...filters))
          .orderBy(desc(cards.updatedAt))
          .limit(limit);
        return ok(rows);
      }
      case "create_task": {
        if (!(await can(user, "boards", "manage"))) return fail("Нет прав управления досками");
        let boardId = args.board_id ? String(args.board_id) : "";
        if (!boardId) {
          const [firstBoard] = await db
            .select()
            .from(boards)
            .where(isNull(boards.archivedAt))
            .orderBy(asc(boards.createdAt))
            .limit(1);
          if (!firstBoard) return fail("На платформе нет досок — создайте доску в разделе «Доски»");
          boardId = firstBoard.id;
        }
        let columnId = "";
        const columns = await db
          .select()
          .from(boardColumns)
          .where(eq(boardColumns.boardId, boardId))
          .orderBy(asc(boardColumns.position));
        if (args.column_name) {
          const wanted = String(args.column_name).toLowerCase();
          const found = columns.find((c) => c.name.toLowerCase().includes(wanted));
          if (!found) return fail(`Колонка «${args.column_name}» не найдена на доске`);
          columnId = found.id;
        } else if (columns[0]) {
          columnId = columns[0].id;
        } else {
          return fail("На доске нет колонок");
        }
        const maxRow = await db
          .select({ max: cards.position })
          .from(cards)
          .where(eq(cards.columnId, columnId))
          .orderBy(desc(cards.position))
          .limit(1);
        const [card] = await db
          .insert(cards)
          .values({
            boardId,
            columnId,
            title: String(args.title ?? "").slice(0, 300),
            description: String(args.description ?? ""),
            priority: (args.priority as "low" | "medium" | "high" | "critical") ?? "medium",
            dueDate: args.due_date ? new Date(String(args.due_date)) : null,
            position: (maxRow[0]?.max ?? -1) + 1,
            createdById: user.id,
          })
          .returning();
        await recordActivity({
          userId: user.id,
          action: "task.create",
          entityType: "card",
          entityId: card.id,
          entityName: card.title,
        });
        return ok({ id: card.id, title: card.title, boardId, columnId });
      }
      case "update_task": {
        if (!(await can(user, "boards", "manage"))) return fail("Нет прав управления досками");
        const id = String(args.task_id ?? "");
        const [card] = await db.select().from(cards).where(eq(cards.id, id));
        if (!card) return fail("Задача не найдена");
        const patch: Record<string, unknown> = { updatedAt: new Date() };
        if (args.title !== undefined) patch.title = String(args.title).slice(0, 300);
        if (args.description !== undefined) patch.description = String(args.description);
        if (args.priority !== undefined) patch.priority = String(args.priority);
        if (args.due_date !== undefined) patch.dueDate = args.due_date ? new Date(String(args.due_date)) : null;
        if (args.column_name !== undefined) {
          const columns = await db
            .select()
            .from(boardColumns)
            .where(eq(boardColumns.boardId, card.boardId))
            .orderBy(asc(boardColumns.position));
          const wanted = String(args.column_name).toLowerCase();
          const found = columns.find((c) => c.name.toLowerCase().includes(wanted));
          if (!found) return fail(`Колонка «${args.column_name}» не найдена`);
          patch.columnId = found.id;
        }
        await db.update(cards).set(patch).where(eq(cards.id, id));
        return ok({ id, updated: true });
      }
      case "search_wiki": {
        if (!(await can(user, "wiki", "view"))) return fail("Нет доступа к вики");
        const q = String(args.query ?? "");
        const rows = await db
          .select({ id: wikiPages.id, title: wikiPages.title, slug: wikiPages.slug, updatedAt: wikiPages.updatedAt })
          .from(wikiPages)
          .where(ilike(wikiPages.title, `%${q}%`))
          .limit(10);
        return ok(rows);
      }
      case "get_wiki_page": {
        if (!(await can(user, "wiki", "view"))) return fail("Нет доступа к вики");
        const filters = [];
        if (args.page_id) filters.push(eq(wikiPages.id, String(args.page_id)));
        if (args.slug) filters.push(eq(wikiPages.slug, String(args.slug)));
        if (!filters.length) return fail("Укажите page_id или slug");
        const [page] = await db.select().from(wikiPages).where(and(...filters)).limit(1);
        if (!page) return fail("Страница не найдена");
        return ok({ ...page, content: page.content.slice(0, 4000) });
      }
      case "list_team": {
        if (!(await can(user, "team", "view"))) return fail("Нет доступа к команде");
        const rows = await db
          .select({
            login: users.login,
            firstName: users.firstName,
            lastName: users.lastName,
            role: users.role,
            status: users.status,
            lastLoginAt: users.lastLoginAt,
          })
          .from(users)
          .limit(50);
        return ok(rows);
      }
      case "create_news": {
        const [post] = await db
          .insert(newsPosts)
          .values({
            title: String(args.title ?? "").slice(0, 200),
            content: String(args.content ?? ""),
            category: String(args.category ?? "general"),
            authorId: user.id,
          })
          .returning();
        await recordActivity({
          userId: user.id,
          action: "news.create",
          entityType: "news",
          entityId: post.id,
          entityName: post.title,
        });
        return ok({ id: post.id, title: post.title, category: post.category });
      }
      case "get_monitoring": {
        if (!(await can(user, "monitoring", "view"))) return fail("Нет доступа к мониторингу");
        const rows = await db
          .select({
            name: siteMonitors.name,
            url: siteMonitors.url,
            status: siteMonitors.status,
            lastCheckAt: siteMonitors.lastCheckAt,
            lastResponseMs: siteMonitors.lastResponseMs,
            lastStatusCode: siteMonitors.lastStatusCode,
            sslExpiresAt: siteMonitors.sslExpiresAt,
          })
          .from(siteMonitors)
          .limit(30);
        return ok(rows);
      }
      case "get_recent_activity": {
        if (!(await can(user, "activity", "view"))) return fail("Нет доступа к активности");
        const rows = await db
          .select({
            action: activityEvents.action,
            entityName: activityEvents.entityName,
            entityType: activityEvents.entityType,
            createdAt: activityEvents.createdAt,
          })
          .from(activityEvents)
          .orderBy(desc(activityEvents.createdAt))
          .limit(Math.min(Number(args.limit ?? 15), 40));
        return ok(rows);
      }
      default:
        return fail(`Неизвестный инструмент: ${name}`);
    }
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Tool execution failed");
  }
}

/* ============================= Streaming loop ============================= */

export interface AssistantEvent {
  t: "delta" | "tool" | "done" | "error";
  x?: string;
  name?: string;
  args?: string;
  summary?: string;
  message?: string;
  model?: string;
}

interface LLMMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: {
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }[];
  tool_call_id?: string;
}

export interface AssistantResult {
  content: string;
  tools: { name: string; summary: string }[];
  model: string;
}

/**
 * Runs the OpenAI-compatible chat completion against the Arena AI API
 * (or a compatible endpoint), streaming events and executing agent tools.
 */
export async function runAssistantStream(opts: {
  user: UserRow;
  mode: "chat" | "agent";
  model: string;
  history: { role: "user" | "assistant"; content: string }[];
  onEvent: (ev: AssistantEvent) => void;
}): Promise<AssistantResult> {
  const cfg = await getAiConfig();
  const model = opts.model || cfg.model;
  const toolsRun: { name: string; summary: string }[] = [];
  if (!cfg.apiKey) {
    opts.onEvent({
      t: "error",
      message:
        "AI-провайдер не настроен. Администратору: добавьте ключ Arena AI в «Настройки → ИИ-ассистент» или в переменную окружения ARENA_API_KEY.",
    });
    return { content: "", tools: toolsRun, model };
  }

  const messages: LLMMessage[] = [
    { role: "system", content: opts.mode === "agent" ? AGENT_SYSTEM : CHAT_SYSTEM },
    ...opts.history.map((m) => ({ role: m.role, content: m.content })),
  ];

  let finalText = "";
  for (let round = 0; round < 4; round += 1) {
    const body = {
      model,
      messages,
      stream: true,
      max_tokens: 2048,
      ...(opts.mode === "agent" ? { tools: TOOL_DEFS } : {}),
    };

    let res: Response;
    try {
      res = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120000),
      });
    } catch (err) {
      opts.onEvent({ t: "error", message: `Не удалось связаться с AI API: ${err instanceof Error ? err.message : "network error"}` });
      return { content: finalText, tools: toolsRun, model };
    }
    if (!res.ok || !res.body) {
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      opts.onEvent({ t: "error", message: `AI API ${res.status}: ${detail || "request failed"}` });
      return { content: finalText, tools: toolsRun, model };
    }

    // Parse SSE stream: deltas + tool call fragments.
    const toolAcc = new Map<number, { id: string; name: string; arguments: string }>();
    let roundText = "";
    const decoder = new TextDecoder();
    let buffer = "";
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        let json: {
          choices?: {
            delta?: {
              content?: string;
              tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[];
            };
          }[];
        };
        try {
          json = JSON.parse(payload);
        } catch {
          continue;
        }
        const delta = json.choices?.[0]?.delta;
        if (!delta) continue;
        if (delta.content) {
          roundText += delta.content;
          opts.onEvent({ t: "delta", x: delta.content });
        }
        for (const tc of delta.tool_calls ?? []) {
          const idx = tc.index ?? 0;
          const entry = toolAcc.get(idx) ?? { id: "", name: "", arguments: "" };
          if (tc.id) entry.id = tc.id;
          if (tc.function?.name) entry.name += tc.function.name;
          if (tc.function?.arguments) entry.arguments += tc.function.arguments;
          toolAcc.set(idx, entry);
        }
      }
    }

    if (toolAcc.size > 0) {
      const calls = [...toolAcc.values()].map((tc, i) => ({
        id: tc.id || `call_${round}_${i}`,
        type: "function" as const,
        function: { name: tc.name, arguments: tc.arguments },
      }));
      messages.push({
        role: "assistant",
        content: roundText,
        tool_calls: calls,
      });
      for (const call of calls) {
        const summary = await runTool(opts.user, call.function.name, call.function.arguments);
        toolsRun.push({ name: call.function.name, summary });
        opts.onEvent({
          t: "tool",
          name: call.function.name,
          args: call.function.arguments.slice(0, 500),
          summary: summary.slice(0, 600),
        });
        messages.push({ role: "tool", tool_call_id: call.id, content: summary });
      }
      finalText += roundText;
      continue;
    }
    finalText += roundText;
    break;
  }

  opts.onEvent({ t: "done", model });
  return { content: finalText, tools: toolsRun, model };
}
