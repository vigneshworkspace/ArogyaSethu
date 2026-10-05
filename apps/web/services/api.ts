// Thin fetch wrapper for the Django REST backend.
//
// - Base URL from VITE_API_URL, defaulting to the local dev backend.
// - Attaches `Authorization: Bearer <clerk-token>` for authenticated calls.
//   The bearer is obtained from a registered async token getter (Clerk's
//   session token) — see setTokenGetter / <ApiTokenBridge/>. No tokens are
//   persisted client-side; Clerk owns the session.
// - Sends JSON by default; passes FormData through untouched (so the browser
//   sets the multipart boundary) for credential file uploads.
// - On 401 we surface an ApiError; Clerk will re-prompt for authentication.
//
// The server speaks camelCase on the wire (djangorestframework-camel-case),
// so request/response bodies use camelCase keys throughout.

const API_BASE: string =
  (import.meta as any).env?.VITE_API_URL ?? 'http://localhost:8000/api';

// Async token getter registered by <ApiTokenBridge/> (Clerk's getToken). Until
// it is registered, authenticated calls send no bearer — the backend's Clerk
// auth treats a missing header as anonymous (AllowAny routes still work).
type TokenGetter = () => Promise<string | null>;
let tokenGetter: TokenGetter | null = null;

export function setTokenGetter(fn: TokenGetter | null): void {
  tokenGetter = fn;
}

// Resolve the current Clerk session token (or null) via the registered getter.
// Screens that talk to a backend directly (rather than through apiFetch) use
// this instead of reading a stale localStorage token — Clerk owns the session.
export async function getAuthToken(): Promise<string | null> {
  if (!tokenGetter) return null;
  try {
    return await tokenGetter();
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  status: number;
  data: unknown;
  constructor(status: number, data: unknown, message?: string) {
    super(message || `Request failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export interface ApiFetchOptions {
  method?: string;
  // Plain object → JSON body; FormData → multipart (content-type auto).
  body?: unknown;
  // Attach the bearer token (default true). Set false for public calls.
  auth?: boolean;
  headers?: Record<string, string>;
}

async function parse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    throw new ApiError(res.status, data);
  }
  return data as T;
}

export async function apiFetch<T = unknown>(
  path: string,
  opts: ApiFetchOptions = {},
): Promise<T> {
  const { method = 'GET', body, auth = true, headers = {} } = opts;

  const isForm =
    typeof FormData !== 'undefined' && body instanceof FormData;

  // Resolve the Clerk session token (plain getToken(), no JWT template).
  let access: string | null = null;
  if (auth && tokenGetter) {
    try {
      access = await tokenGetter();
    } catch {
      access = null;
    }
  }

  const h: Record<string, string> = { Accept: 'application/json', ...headers };
  let payload: BodyInit | undefined;
  if (body !== undefined && body !== null) {
    if (isForm) {
      payload = body as FormData; // browser sets multipart boundary
    } else {
      h['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
  }
  if (auth && access) h['Authorization'] = `Bearer ${access}`;

  const res = await fetch(`${API_BASE}${path}`, { method, headers: h, body: payload });
  return parse<T>(res);
}

export { API_BASE };
