import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { SQL } from "drizzle-orm";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  __ritmPool?: Pool;
  __ritmDb?: Db;
};

type DbBase = ReturnType<typeof createDb>;

/**
 * Drizzle client whose `execute()` resolves to an array of rows
 * (the raw pg driver returns a QueryResult object).
 */
export type Db = Omit<DbBase, "execute"> & {
  execute<T = Record<string, unknown>>(query: SQL): Promise<T[]>;
};

function createDb() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and configure it.");
  }
  const pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on("error", (err) => {
    console.error("[db] unexpected pool error:", err.message);
  });
  return drizzle(pool, { schema });
}

function wrap(db: DbBase): Db {
  return new Proxy(db as object, {
    get(target, prop) {
      if (prop === "execute") {
        return async (query: SQL) => {
          const res = (await (target as DbBase).execute(query)) as unknown as {
            rows?: unknown[];
          };
          return (res.rows ?? (res as unknown as unknown[])) as unknown[];
        };
      }
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(target) : value;
    },
  }) as Db;
}

export function getDb(): Db {
  if (!globalForDb.__ritmDb) {
    globalForDb.__ritmDb = wrap(createDb());
  }
  return globalForDb.__ritmDb;
}

export { schema };
