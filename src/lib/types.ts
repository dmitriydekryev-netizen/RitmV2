/** Client-facing DTO types. Dates are ISO strings over the wire. */

export type Role = "super_admin" | "admin" | "manager" | "employee";
export type UserStatus = "active" | "blocked" | "invited";
export type Priority = "low" | "medium" | "high" | "critical";
export type ProjectStatus = "planning" | "active" | "on_hold" | "completed" | "archived";
export type MonitorStatus = "up" | "down" | "paused" | "unknown";
export type AccessModule = "projects" | "boards" | "monitoring" | "wiki" | "team" | "activity" | "settings";

export interface UserDto {
  id: string;
  login: string;
  email: string | null;
  firstName: string;
  lastName: string;
  role: Role;
  status: UserStatus;
  avatarPath: string | null;
  telegramChatId: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  name: string;
}

export interface SessionDto {
  id: string;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
}

export interface AccessDto {
  module: AccessModule;
  view: boolean;
  manage: boolean;
}

export interface MeDto {
  user: UserDto;
  access: Record<AccessModule, { view: boolean; manage: boolean }>;
  settings: {
    theme: string;
    language: string;
    notifyTaskAssigned: boolean;
    notifyTaskComments: boolean;
    notifyDeadlines: boolean;
    notifySiteDown: boolean;
    notifySiteUp: boolean;
    telegramNotifications: boolean;
  } | null;
}

export interface ProjectDto {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  priority: Priority;
  ownerId: string;
  owner?: UserDto | null;
  startDate: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  progress?: number;
  taskCount?: number;
  completedTaskCount?: number;
  memberCount?: number;
  members?: UserDto[];
}

export interface BoardDto {
  id: string;
  name: string;
  description: string;
  projectId: string | null;
  projectName?: string | null;
  createdById: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  columnCount?: number;
  cardCount?: number;
}

export interface BoardColumnDto {
  id: string;
  boardId: string;
  name: string;
  color: string;
  position: number;
  wipLimit: number | null;
  cards: CardDto[];
}

export interface ChecklistItemDto {
  id: string;
  text: string;
  done: boolean;
  position: number;
}

export interface ChecklistDto {
  id: string;
  title: string;
  position: number;
  items: ChecklistItemDto[];
}

export interface CommentDto {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  user: { id: string; name: string; login: string; avatarPath: string | null };
}

export interface AttachmentDto {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: string;
  url: string;
}

export interface LabelDto {
  id: string;
  name: string;
  color: string;
}

export interface CardDto {
  id: string;
  boardId: string;
  columnId: string;
  title: string;
  description: string;
  priority: Priority;
  position: number;
  dueDate: string | null;
  startDate: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  assignees: UserDto[];
  labels: LabelDto[];
  checklistTotal?: number;
  checklistDone?: number;
  commentCount?: number;
  attachmentCount?: number;
}

export interface CardDetailDto extends CardDto {
  checklists: ChecklistDto[];
  comments: CommentDto[];
  attachments: AttachmentDto[];
  boardName: string;
  columnName: string;
  createdById: string;
}

export interface WikiCategoryDto {
  id: string;
  name: string;
  parentId: string | null;
  position: number;
  pageCount?: number;
  children?: WikiCategoryDto[];
}

export interface WikiPageDto {
  id: string;
  title: string;
  slug: string;
  categoryId: string | null;
  categoryName?: string | null;
  parentId: string | null;
  author: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
  isFavorite?: boolean;
  excerpt?: string;
}

export interface WikiPageDetailDto extends WikiPageDto {
  content: string;
  isRestricted: boolean;
  versions?: Array<{
    id: string;
    title: string;
    createdAt: string;
    editedBy: { id: string; name: string };
  }>;
}

export interface MonitorDto {
  id: string;
  name: string;
  url: string;
  description: string;
  intervalSec: number;
  expectedStatus: number;
  checkSsl: boolean;
  notifyOnDown: boolean;
  notifyOnUp: boolean;
  status: MonitorStatus;
  enabled: boolean;
  lastCheckAt: string | null;
  lastResponseMs: number | null;
  lastStatusCode: number | null;
  lastError: string | null;
  sslExpiresAt: string | null;
  sslIssuer: string | null;
  sslValid: boolean | null;
  consecutiveFailures: number;
  downtimeStartedAt: string | null;
  totalChecks: number;
  totalFailures: number;
  createdAt: string;
  uptimePercent?: number | null;
}

export interface SiteCheckDto {
  id: string;
  ok: boolean;
  statusCode: number | null;
  responseMs: number | null;
  dnsOk: boolean;
  sslOk: boolean | null;
  sslDaysLeft: number | null;
  error: string | null;
  checkedAt: string;
}

export interface IncidentDto {
  id: string;
  startedAt: string;
  endedAt: string | null;
  reason: string | null;
  durationSec: number | null;
}

export interface NotificationDto {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface ActivityDto {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  entityName: string | null;
  meta: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
  user: { id: string; name: string; login: string; role: Role } | null;
}

export interface DashboardDto {
  greeting: { name: string; date: string };
  stats: {
    activeProjects: number;
    totalProjects: number;
    openTasks: number;
    completedTasks: number;
    overdueTasks: number;
    teamMembers: number;
    monitorsUp: number;
    monitorsDown: number;
    monitorsTotal: number;
    unreadNotifications: number;
  };
  taskDynamics: Array<{ date: string; created: number; completed: number }>;
  activityByDay: Array<{ date: string; count: number }>;
  recentActivity: ActivityDto[];
  recentNotifications: NotificationDto[];
  monitorOverview: Array<{ id: string; name: string; status: MonitorStatus; responseMs: number | null; uptimePercent: number | null }>;
  myTasks: CardDto[];
}
