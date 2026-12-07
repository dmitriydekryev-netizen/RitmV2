#!/usr/bin/env node
/**
 * Build-time database provisioning.
 *
 * When DATABASE_URL is available (e.g. Vercel builds with the variable set,
 * or local builds against the dev database), this applies the Drizzle schema
 * and provisions the first Super Admin — so a fresh deployment works right
 * after the build finishes. Idempotent and safe to re-run.
 *
 * On Vercel a provisioning failure fails the build (the app cannot run
 * without a database); elsewhere it only prints a warning.
 */
import { spawnSync } from "node:child_process";

const onVercel = !!process.env.VERCEL;

// Vercel Postgres / Neon integrations inject POSTGRES_URL — treat it as DATABASE_URL.
if (!process.env.DATABASE_URL && process.env.POSTGRES_URL) {
  process.env.DATABASE_URL = process.env.POSTGRES_URL;
}

if (!process.env.DATABASE_URL) {
  const msg =
    "[prepare-build] DATABASE_URL (or POSTGRES_URL) is not set — skipping database provisioning.";
  if (onVercel) {
    console.error(msg);
    console.error(
      "[prepare-build] On Vercel, set DATABASE_URL or POSTGRES_URL (and SESSION_SECRET) in Project Settings → Environment Variables, then redeploy."
    );
    process.exit(1);
  }
  console.warn(msg);
  process.exit(0);
}

function run(label, cmd, args) {
  console.log(`[prepare-build] ${label}…`);
  const res = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
  return res.status === 0;
}

const pushed = run("Applying database schema", "npx", ["drizzle-kit", "push", "--force"]);
const seeded = pushed && run("Provisioning initial data", "npx", ["tsx", "scripts/seed.ts"]);

if (!pushed || !seeded) {
  const msg = "[prepare-build] Database provisioning failed.";
  if (onVercel) {
    console.error(msg + " Failing the build (VERCEL environment).");
    process.exit(1);
  }
  console.warn(msg + " Continuing the build — run `npm run setup` manually.");
}

console.log("[prepare-build] Database is ready.");
