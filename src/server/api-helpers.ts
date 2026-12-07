import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ApiError } from "@/server/auth/guard";
import { DatabaseConfigError } from "@/server/db";

export function jsonOk<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function jsonError(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}

/** Central error mapping for API route handlers. */
export function handleApiError(err: unknown) {
  if (err instanceof ApiError) {
    return jsonError(err.message, err.status);
  }
  if (err instanceof DatabaseConfigError) {
    console.error("[api] database configuration error:", err.message);
    return jsonError(
      "The server has no database connection. Set the DATABASE_URL (or POSTGRES_URL) environment variable (and run the setup) on the server.",
      503
    );
  }
  if (err instanceof ZodError) {
    const first = err.issues[0];
    const message = first ? `${first.path.join(".") || "input"}: ${first.message}` : "Validation failed.";
    return jsonError(message, 422);
  }
  console.error("[api] unhandled error:", err);
  return jsonError("Internal server error.", 500);
}

/**
 * CSRF protection for state-changing requests: require the custom header
 * (enforced by the same-origin fetch client) and verify the Origin host.
 */
export async function assertMutationAllowed(req: Request) {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  const header = req.headers.get("x-ritm-client");
  if (header !== "1") {
    throw new ApiError(403, "Missing CSRF header.");
  }
  const origin = req.headers.get("origin");
  if (origin) {
    const appUrl = process.env.APP_URL;
    try {
      const originHost = new URL(origin).host;
      const reqHost = req.headers.get("host") ?? "";
      const appHost = appUrl ? new URL(appUrl).host : null;
      if (originHost !== reqHost && (!appHost || originHost !== appHost)) {
        throw new ApiError(403, "Cross-origin request rejected.");
      }
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(403, "Invalid origin.");
    }
  }
}

export function parseBody<T>(schema: { parse: (v: unknown) => T }, data: unknown): T {
  return schema.parse(data);
}
