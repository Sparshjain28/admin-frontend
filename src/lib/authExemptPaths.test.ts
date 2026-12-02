// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AUTH_EXEMPT_PATHS, isAuthExemptPath, api } from './api';

describe('FE-007 auth-exempt paths for public login routes including /ops-login', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('includes /ops-login in AUTH_EXEMPT_PATHS without exempting protected /ops routes', () => {
    expect(AUTH_EXEMPT_PATHS).toContain('/ops-login');
    expect(isAuthExemptPath('/ops-login')).toBe(true);
    expect(isAuthExemptPath('/login')).toBe(true);
    expect(isAuthExemptPath('/ops/dashboard')).toBe(false);
    expect(isAuthExemptPath('/ops/leads')).toBe(false);
  });

  it('rejects 401 on /ops-login with backend message instead of redirecting to /login', async () => {
    window.history.pushState({}, '', '/ops-login');
    localStorage.setItem('auth_token', 'existing-token');

    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: async () => ({ error: 'Invalid credentials' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.post('/auth/login', { phone: '9876543210', password: '0000' })).rejects.toMatchObject({
      message: 'Invalid credentials',
      status: 401,
    });

    expect(window.location.pathname).toBe('/ops-login');
    expect(localStorage.getItem('auth_token')).toBe('existing-token');
  });
});
