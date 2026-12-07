/**
 * SSRF protection for outbound monitoring requests.
 *
 * Blocks: non-http(s) schemes, localhost, private/loopback/link-local/CGNAT
 * networks (IPv4 + IPv6 + IPv4-mapped), cloud metadata endpoints and internal
 * hostnames. DNS results are validated on every hop, redirects are followed
 * manually and each hop is re-validated.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { request as httpsRequest, type RequestOptions } from "node:https";
import { request as httpRequest } from "node:http";

const BLOCKED_HOSTNAME_PATTERNS = [
  /^localhost$/i,
  /\.localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /\.lan$/i,
  /^metadata\.google\.internal$/i,
  /^metadata$/i,
];

const BLOCKED_PORTS = new Set([22, 23, 25, 445, 5432, 3306, 6379, 11211, 27017]);

export class SsrfError extends Error {}

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map(Number);
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

const PRIVATE_V4_RANGES: Array<[string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

function isPrivateV4(ip: string): boolean {
  const value = ipv4ToInt(ip);
  return PRIVATE_V4_RANGES.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (value & mask) === (ipv4ToInt(base) & mask);
  });
}

function isPrivateV6(ip: string): boolean {
  const lower = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (lower === "::" || lower === "::1") return true;
  if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) return true; // link-local fe80::/10
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // unique local fc00::/7
  if (lower.startsWith("ff")) return true; // multicast
  // IPv4-mapped / translated
  const mapped = lower.match(/^(?:::ffff:|::)(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateV4(mapped[1]);
  const dotted = lower.match(/ffff:([\d.]+)$/);
  if (dotted && isIP(dotted[1]) === 4) return isPrivateV4(dotted[1]);
  return false;
}

export function isPrivateIp(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return isPrivateV4(ip);
  if (version === 6) return isPrivateV6(ip);
  return true; // unknown → treat as unsafe
}

export async function assertSafeHostname(hostname: string): Promise<string[]> {
  const clean = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (BLOCKED_HOSTNAME_PATTERNS.some((p) => p.test(clean))) {
    throw new SsrfError(`Hostname "${hostname}" is not allowed.`);
  }
  if (isIP(clean)) {
    if (isPrivateIp(clean)) throw new SsrfError(`IP address "${clean}" is not allowed.`);
    return [clean];
  }
  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(clean, { all: true, verbatim: true });
  } catch {
    throw new SsrfError(`DNS resolution failed for "${hostname}".`);
  }
  if (addresses.length === 0) throw new SsrfError(`DNS resolution returned no addresses for "${hostname}".`);
  for (const { address } of addresses) {
    if (isPrivateIp(address)) {
      throw new SsrfError(`Hostname "${hostname}" resolves to a blocked address.`);
    }
  }
  return addresses.map((a) => a.address);
}

export function assertSafeUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new SsrfError("Invalid URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SsrfError("Only http and https URLs are allowed.");
  }
  if (url.username || url.password) {
    throw new SsrfError("URLs with embedded credentials are not allowed.");
  }
  if (BLOCKED_PORTS.has(Number(url.port))) {
    throw new SsrfError(`Port ${url.port} is not allowed.`);
  }
  return url;
}

export interface SafeFetchResult {
  ok: boolean;
  status: number | null;
  responseMs: number;
  error: string | null;
  finalUrl: string;
  dnsOk: boolean;
  headers: Record<string, string>;
}

interface HopResult {
  status: number;
  headers: Record<string, string>;
  responseMs: number;
}

async function requestOnce(url: URL, timeoutMs: number): Promise<HopResult> {
  await assertSafeHostname(url.hostname);
  const isHttps = url.protocol === "https:";
  const options: RequestOptions = {
    protocol: url.protocol,
    hostname: url.hostname,
    port: url.port || (isHttps ? 443 : 80),
    path: url.pathname + url.search,
    method: "GET",
    timeout: timeoutMs,
    rejectUnauthorized: true,
    headers: {
      "user-agent": "HomeRitm-Monitor/1.0",
      accept: "text/html,application/json,*/*",
    },
  };
  const started = Date.now();
  return new Promise<HopResult>((resolve, reject) => {
    const req = (isHttps ? httpsRequest : httpRequest)(options, (res) => {
      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(res.headers)) {
        if (typeof v === "string") headers[k] = v;
        else if (Array.isArray(v)) headers[k] = v.join(", ");
      }
      res.resume(); // discard body
      res.on("end", () => {
        resolve({ status: res.statusCode ?? 0, headers, responseMs: Date.now() - started });
      });
    });
    req.on("timeout", () => {
      req.destroy(new SsrfError("Request timed out."));
    });
    req.on("error", (err) => {
      reject(err instanceof SsrfError ? err : new SsrfError(err.message));
    });
    req.end();
  });
}

/**
 * SSRF-safe fetch used by the monitoring engine. Follows up to 3 redirects,
 * validating every hop against private address ranges.
 */
export async function safeFetch(
  rawUrl: string,
  opts: { timeoutMs?: number; expectedStatus?: number } = {}
): Promise<SafeFetchResult> {
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const started = Date.now();
  let current = assertSafeUrl(rawUrl);
  let dnsOk = false;
  try {
    for (let hop = 0; hop < 4; hop++) {
      const result = await requestOnce(current, timeoutMs);
      if (hop === 0) dnsOk = true;
      const location = result.headers["location"];
      if (location && [301, 302, 303, 307, 308].includes(result.status)) {
        current = assertSafeUrl(new URL(location, current).toString());
        continue;
      }
      const expected = opts.expectedStatus ?? 200;
      const ok = result.status === expected || (opts.expectedStatus == null && result.status >= 200 && result.status < 400);
      return {
        ok,
        status: result.status,
        responseMs: result.responseMs,
        error: ok ? null : `Unexpected status code ${result.status} (expected ${expected}).`,
        finalUrl: current.toString(),
        dnsOk,
        headers: result.headers,
      };
    }
    throw new SsrfError("Too many redirects.");
  } catch (err) {
    return {
      ok: false,
      status: null,
      responseMs: Date.now() - started,
      error: err instanceof SsrfError ? err.message : (err as Error).message,
      finalUrl: current.toString(),
      dnsOk,
      headers: {},
    };
  }
}
