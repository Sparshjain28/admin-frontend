// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// Answers by URL: the write, then /api/auth/csrf (token + the session's user), then the retried write.
const server = (sessionUserId: number | null, writes: Response[]) =>
  vi.fn<typeof fetch>(async (input) => {
    const url = String(input);
    if (url === '/api/auth/csrf') {
      return sessionUserId == null ? json(401, { code: 'NO_TOKEN' }) : json(200, { csrfToken: 'fresh-token', userId: sessionUserId });
    }
    return writes.shift() ?? json(500, {});
  });

const writesTo = (send: ReturnType<typeof vi.fn>, path: string) =>
  send.mock.calls.filter(([url]) => String(url) === path);

describe('stale CSRF token after the session was re-issued', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_WEB_COOKIE_AUTH_ENABLED', 'true');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('same user: adopts the current token and retries the save once', async () => {
    const { createCookiePortalFetch, setWebCsrfToken } = await import('./api');
    const send = server(7, [json(403, { code: 'CSRF_TOKEN_INVALID' }), json(200, { ok: true })]);
    setWebCsrfToken('stale-token', 7);

    const res = await createCookiePortalFetch(send)('/api/users/9', { method: 'PUT', body: '{"full_name":"A"}' });

    expect(res.status).toBe(200);
    const writes = writesTo(send, '/api/users/9');
    expect(writes).toHaveLength(2);
    expect(new Headers(writes[0][1]?.headers).get('X-Finonest-CSRF-Token')).toBe('stale-token');
    expect(new Headers(writes[1][1]?.headers).get('X-Finonest-CSRF-Token')).toBe('fresh-token');
    expect(writes[1][1]?.body).toBe('{"full_name":"A"}');
  });

  it('another user now owns the session: never retried, original 403 returned', async () => {
    const { createCookiePortalFetch, setWebCsrfToken } = await import('./api');
    const send = server(8, [json(403, { code: 'CSRF_TOKEN_INVALID' })]);
    setWebCsrfToken('stale-token', 7);

    const res = await createCookiePortalFetch(send)('/api/users/9', { method: 'PUT', body: '{}' });

    expect(res.status).toBe(403);
    expect(writesTo(send, '/api/users/9')).toHaveLength(1);
  });

  it('no session, other 403s, unknown user or GETs: never retried', async () => {
    const { createCookiePortalFetch, setWebCsrfToken } = await import('./api');
    setWebCsrfToken('stale-token', 7);
    const loggedOut = server(null, [json(403, { code: 'CSRF_TOKEN_INVALID' })]);
    expect((await createCookiePortalFetch(loggedOut)('/api/users/9', { method: 'PUT', body: '{}' })).status).toBe(403);
    expect(writesTo(loggedOut, '/api/users/9')).toHaveLength(1);

    const forbidden = server(7, [json(403, { error: 'Forbidden' })]);
    expect((await createCookiePortalFetch(forbidden)('/api/users/9', { method: 'PUT', body: '{}' })).status).toBe(403);
    expect(forbidden).toHaveBeenCalledTimes(1);

    setWebCsrfToken('stale-token'); // token without a known user
    vi.resetModules();
    const fresh = await import('./api');
    fresh.setWebCsrfToken('stale-token');
    const unknownUser = server(7, [json(403, { code: 'CSRF_TOKEN_INVALID' })]);
    expect((await fresh.createCookiePortalFetch(unknownUser)('/api/users/9', { method: 'PUT', body: '{}' })).status).toBe(403);
    expect(writesTo(unknownUser, '/api/users/9')).toHaveLength(1);

    const read = server(7, [json(403, { code: 'CSRF_TOKEN_INVALID' })]);
    await createCookiePortalFetch(read)('/api/users');
    expect(read).toHaveBeenCalledTimes(1);
  });
});
