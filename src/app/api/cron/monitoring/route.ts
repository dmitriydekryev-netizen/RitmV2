import { NextResponse } from "next/server";
import { runDueChecks, runDeadlineChecks } from "@/server/monitoring/scheduler";

/**
 * Vercel Cron endpoint — drives site monitoring and deadline notifications
 * on serverless deployments where long-lived schedulers are not possible.
 *
 * Vercel automatically sends `Authorization: Bearer ${CRON_SECRET}` for cron
 * invocations. Configure CRON_SECRET in the project environment and the
 * schedule in vercel.json.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");

  if (!secret) {
    return NextResponse.json(
      {
        ok: false,
        error: "CRON_SECRET is not configured on the server. Set it in the environment to enable scheduled monitoring.",
      },
      { status: 403 }
    );
  }
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  await runDueChecks();
  await runDeadlineChecks();
  return NextResponse.json({ ok: true, data: { ranAt: new Date().toISOString() } });
}
