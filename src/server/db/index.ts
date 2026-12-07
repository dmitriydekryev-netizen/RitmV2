import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import type { SQL } from "drizzle-orm";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  __ritmPool?: Pool;
  __ritmDb?: Db;
};

/** Thrown when the server cannot reach its database configuration. */
export class DatabaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatabaseConfigError";
  }
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "0.0.0.0"]);

/**
 * Builds a pg Pool configuration for both local development and managed
 * serverless Postgres (Neon, Supabase, Vercel Postgres…): non-local hosts
 * get TLS with `rejectUnauthorized: false` (managed providers use certs that
 * are not in the system CA store), unless explicitly disabled via sslmode.
 */
export function poolConfigFromUrl(connectionString: string): PoolConfig {
  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new DatabaseConfigError("DATABASE_URL is not a valid connection string.");
  }
  const isLocal = LOCAL_HOSTS.has(parsed.hostname);
  const sslmode = parsed.searchParams.get("sslmode") ?? process.env.PGSSLMODE;
  const config: PoolConfig = {
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
  };
  if (!isLocal && sslmode !== "disable") {
    config.ssl = { rejectUnauthorized: false };
  }
  return config;
}

export function createAppPool(connectionString?: string): Pool {
  // DATABASE_URL is the canonical variable; POSTGRES_URL is picked up from
  // Vercel Postgres / Neon integrations so their auto-injected env works as-is.
  const url =
    connectionString ?? process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  if (!url) {
    throw new DatabaseConfigError(
      "DATABASE_URL is not set — the server has no database to connect to. " +
        "Set DATABASE_URL (or POSTGRES_URL from the Vercel Postgres / Neon integration)."
    );
  }
  const pool = new Pool(poolConfigFromUrl(url));
  pool.on("error", (err) => {
    console.error("[db] unexpected pool error:", err.message);
  });
  return pool;
}

type DbBase = ReturnType<typeof createDb>;

/**
 * Drizzle client whose `execute()` resolves to an array of rows
 * (the raw pg driver returns a QueryResult object).
 */
export type Db = Omit<DbBase, "execute"> & {
  execute<T = Record<string, unknown>>(query: SQL): Promise<T[]>;
};

function createDb() {
  return drizzle(createAppPool(), { schema });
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
