import { relations, sql } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  index,
  real,
} from "drizzle-orm/pg-core";

/* ============================= Enums ============================= */

export const userRoleEnum = pgEnum("user_role", [
  "super_admin",
  "admin",
  "manager",
  "employee",
]);

export const userStatusEnum = pgEnum("user_status", [
  "active",
  "blocked",
  "invited",
]);

export const priorityEnum = pgEnum("priority", [
  "low",
  "medium",
  "high",
  "critical",
]);

export const projectStatusEnum = pgEnum("project_status", [
  "planning",
  "active",
  "on_hold",
  "completed",
  "archived",
]);

export const monitorStatusEnum = pgEnum("monitor_status", [
  "up",
  "down",
  "paused",
  "unknown",
]);

export const notificationTypeEnum = pgEnum("notification_type", [
  "task_assigned",
  "task_status",
  "task_comment",
  "task_due_soon",
  "task_overdue",
  "site_down",
  "site_up",
  "project_invite",
  "user_invited",
  "system",
]);

export const moduleEnum = pgEnum("access_module", [
  "projects",
  "boards",
  "monitoring",
  "wiki",
  "team",
  "activity",
  "settings",
]);

/* ============================= Users & Auth ============================= */

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    login: text("login").notNull(),
    email: text("email"),
    passwordHash: text("password_hash").notNull(),
    firstName: text("first_name").notNull().default(""),
    lastName: text("last_name").notNull().default(""),
    role: userRoleEnum("role").notNull().default("employee"),
    status: userStatusEnum("status").notNull().default("active"),
    avatarPath: text("avatar_path"),
    telegramChatId: text("telegram_chat_id"),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    invitedById: uuid("invited_by_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_login_uq").on(t.login),
    index("users_role_idx").on(t.role),
  ]
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("sessions_token_uq").on(t.tokenHash), index("sessions_user_idx").on(t.userId)]
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    login: text("login").notNull(),
    ip: text("ip").notNull(),
    success: boolean("success").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_attempts_lookup_idx").on(t.login, t.ip, t.createdAt)]
);

export const invites = pgTable(
  "invites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email"),
    login: text("login").notNull(),
    role: userRoleEnum("role").notNull().default("employee"),
    tokenHash: text("token_hash").notNull(),
    createdById: uuid("created_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("invites_token_uq").on(t.tokenHash), index("invites_created_idx").on(t.createdById)]
);

/* ============================= Permissions & Settings ============================= */

export const modulePermissions = pgTable(
  "module_permissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    module: moduleEnum("module").notNull(),
    canView: boolean("can_view").notNull().default(false),
    canManage: boolean("can_manage").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("module_perm_uq").on(t.userId, t.module)]
);

export const userSettings = pgTable("user_settings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  theme: text("theme").notNull().default("dark"),
  language: text("language").notNull().default("ru"),
  notifyTaskAssigned: boolean("notify_task_assigned").notNull().default(true),
  notifyTaskComments: boolean("notify_task_comments").notNull().default(true),
  notifyDeadlines: boolean("notify_deadlines").notNull().default(true),
  notifySiteDown: boolean("notify_site_down").notNull().default(true),
  notifySiteUp: boolean("notify_site_up").notNull().default(true),
  telegramNotifications: boolean("telegram_notifications").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ============================= Projects ============================= */

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    status: projectStatusEnum("status").notNull().default("planning"),
    priority: priorityEnum("priority").notNull().default("medium"),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    startDate: timestamp("start_date", { withTimezone: true }),
    dueDate: timestamp("due_date", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("projects_owner_idx").on(t.ownerId), index("projects_status_idx").on(t.status)]
);

export const projectMembers = pgTable(
  "project_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    isOwner: boolean("is_owner").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("project_member_uq").on(t.projectId, t.userId)]
);

/* ============================= Boards / Kanban ============================= */

export const boards = pgTable(
  "boards",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    createdById: uuid("created_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("boards_project_idx").on(t.projectId)]
);

export const boardColumns = pgTable(
  "board_columns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    boardId: uuid("board_id")
      .notNull()
      .references(() => boards.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull().default("neutral"),
    position: integer("position").notNull().default(0),
    wipLimit: integer("wip_limit"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("columns_board_idx").on(t.boardId, t.position)]
);

export const cards = pgTable(
  "cards",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    boardId: uuid("board_id")
      .notNull()
      .references(() => boards.id, { onDelete: "cascade" }),
    columnId: uuid("column_id")
      .notNull()
      .references(() => boardColumns.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    priority: priorityEnum("priority").notNull().default("medium"),
    position: integer("position").notNull().default(0),
    dueDate: timestamp("due_date", { withTimezone: true }),
    startDate: timestamp("start_date", { withTimezone: true }),
    createdById: uuid("created_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("cards_column_idx").on(t.columnId, t.position), index("cards_board_idx").on(t.boardId)]
);

export const cardAssignees = pgTable(
  "card_assignees",
  {
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("card_assignee_uq").on(t.cardId, t.userId)]
);

export const labels = pgTable(
  "labels",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    boardId: uuid("board_id")
      .notNull()
      .references(() => boards.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull().default("red"),
  },
  (t) => [index("labels_board_idx").on(t.boardId)]
);

export const cardLabels = pgTable(
  "card_labels",
  {
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    labelId: uuid("label_id")
      .notNull()
      .references(() => labels.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("card_label_uq").on(t.cardId, t.labelId)]
);

export const checklists = pgTable(
  "checklists",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Checklist"),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("checklists_card_idx").on(t.cardId)]
);

export const checklistItems = pgTable(
  "checklist_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    checklistId: uuid("checklist_id")
      .notNull()
      .references(() => checklists.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    done: boolean("done").notNull().default(false),
    position: integer("position").notNull().default(0),
    completedById: uuid("completed_by_id").references(() => users.id, { onDelete: "set null" }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("items_checklist_idx").on(t.checklistId, t.position)]
);

export const comments = pgTable(
  "comments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("comments_card_idx").on(t.cardId, t.createdAt)]
);

export const attachments = pgTable(
  "attachments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cardId: uuid("card_id").references(() => cards.id, { onDelete: "cascade" }),
    wikiPageId: uuid("wiki_page_id").references(() => wikiPages.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    storedName: text("stored_name").notNull(),
    mimeType: text("mime_type").notNull().default("application/octet-stream"),
    size: integer("size").notNull().default(0),
    uploadedById: uuid("uploaded_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("attachments_card_idx").on(t.cardId), index("attachments_wiki_idx").on(t.wikiPageId)]
);

/* ============================= Wiki ============================= */

export const wikiCategories = pgTable(
  "wiki_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    parentId: uuid("parent_id"),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("wiki_categories_parent_idx").on(t.parentId)]
);

export const wikiPages = pgTable(
  "wiki_pages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    content: text("content").notNull().default(""),
    categoryId: uuid("category_id").references(() => wikiCategories.id, { onDelete: "set null" }),
    parentId: uuid("parent_id"),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    isRestricted: boolean("is_restricted").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("wiki_slug_uq").on(t.slug), index("wiki_category_idx").on(t.categoryId)]
);

export const wikiFavorites = pgTable(
  "wiki_favorites",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    pageId: uuid("page_id")
      .notNull()
      .references(() => wikiPages.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("wiki_fav_uq").on(t.userId, t.pageId)]
);

export const wikiVersions = pgTable(
  "wiki_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pageId: uuid("page_id")
      .notNull()
      .references(() => wikiPages.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    content: text("content").notNull(),
    editedById: uuid("edited_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("wiki_versions_page_idx").on(t.pageId, t.createdAt)]
);

/* ============================= Monitoring ============================= */

export const siteMonitors = pgTable(
  "site_monitors",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    url: text("url").notNull(),
    description: text("description").notNull().default(""),
    intervalSec: integer("interval_sec").notNull().default(300),
    expectedStatus: integer("expected_status").notNull().default(200),
    checkSsl: boolean("check_ssl").notNull().default(true),
    notifyOnDown: boolean("notify_on_down").notNull().default(true),
    notifyOnUp: boolean("notify_on_up").notNull().default(true),
    createdById: uuid("created_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: monitorStatusEnum("status").notNull().default("unknown"),
    enabled: boolean("enabled").notNull().default(true),
    lastCheckAt: timestamp("last_check_at", { withTimezone: true }),
    lastResponseMs: integer("last_response_ms"),
    lastStatusCode: integer("last_status_code"),
    lastError: text("last_error"),
    sslExpiresAt: timestamp("ssl_expires_at", { withTimezone: true }),
    sslIssuer: text("ssl_issuer"),
    sslValid: boolean("ssl_valid"),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    downtimeStartedAt: timestamp("downtime_started_at", { withTimezone: true }),
    nextCheckAt: timestamp("next_check_at", { withTimezone: true }).notNull().defaultNow(),
    totalChecks: integer("total_checks").notNull().default(0),
    totalFailures: integer("total_failures").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("monitors_next_check_idx").on(t.enabled, t.nextCheckAt)]
);

export const siteChecks = pgTable(
  "site_checks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    monitorId: uuid("monitor_id")
      .notNull()
      .references(() => siteMonitors.id, { onDelete: "cascade" }),
    ok: boolean("ok").notNull(),
    statusCode: integer("status_code"),
    responseMs: integer("response_ms"),
    dnsOk: boolean("dns_ok").notNull().default(false),
    sslOk: boolean("ssl_ok"),
    sslDaysLeft: integer("ssl_days_left"),
    error: text("error"),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("checks_monitor_time_idx").on(t.monitorId, t.checkedAt)]
);

export const incidents = pgTable(
  "incidents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    monitorId: uuid("monitor_id")
      .notNull()
      .references(() => siteMonitors.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("incidents_monitor_idx").on(t.monitorId, t.startedAt)]
);

/* ============================= Notifications & Activity ============================= */

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: notificationTypeEnum("type").notNull().default("system"),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    link: text("link"),
    meta: jsonb("meta"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.readAt, t.createdAt)]
);

export const activityEvents = pgTable(
  "activity_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull().default("system"),
    entityId: uuid("entity_id"),
    entityName: text("entity_name"),
    meta: jsonb("meta"),
    ip: text("ip"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_user_idx").on(t.userId, t.createdAt), index("activity_entity_idx").on(t.entityType, t.entityId)]
);

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ============================= Relations ============================= */

export const usersRelations = relations(users, ({ many, one }) => ({
  sessions: many(sessions),
  settings: one(userSettings),
  permissions: many(modulePermissions),
  projects: many(projects),
  projectMemberships: many(projectMembers),
  notifications: many(notifications),
  activity: many(activityEvents),
  invitedBy: one(users, {
    fields: [users.invitedById],
    references: [users.id],
    relationName: "invitedBy",
  }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  owner: one(users, { fields: [projects.ownerId], references: [users.id] }),
  members: many(projectMembers),
  boards: many(boards),
}));

export const projectMembersRelations = relations(projectMembers, ({ one }) => ({
  project: one(projects, { fields: [projectMembers.projectId], references: [projects.id] }),
  user: one(users, { fields: [projectMembers.userId], references: [users.id] }),
}));

export const boardsRelations = relations(boards, ({ one, many }) => ({
  project: one(projects, { fields: [boards.projectId], references: [projects.id] }),
  columns: many(boardColumns),
  cards: many(cards),
  labels: many(labels),
  createdBy: one(users, { fields: [boards.createdById], references: [users.id] }),
}));

export const boardColumnsRelations = relations(boardColumns, ({ one, many }) => ({
  board: one(boards, { fields: [boardColumns.boardId], references: [boards.id] }),
  cards: many(cards),
}));

export const cardsRelations = relations(cards, ({ one, many }) => ({
  board: one(boards, { fields: [cards.boardId], references: [boards.id] }),
  column: one(boardColumns, { fields: [cards.columnId], references: [boardColumns.id] }),
  createdBy: one(users, { fields: [cards.createdById], references: [users.id] }),
  assignees: many(cardAssignees),
  labels: many(cardLabels),
  checklists: many(checklists),
  comments: many(comments),
  attachments: many(attachments),
}));

export const cardAssigneesRelations = relations(cardAssignees, ({ one }) => ({
  card: one(cards, { fields: [cardAssignees.cardId], references: [cards.id] }),
  user: one(users, { fields: [cardAssignees.userId], references: [users.id] }),
}));

export const labelsRelations = relations(labels, ({ one, many }) => ({
  board: one(boards, { fields: [labels.boardId], references: [boards.id] }),
  cards: many(cardLabels),
}));

export const cardLabelsRelations = relations(cardLabels, ({ one }) => ({
  card: one(cards, { fields: [cardLabels.cardId], references: [cards.id] }),
  label: one(labels, { fields: [cardLabels.labelId], references: [labels.id] }),
}));

export const checklistsRelations = relations(checklists, ({ one, many }) => ({
  card: one(cards, { fields: [checklists.cardId], references: [cards.id] }),
  items: many(checklistItems),
}));

export const checklistItemsRelations = relations(checklistItems, ({ one }) => ({
  checklist: one(checklists, { fields: [checklistItems.checklistId], references: [checklists.id] }),
  completedBy: one(users, { fields: [checklistItems.completedById], references: [users.id] }),
}));

export const commentsRelations = relations(comments, ({ one }) => ({
  card: one(cards, { fields: [comments.cardId], references: [cards.id] }),
  user: one(users, { fields: [comments.userId], references: [users.id] }),
}));

export const attachmentsRelations = relations(attachments, ({ one }) => ({
  card: one(cards, { fields: [attachments.cardId], references: [cards.id] }),
  wikiPage: one(wikiPages, { fields: [attachments.wikiPageId], references: [wikiPages.id] }),
  uploadedBy: one(users, { fields: [attachments.uploadedById], references: [users.id] }),
}));

export const wikiCategoriesRelations = relations(wikiCategories, ({ one, many }) => ({
  parent: one(wikiCategories, {
    fields: [wikiCategories.parentId],
    references: [wikiCategories.id],
    relationName: "wikiCategoryTree",
  }),
  children: many(wikiCategories, { relationName: "wikiCategoryTree" }),
  pages: many(wikiPages),
}));

export const wikiPagesRelations = relations(wikiPages, ({ one, many }) => ({
  category: one(wikiCategories, { fields: [wikiPages.categoryId], references: [wikiCategories.id] }),
  author: one(users, { fields: [wikiPages.authorId], references: [users.id] }),
  versions: many(wikiVersions),
  attachments: many(attachments),
  favorites: many(wikiFavorites),
}));

export const wikiFavoritesRelations = relations(wikiFavorites, ({ one }) => ({
  user: one(users, { fields: [wikiFavorites.userId], references: [users.id] }),
  page: one(wikiPages, { fields: [wikiFavorites.pageId], references: [wikiPages.id] }),
}));

export const wikiVersionsRelations = relations(wikiVersions, ({ one }) => ({
  page: one(wikiPages, { fields: [wikiVersions.pageId], references: [wikiPages.id] }),
  editedBy: one(users, { fields: [wikiVersions.editedById], references: [users.id] }),
}));

export const siteMonitorsRelations = relations(siteMonitors, ({ one, many }) => ({
  createdBy: one(users, { fields: [siteMonitors.createdById], references: [users.id] }),
  checks: many(siteChecks),
  incidents: many(incidents),
}));

export const siteChecksRelations = relations(siteChecks, ({ one }) => ({
  monitor: one(siteMonitors, { fields: [siteChecks.monitorId], references: [siteMonitors.id] }),
}));

export const incidentsRelations = relations(incidents, ({ one }) => ({
  monitor: one(siteMonitors, { fields: [incidents.monitorId], references: [siteMonitors.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, { fields: [notifications.userId], references: [users.id] }),
}));

export const activityEventsRelations = relations(activityEvents, ({ one }) => ({
  user: one(users, { fields: [activityEvents.userId], references: [users.id] }),
}));

export const modulePermissionsRelations = relations(modulePermissions, ({ one }) => ({
  user: one(users, { fields: [modulePermissions.userId], references: [users.id] }),
}));

export const userSettingsRelations = relations(userSettings, ({ one }) => ({
  user: one(users, { fields: [userSettings.userId], references: [users.id] }),
}));

/* ============================= Type exports ============================= */

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Board = typeof boards.$inferSelect;
export type BoardColumn = typeof boardColumns.$inferSelect;
export type Card = typeof cards.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type WikiPage = typeof wikiPages.$inferSelect;
export type WikiCategory = typeof wikiCategories.$inferSelect;
export type SiteMonitor = typeof siteMonitors.$inferSelect;
export type SiteCheck = typeof siteChecks.$inferSelect;
export type Incident = typeof incidents.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type ActivityEvent = typeof activityEvents.$inferSelect;
export type Invite = typeof invites.$inferSelect;
export type ModulePermission = typeof modulePermissions.$inferSelect;
export type UserSettings = typeof userSettings.$inferSelect;

// keep sql import referenced for consumers building raw fragments
export { sql };

/* ===================== News (company feed) ===================== */

export const newsPosts = pgTable("news_posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  content: text("content").notNull().default(""),
  category: text("category").notNull().default("general"),
  pinned: boolean("pinned").notNull().default(false),
  views: integer("views").notNull().default(0),
  authorId: uuid("author_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const newsLikes = pgTable("news_likes", {
  id: uuid("id").defaultRandom().primaryKey(),
  postId: uuid("post_id")
    .notNull()
    .references(() => newsPosts.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ===================== WebAuthn (Face ID / Touch ID) ===================== */

export const webauthnCredentials = pgTable("webauthn_credentials", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  credentialId: text("credential_id").notNull().unique(),
  publicKey: text("public_key").notNull(),
  counter: integer("counter").notNull().default(0),
  deviceName: text("device_name").notNull().default("Device"),
  transports: text("transports"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
});

/* ===================== AI assistant (Arena) ===================== */

export const aiChats = pgTable("ai_chats", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull().default("Новый чат"),
  mode: text("mode").notNull().default("chat"),
  model: text("model"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const aiMessages = pgTable("ai_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  chatId: uuid("chat_id")
    .notNull()
    .references(() => aiChats.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull().default(""),
  toolName: text("tool_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const aiConfig = pgTable("ai_config", {
  id: text("id").primaryKey().default("default"),
  provider: text("provider").notNull().default("arena"),
  baseUrl: text("base_url").notNull().default("https://api.arena.ai/v1"),
  apiKeyEnc: text("api_key_enc"),
  model: text("model"),
  updatedBy: uuid("updated_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
