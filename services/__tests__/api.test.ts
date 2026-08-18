import { describe, it, expect, vi, afterEach } from 'vitest';
import { apiFetch, setTokenGetter, ApiError, NotSignedInError, DJANGO_URL } from '../api';

const jsonResponse = (status: number, body: unknown): Response =>
  new Response(body === undefined ? '' : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

afterEach(() => {
  vi.restoreAllMocks();
  setTokenGetter(null);
});

describe('apiFetch', () => {
  it('attaches bearer token from getter', async () => {
    setTokenGetter(async () => 't1');
    let captured: any = null;
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: any) => { captured = init; return jsonResponse(200, { ok: true }); }));
    await apiFetch('/api/auth/me/');
    expect(captured.headers.Authorization).toBe('Bearer t1');
  });

  it('retries once with skipCache on 401', async () => {
    const calls: Array<{ skipCache?: boolean }> = [];
    setTokenGetter(async (o) => { calls.push(o ?? {}); return 'tok'; });
    let n = 0;
    vi.stubGlobal('fetch', vi.fn(async () => { n += 1; return n === 1 ? jsonResponse(401, { detail: 'expired' }) : jsonResponse(200, { ok: true }); }));
    const res = await apiFetch<{ ok: boolean }>('/api/x/');
    expect(res.ok).toBe(true);
    expect(calls.length).toBe(2);
    expect(calls[1].skipCache).toBe(true);
  });

  it('throws ApiError with status and body on non-2xx', async () => {
    setTokenGetter(async () => 't');
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(403, { detail: 'x' })));
    await expect(apiFetch('/api/y/')).rejects.toMatchObject({ status: 403, body: { detail: 'x' } });
    await expect(apiFetch('/api/y/')).rejects.toBeInstanceOf(ApiError);
  });

  it('throws NotSignedInError when getter returns null (no network call)', async () => {
    setTokenGetter(async () => null);
    const fetchMock = vi.fn(async () => jsonResponse(200, {}));
    vi.stubGlobal('fetch', fetchMock);
    await expect(apiFetch('/api/z/')).rejects.toBeInstanceOf(NotSignedInError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('strips trailing slash from base URL (no //api)', async () => {
    setTokenGetter(async () => 't');
    expect(DJANGO_URL.endsWith('/')).toBe(false);
    let url = '';
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { url = u; return jsonResponse(200, {}); }));
    await apiFetch('/api/auth/me/');
    expect(url).toBe(`${DJANGO_URL}/api/auth/me/`);
    expect(url).not.toContain('//api');
  });
});
