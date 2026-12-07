import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

export const RP_NAME = "Home Ritm";
const CHALLENGE_COOKIE = "ritm_wa_challenge";

/** Relying-party config derived from the incoming request (works on Vercel + localhost). */
export function getRpConfig(req: NextRequest | Request): { rpID: string; origin: string } {
  const headers = req.headers;
  const host =
    headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    headers.get("host") ||
    "localhost";
  const hostname = host.split(":")[0];
  const proto = headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || (hostname === "localhost" ? "http" : "https");
  return { rpID: hostname, origin: `${proto}://${host}` };
}

export async function setChallenge(challenge: string): Promise<void> {
  const store = await cookies();
  store.set(CHALLENGE_COOKIE, challenge, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
}

export async function takeChallenge(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(CHALLENGE_COOKIE)?.value ?? null;
  if (value) store.delete(CHALLENGE_COOKIE);
  return value;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(Buffer.from(value, "base64url")) as Uint8Array<ArrayBuffer>;
}
