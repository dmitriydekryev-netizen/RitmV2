/**
 * Typed fetch client for Home Ritm API routes.
 * Adds the CSRF header required by all state-changing requests.
 */

export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export class ApiRequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { "x-ritm-client": "1" };
  if (body !== undefined) headers["content-type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiRequestError("Network error — the server is unreachable.", 0);
  }
  let payload: ApiResult<T> & { error?: string };
  try {
    payload = await res.json();
  } catch {
    throw new ApiRequestError(`Unexpected server response (${res.status}).`, res.status);
  }
  if (!res.ok || payload.ok === false) {
    throw new ApiRequestError(payload.error ?? `Request failed (${res.status}).`, res.status);
  }
  return payload.data as T;
}

export const api = {
  get: <T>(url: string) => request<T>("GET", url),
  post: <T>(url: string, body?: unknown) => request<T>("POST", url, body ?? {}),
  patch: <T>(url: string, body?: unknown) => request<T>("PATCH", url, body ?? {}),
  put: <T>(url: string, body?: unknown) => request<T>("PUT", url, body ?? {}),
  delete: <T>(url: string, body?: unknown) => request<T>("DELETE", url, body ?? {}),
};
