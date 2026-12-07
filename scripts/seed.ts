/**
 * Home Ritm — initial provisioning (idempotent).
 *
 * Creates the first Super Admin account securely on first run:
 *   login: dekry  password: 12@Nanefi  (bcrypt-hashed, never stored in plain text)
 * Also provisions default app settings and the admin's user settings.
 *
 * Usage: npm run db:seed
 */
try {
  process.loadEnvFile(".env");
} catch {
  /* .env is optional when the environment already defines DATABASE_URL */
}

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import bcrypt from "bcryptjs";
import * as schema from "../src/server/db/schema";

const {
  users,
  userSettings,
  modulePermissions,
  appSettings,
  wikiCategories,
} = schema;

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL is not set.");
    process.exit(1);
  }
  const pool = new Pool({ connectionString, max: 1 });
  const db = drizzle(pool, { schema });

  const LOGIN = "dekry";
  const PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "12@Nanefi";

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.login, LOGIN)).limit(1);
  if (existing.length > 0) {
    console.log(`Super Admin "${LOGIN}" already exists — skipping.`);
  } else {
    const passwordHash = await bcrypt.hash(PASSWORD, 12);
    const [admin] = await db
      .insert(users)
      .values({
        login: LOGIN,
        email: "admin@homeritm.local",
        passwordHash,
        firstName: "Home",
        lastName: "Ritm",
        role: "super_admin",
        status: "active",
      })
      .returning({ id: users.id });

    await db.insert(userSettings).values({ userId: admin.id, theme: "dark" }).onConflictDoNothing();

    // Explicit full-access permission rows for the Super Admin (also implied by role).
    for (const m of ["projects", "boards", "monitoring", "wiki", "team", "activity", "settings"] as const) {
      await db
        .insert(modulePermissions)
        .values({ userId: admin.id, module: m, canView: true, canManage: true })
        .onConflictDoNothing();
    }

    await db
      .insert(appSettings)
      .values({ key: "onboarding", value: { completedAt: new Date().toISOString() } })
      .onConflictDoNothing();

    console.log(`Super Admin created — login: ${LOGIN}`);
  }

  // Starter wiki structure (configuration, not content).
  const cats = await db.select({ id: wikiCategories.id }).from(wikiCategories).limit(1);
  if (cats.length === 0) {
    await db.insert(wikiCategories).values([
      { name: "General", position: 0 },
      { name: "Engineering", position: 1 },
      { name: "Processes", position: 2 },
    ]);
    console.log("Starter wiki categories created.");
  }

  await pool.end();
  console.log("Provisioning complete.");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
