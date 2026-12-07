import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { modulePermissions, userSettings, type User } from "@/server/db/schema";
import { getAuthContext, type AuthContext } from "./session";

export type AccessModule = "projects" | "boards" | "monitoring" | "wiki" | "team" | "activity" | "settings";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Role-based defaults for module access. Per-user rows in module_permissions override these. */
const ROLE_DEFAULTS: Record<User["role"], Record<AccessModule, { view: boolean; manage: boolean }>> = {
  super_admin: {
    projects: { view: true, manage: true },
    boards: { view: true, manage: true },
    monitoring: { view: true, manage: true },
    wiki: { view: true, manage: true },
    team: { view: true, manage: true },
    activity: { view: true, manage: true },
    settings: { view: true, manage: true },
  },
  admin: {
    projects: { view: true, manage: true },
    boards: { view: true, manage: true },
    monitoring: { view: true, manage: true },
    wiki: { view: true, manage: true },
    team: { view: true, manage: true },
    activity: { view: true, manage: true },
    settings: { view: true, manage: true },
  },
  manager: {
    projects: { view: true, manage: true },
    boards: { view: true, manage: true },
    monitoring: { view: true, manage: true },
    wiki: { view: true, manage: true },
    team: { view: true, manage: false },
    activity: { view: true, manage: false },
    settings: { view: true, manage: false },
  },
  employee: {
    projects: { view: true, manage: false },
    boards: { view: true, manage: true },
    monitoring: { view: true, manage: false },
    wiki: { view: true, manage: true },
    team: { view: true, manage: false },
    activity: { view: false, manage: false },
    settings: { view: true, manage: false },
  },
};

export interface EffectiveAccess {
  module: AccessModule;
  view: boolean;
  manage: boolean;
}

export async function getModuleAccess(user: User): Promise<Record<AccessModule, { view: boolean; manage: boolean }>> {
  const db = getDb();
  const rows = await db.select().from(modulePermissions).where(eq(modulePermissions.userId, user.id));
  const result = { ...ROLE_DEFAULTS[user.role] } as Record<AccessModule, { view: boolean; manage: boolean }>;
  for (const row of rows) {
    result[row.module as AccessModule] = { view: row.canView, manage: row.canManage };
  }
  return result;
}

export async function can(user: User, module: AccessModule, level: "view" | "manage"): Promise<boolean> {
  if (user.role === "super_admin") return true;
  const access = await getModuleAccess(user);
  return level === "view" ? access[module].view : access[module].manage;
}

export async function requireUser(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) throw new ApiError(401, "Not authenticated.");
  return ctx;
}

export async function requireModule(module: AccessModule, level: "view" | "manage" = "view"): Promise<AuthContext> {
  const ctx = await requireUser();
  if (!(await can(ctx.user, module, level))) {
    throw new ApiError(403, `You do not have permission to ${level === "manage" ? "manage" : "view"} ${module}.`);
  }
  return ctx;
}

export function requireAdmin(ctx: AuthContext): AuthContext {
  if (ctx.user.role !== "super_admin" && ctx.user.role !== "admin") {
    throw new ApiError(403, "Administrator access required.");
  }
  return ctx;
}

export function requireSuperAdmin(ctx: AuthContext): AuthContext {
  if (ctx.user.role !== "super_admin") {
    throw new ApiError(403, "Super Admin access required.");
  }
  return ctx;
}

/** Managers+ can manage team objects they own; admins can manage everything. */
export function canManageUser(actor: User, target: User): boolean {
  if (actor.role === "super_admin") return true;
  if (actor.role === "admin") return target.role !== "super_admin";
  return false;
}

export async function getUserSettings(userId: string) {
  const db = getDb();
  const rows = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
  return rows[0] ?? null;
}
