import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { modulePermissions, users } from "@/server/db/schema";
import { createHandler, jsonOk } from "@/server/api-route";
import { getModuleAccess } from "@/server/auth/guard";
import type { AccessModule, UserDto } from "@/lib/types";

export const GET = createHandler({ module: "team", level: "view" }, async () => {
  const db = getDb();
  const rows = await db.select().from(users).orderBy(users.createdAt);
  const result: Array<UserDto & { access: Record<AccessModule, { view: boolean; manage: boolean }> }> = [];
  for (const u of rows) {
    const { passwordHash: _ph, ...safe } = u;
    result.push({
      ...safe,
      lastLoginAt: safe.lastLoginAt?.toISOString() ?? null,
      createdAt: safe.createdAt.toISOString(),
      name: `${u.firstName} ${u.lastName}`.trim() || u.login,
      access: await getModuleAccess(u),
    });
  }
  return jsonOk({ users: result });
});
