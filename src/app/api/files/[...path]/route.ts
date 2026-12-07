import { createReadStream, existsSync, statSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext } from "@/server/auth/session";

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  zip: "application/zip",
  svg: "image/svg+xml",
};

/** Authenticated file delivery for avatars and attachments. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ ok: false, error: "Not authenticated." }, { status: 401 });

  const { path: parts } = await ctx.params;
  const rel = parts.join("/");
  const base = path.join(process.cwd(), "data", "uploads");
  const full = path.resolve(base, rel);
  if (!full.startsWith(base)) {
    return NextResponse.json({ ok: false, error: "Invalid path." }, { status: 400 });
  }
  if (!existsSync(full) || !statSync(full).isFile()) {
    return NextResponse.json({ ok: false, error: "File not found." }, { status: 404 });
  }
  const ext = path.extname(full).slice(1).toLowerCase();
  const stream = Readable.toWeb(createReadStream(full)) as ReadableStream;
  return new NextResponse(stream, {
    headers: {
      "content-type": MIME[ext] ?? "application/octet-stream",
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
      "content-disposition": `inline; filename="${path.basename(full)}"`,
    },
  });
}
