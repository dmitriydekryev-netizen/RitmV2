import { NextResponse, type NextRequest } from "next/server";
import { handleApiError, assertMutationAllowed, jsonOk } from "@/server/api-helpers";
import { requireUser, requireModule, type AccessModule, ApiError } from "@/server/auth/guard";
import { getClientMeta, type AuthContext } from "@/server/auth/session";
import { kickBackgroundChecks } from "@/server/monitoring/kick";

export interface ApiContext extends AuthContext {
  req: NextRequest;
  ip: string;
  userAgent: string;
}

type Handler = (
  ctx: ApiContext,
  params: Record<string, string>
) => Promise<NextResponse | Response> | NextResponse | Response;

interface Options {
  /** Skip authentication (login, invite acceptance). */
  public?: boolean;
  /** Module + level required to access the endpoint. */
  module?: AccessModule;
  level?: "view" | "manage";
  /** Skip CSRF header check (rarely needed — mutations always checked). */
  skipCsrf?: boolean;
}

/**
 * Wraps an API route handler with CSRF protection, authentication,
 * module permission checks and unified error handling.
 */
export function createHandler(options: Options, handler: Handler) {
  return async (
    req: NextRequest,
    routeCtx: { params: Promise<Record<string, string>> }
  ) => {
    try {
      kickBackgroundChecks();
      if (!options.skipCsrf) await assertMutationAllowed(req);

      let params: Record<string, string> = {};
      try {
        const raw = routeCtx?.params;
        params = raw ? ((await raw) ?? {}) : {};
      } catch {
        params = {};
      }

      if (options.public) {
        const meta = await getClientMeta();
        return await handler(
          { req, ip: meta.ip, userAgent: meta.userAgent, user: null as never, sessionId: "" },
          params
        );
      }

      const ctx = options.module
        ? await requireModule(options.module, options.level ?? "view")
        : await requireUser();
      const meta = await getClientMeta();
      return await handler({ ...ctx, req, ip: meta.ip, userAgent: meta.userAgent }, params);
    } catch (err) {
      return handleApiError(err);
    }
  };
}

export { jsonOk, ApiError };
