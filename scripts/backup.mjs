#!/usr/bin/env node
/**
 * Home Ritm — database backup helper.
 * Creates a compressed pg_dump snapshot in ./backups (kept out of git).
 * Honours DATABASE_URL. Run regularly via cron/systemd timer in production:
 *   0 3 * * * cd /opt/home-ritm && DATABASE_URL=... npm run backup
 */
import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync } from "node:fs";
import { createGzip } from "node:zlib";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const backupsDir = path.join(root, "backups");
mkdirSync(backupsDir, { recursive: true });

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const out = path.join(backupsDir, `home-ritm-${stamp}.sql.gz`);

const dump = spawn("pg_dump", [url], { stdio: ["ignore", "pipe", "inherit"] });
try {
  await pipeline(dump.stdout, createGzip(), createWriteStream(out));
  console.log(`Backup written: ${out}`);
} catch (err) {
  console.error("Backup failed:", String(err?.message ?? err));
  process.exit(1);
}
