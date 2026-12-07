#!/usr/bin/env node
/**
 * Home Ritm — development database manager.
 * Starts a real local PostgreSQL server (bundled via `embedded-postgres`)
 * without requiring Docker or root privileges.
 *
 * Usage:
 *   node scripts/dev-db.mjs up      # initialise (first run) and start PostgreSQL
 *   node scripts/dev-db.mjs down    # stop PostgreSQL
 *   node scripts/dev-db.mjs status  # show status
 */
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const dataDir = path.join(root, ".pgdata");
const pidFile = path.join(root, ".pgdata", "dev-db.pid");

const PORT = Number(process.env.DEV_PG_PORT || 5433);
const USER = "ritm";
const PASSWORD = "ritm_dev_password";
const DB = "home_ritm";

function envPath() {
  return path.join(root, ".env");
}

function ensureEnv() {
  const p = envPath();
  if (!existsSync(p)) {
    const example = readFileSync(path.join(root, ".env.example"), "utf8");
    writeFileSync(p, example, "utf8");
    console.log("Created .env from .env.example");
  }
}

async function loadEmbedded() {
  try {
    const mod = await import("embedded-postgres");
    return mod.default ?? mod;
  } catch (err) {
    console.error("Cannot load 'embedded-postgres'. Run: npm install");
    process.exit(1);
  }
}

async function up() {
  ensureEnv();
  const EmbeddedPostgres = await loadEmbedded();
  mkdirSync(dataDir, { recursive: true });

  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: USER,
    password: PASSWORD,
    port: PORT,
    persistent: true,
    onLog: () => {},
  });

  const alreadyInit = existsSync(path.join(dataDir, "PG_VERSION"));
  if (!alreadyInit) {
    console.log("Initialising PostgreSQL data directory...");
    await pg.initialise();
  }

  console.log(`Starting PostgreSQL on 127.0.0.1:${PORT}...`);
  try {
    await pg.start();
  } catch (err) {
    if (String(err?.message ?? err).includes("already")) {
      console.log("PostgreSQL is already running.");
    } else {
      throw err;
    }
  }

  // Create role/database if missing (idempotent).
  try {
    const client = pg.getPgClient();
    await client.connect();
    const role = await client.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [USER]);
    if (role.rowCount === 0) {
      await client.query(
        `CREATE ROLE ${USER} LOGIN PASSWORD '${PASSWORD}' SUPERUSER CREATEDB`
      );
    }
    const db = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [DB]);
    if (db.rowCount === 0) {
      await client.query(`CREATE DATABASE ${DB} OWNER ${USER}`);
    }
    await client.end();
  } catch (err) {
    // Non-fatal when cluster already provisioned by a previous run.
    console.warn("Provisioning check skipped:", String(err?.message ?? err));
  }

  writeFileSync(pidFile, String(process.pid), "utf8");
  console.log(`PostgreSQL is ready: postgresql://${USER}:***@127.0.0.1:${PORT}/${DB}`);
  // Keep the process attached so the server stays alive for the dev session.
  // pg.stop() runs on SIGINT/SIGTERM.
  const shutdown = async () => {
    try {
      await pg.stop();
      console.log("PostgreSQL stopped.");
    } catch {
      /* ignore */
    }
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  setInterval(() => {}, 1 << 30);
}

async function down() {
  const EmbeddedPostgres = await loadEmbedded();
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: USER,
    password: PASSWORD,
    port: PORT,
    persistent: true,
    onLog: () => {},
  });
  try {
    await pg.stop();
    console.log("PostgreSQL stopped.");
  } catch (err) {
    console.log("PostgreSQL is not running (or already stopped).");
  }
  process.exit(0);
}

async function status() {
  const running = existsSync(dataDir);
  console.log(running ? `Data directory: ${dataDir}` : "Database is not initialised. Run: npm run db:up");
}

const cmd = process.argv[2] ?? "up";
if (cmd === "up") await up();
else if (cmd === "down") await down();
else if (cmd === "status") await status();
else {
  console.error(`Unknown command: ${cmd}`);
  process.exit(1);
}
