import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://ritm:ritm_dev_password@127.0.0.1:5433/home_ritm",
  },
  verbose: true,
  strict: true,
});
