import { Capacitor } from '@capacitor/core';
import type { PortalType } from '@/utils/portalConfig';
import { forgetTypedLeads } from '@/lib/unsavedLead';

export const WEB_COOKIE_AUTH_ENABLED = import.meta.env.VITE_WEB_COOKIE_AUTH_ENABLED === 'true' &&
  typeof window !== 'undefined' &&
  (window.location.protocol === 'https:' || window.location.protocol === 'http:') &&
  !Capacitor.isNativePlatform();

function enforceHttpsApiUrl(rawUrl: string): string {
  const cleaned = rawUrl.trim().replace(/\/$/, '');
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost');
    if (!isLocalHost && /^http:\/\//i.test(cleaned)) {
      return cleaned.replace(/^http:\/\//i, 'https://');
    }
  }
  return cleaned;
}

const explicitBase = import.meta.env.VITE_API_BASE_URL?.trim();
const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
const isRelativeApiPath = Boolean(configuredApiUrl && configuredApiUrl.startsWith('/'));

export const LEGACY_API_BASE_URL = enforceHttpsApiUrl(
  explicitBase ||
  (isRelativeApiPath
    ? ''
    : configuredApiUrl?.replace(/\/api\/?$/, '') ||
    (typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname.endsWith('.localhost'))
      ? 'http://localhost:5000'
      : 'https://staging-api.finonest.org'))
);
export const API_BASE_URL = WEB_COOKIE_AUTH_ENABLED ? '' : LEGACY_API_BASE_URL;
export const API_URL = WEB_COOKIE_AUTH_ENABLED ? '/api' : enforceHttpsApiUrl(
  configuredApiUrl || `${API_BASE_URL}/api`
);

export function resolvePortalUploadUrl(value: string): string {
  if (!WEB_COOKIE_AUTH_ENABLED || !/^https?:\/\//i.test(value)) return value;
  try {
    const origin = window.location.origin;
    const url = new URL(value);
    const legacyOrigin = LEGACY_API_BASE_URL ? new URL(LEGACY_API_BASE_URL, origin).origin : origin;
    if (!url.username && !url.password && (url.origin === origin || url.origin === legacyOrigin) &&
      /^\/(?:api\/)?uploads(?:\/|$)/i.test(url.pathname)) {
      return url.pathname + url.search + url.hash;
    }
  } catch {
    // Leave unrecognized URLs for the caller's existing validation.
  }
  return value;
}

export function resolveImageUrl(url: string | null | undefined): string | undefined {
  if (!url || url === 'null') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return resolvePortalUploadUrl(trimmed);
  const path = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${API_BASE_URL}${path}`;
}

function readStoredAuthToken(): string | null {
  try {
    return typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  } catch {
    return null;
  }
}

export function getAuthToken(): string | null {
  return WEB_COOKIE_AUTH_ENABLED ? null : readStoredAuthToken();
}

function readLegacyAuthCookie(): string | null {
  try {
    const match = typeof document !== 'undefined' && document.cookie.match(/(?:^|;\s*)auth_token=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

export function getLegacyTransitionCredentials() {
  return WEB_COOKIE_AUTH_ENABLED
    ? { token: readStoredAuthToken(), cookie: readLegacyAuthCookie() }
    : { token: null, cookie: null };
}

export function clearConfirmedLegacyAuth(previous: ReturnType<typeof getLegacyTransitionCredentials>) {
  if (!WEB_COOKIE_AUTH_ENABLED) return;
  try {
    // Another tab may have changed the legacy session during bootstrap.
    if (localStorage.getItem('auth_token') !== previous.token) return;
    localStorage.removeItem('auth_token');
    localStorage.removeItem('cached_user');
    localStorage.removeItem('cached_permissions');
    if (previous.cookie && readLegacyAuthCookie() === previous.cookie) {
      document.cookie = 'auth_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
    }
  } catch {
    // A browser that blocks legacy storage can still use the confirmed cookie.
  }
}

export function getAuthHeaders(legacyKey: 'auth_token' | 'token' = 'auth_token'): Record<string, string> {
  let token = getAuthToken();
  if (!WEB_COOKIE_AUTH_ENABLED && legacyKey === 'token') {
    try { token = localStorage.getItem(legacyKey); } catch { token = null; }
  }
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function getLegacySettingsAuthHeaders(): Record<string, string> {
  if (WEB_COOKIE_AUTH_ENABLED) return {};
  const token = readLegacyAuthCookie();
  return token ? { Authorization: `Bearer ${token}` } : getAuthHeaders();
}

const SESSION_DRAFT_KEYS = [
  'loan_draft_data',
  'reapply_loan_data',
  'current_draft_id',
  'unsaved_lead_new',
  'unsaved_lead_used',
  'add_lead_opened',
];

export function sanitizeCachedUser<T extends Record<string, any> | null | undefined>(user: T) {
  if (!user) return null;
  return {
    id: user.id,
    user_id: user.user_id,
    name: user.name || user.full_name,
    full_name: user.full_name || user.name,
    role: user.role,
    // Dual role (no secrets): lets the menu offer the role switch after a reload.
    primary_role: user.primary_role,
    available_roles: Array.isArray(user.available_roles) ? user.available_roles.map(String) : undefined,
    status: user.status,
    branch_id: user.branch_id,
    reporting_to: user.reporting_to,
    dsa_id: user.dsa_id,
    photo_path: user.photo_path ?? null,
    must_change_mpin: user.must_change_mpin === true,
  };
}

export const AUTH_EXEMPT_PATHS = [
  '/login',
  '/ops-login',
  '/signup',
  '/sso',
  '/forgot-mpin',
  '/set-permanent-mpin',
  '/join/',
  '/download-documents/',
  '/account-deletion',
];

export function isAuthExemptPath(pathname: string): boolean {
  return AUTH_EXEMPT_PATHS.some((p) => pathname.startsWith(p));
}

let isRedirectingToLogin = false;
let webCsrfToken: string | null = null;

// The user the in-memory CSRF token was issued for, so a re-issued session is only adopted for the same user.
let webSessionUserId: string | null = null;

export function setWebCsrfToken(token: string | null, userId?: string | number | null) {
  webCsrfToken = token;
  if (token === null) webSessionUserId = null;
  else if (userId !== undefined) webSessionUserId = userId == null ? null : String(userId);
}

const separateCredentialPath = /^\/api\/(?:third-party|customer-portal|ai-calling|ai-agent|webhooks|website-sync|rto\/bot|v1\/public)(?:\/|$)/i;
const publicAuthPath = /^\/api\/auth\/(?:login|signup|exchange-sso-ticket|forgot-mpin|reset-mpin|send-mobile-otp|verify-mobile-otp|check-user|dsa-signup\/check|reactivation-requests)\/?$/i;
const browserSafeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

function prepareCookiePortalRequest(input: RequestInfo | URL, init?: RequestInit): RequestInit | undefined {
  if (!WEB_COOKIE_AUTH_ENABLED) return init;
  const request = input instanceof Request ? input : undefined;
  const credentials = init?.credentials ?? request?.credentials;
  if (credentials === 'omit') return init;
  let url: URL;
  try { url = new URL(request?.url ?? String(input), window.location.href); } catch { return init; }
  if (url.origin !== window.location.origin ||
    !/^\/(?:api|uploads)(?:\/|$)/i.test(url.pathname) ||
    separateCredentialPath.test(url.pathname)) return init;

  const headers = new Headers(init?.headers ?? request?.headers);
  if (headers.has('Authorization') || headers.has('X-API-Key')) return init;

  const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
  const protectedGet = /^\/api\/link-loan\/auto-check\/[^/]+\/?$/i.test(url.pathname);
  const needsCsrf = !publicAuthPath.test(url.pathname) && (!browserSafeMethods.has(method) || protectedGet);
  if (needsCsrf && webCsrfToken) headers.set('X-Finonest-CSRF-Token', webCsrfToken);
  return {
    ...init,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
    ...(needsCsrf && webCsrfToken ? { redirect: 'error' } : {}),
  };
}

// Direct callers keep their Response and parsing behavior. Only the portal's
// own requests receive the in-memory CSRF token.
// A session can be re-issued (login in another tab, MPIN set, phone change); the in-memory CSRF token
// then belongs to the old session and every save fails with CSRF_TOKEN_INVALID. On that answer, read the
// current session; only if it is still the SAME user, adopt its token and retry the request once.
// If another user now owns the cookie (e.g. a different login in another tab) nothing is retried,
// so this tab can never save one user's edit under another user's session.
let csrfRefresh: Promise<boolean> | null = null;

function refreshWebCsrfToken(send: typeof fetch): Promise<boolean> {
  if (webSessionUserId === null) return Promise.resolve(false); // can't confirm the user: never retry
  if (!csrfRefresh) {
    // One answer carries both the token and the user it belongs to, so they always come from the same session.
    csrfRefresh = send('/api/auth/csrf', prepareCookiePortalRequest('/api/auth/csrf', { method: 'GET' }))
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null)
      .then((csrf) => {
        const sameUser = webSessionUserId !== null && csrf?.userId != null && String(csrf.userId) === webSessionUserId;
        if (!sameUser || typeof csrf?.csrfToken !== 'string' || !csrf.csrfToken) return false;
        setWebCsrfToken(csrf.csrfToken);
        return true;
      })
      .finally(() => { csrfRefresh = null; });
  }
  return csrfRefresh;
}

const canResend = (input: RequestInfo | URL, init?: RequestInit) =>
  !(input instanceof Request) && !(typeof ReadableStream !== 'undefined' && init?.body instanceof ReadableStream);

export function createCookiePortalFetch(send: typeof fetch): typeof fetch {
  return async (input, init) => {
    const prepared = prepareCookiePortalRequest(input, init);
    const response = await send(input, prepared);
    const sentCsrf = new Headers(prepared?.headers).has('X-Finonest-CSRF-Token');
    if (response.status !== 403 || !sentCsrf || !canResend(input, init)) return response;
    const code = await response.clone().json().then((b) => b?.code).catch(() => null);
    if (code !== 'CSRF_TOKEN_INVALID' || !(await refreshWebCsrfToken(send))) return response;
    return send(input, prepareCookiePortalRequest(input, init));
  };
}

export function clearAuthStorage(options?: { redirectOnUnauthorized?: boolean }) {
  if (options?.redirectOnUnauthorized && typeof window !== 'undefined') {
    if (
      isRedirectingToLogin ||
      isAuthExemptPath(window.location.pathname)
    ) {
      return;
    }
  }
  authToken = null;
  setWebCsrfToken(null);
  forgetTypedLeads();
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('cached_user');
      localStorage.removeItem('cached_permissions');
      if (!WEB_COOKIE_AUTH_ENABLED) localStorage.removeItem('customer_token');
      document.cookie = 'auth_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
      for (const key of SESSION_DRAFT_KEYS) {
        sessionStorage.removeItem(key);
      }
      if (options?.redirectOnUnauthorized) {
        isRedirectingToLogin = true;
        window.location.href = '/login';
      }
    }
  } catch {
    // Ignore storage errors
  }
}

let authToken: string | null = getAuthToken();

type ApiOptions = RequestInit & { redirectOnUnauthorized?: boolean; anonymous?: boolean };
const webTransportHeaders = WEB_COOKIE_AUTH_ENABLED ? { 'X-Finonest-Auth-Transport': 'cookie' } : undefined;

export const api = {
  setToken(token: string | null) {
    if (WEB_COOKIE_AUTH_ENABLED) return;
    authToken = token;
    try {
      if (typeof window !== 'undefined') {
        if (token) {
          localStorage.setItem('auth_token', token);
        } else {
          localStorage.removeItem('auth_token');
        }
      }
    } catch (error) {
      console.error('Failed to update localStorage:', error);
    }
  },

  async request(endpoint: string, { redirectOnUnauthorized = true, anonymous = false, ...options }: ApiOptions = {}) {
    const headers = new Headers(options.headers);
    if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
    if (anonymous) {
      headers.delete('Authorization');
      headers.delete('X-Finonest-CSRF-Token');
    } else if (!WEB_COOKIE_AUTH_ENABLED && authToken) {
      headers.set('Authorization', `Bearer ${authToken}`);
    }

    const url = `${API_URL}${endpoint}`;
    const response = await fetch(url, prepareCookiePortalRequest(url, {
      ...options,
      headers,
      ...(anonymous ? { credentials: 'omit' as const } : {}),
    }));

    if (!response.ok) {
      if (response.status === 401 && redirectOnUnauthorized) {
        // /sso is exempt alongside /login and /signup: a 401 there is a bad
        // one-time ticket, not a dead session. SSOCallback renders its own
        // error, so swallowing the rejection here would leave it stuck on
        // the spinner and would clear a token that is still valid.
        if (
          typeof window !== 'undefined' &&
          !isAuthExemptPath(window.location.pathname)
        ) {
          clearAuthStorage({ redirectOnUnauthorized: true });
        }
      }
      const error = await response.json().catch(() => ({ error: response.statusText }));
      const apiError: any = new Error(error.message || error.error || 'API Error');
      apiError.status = response.status;
      apiError.code = error.code;
      // The whole error body, for callers that need more than the message (e.g. a flag that offers a next step).
      apiError.data = error;
      throw apiError;
    }

    return response.json();
  },

  get(endpoint: string) {
    return this.request(endpoint, { method: 'GET' });
  },

  post(endpoint: string, data: any, options?: Pick<ApiOptions, 'anonymous' | 'redirectOnUnauthorized'>) {
    return this.request(endpoint, {
      ...options,
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  put(endpoint: string, data: any) {
    return this.request(endpoint, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  delete(endpoint: string) {
    return this.request(endpoint, { method: 'DELETE' });
  },

  patch(endpoint: string, data: any) {
    return this.request(endpoint, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },
};

// Auth API
export const authAPI = {
  login: (phone: string, password: string, portal?: PortalType, signal?: AbortSignal) =>
    api.request('/auth/login', {
      method: 'POST',
      headers: webTransportHeaders,
      body: JSON.stringify({ phone, password, portal }),
      redirectOnUnauthorized: !WEB_COOKIE_AUTH_ENABLED,
      signal,
    }),
  signup: (name: string, phone: string, password: string, additionalData?: any) =>
    api.request('/auth/signup', {
      method: 'POST',
      headers: webTransportHeaders,
      body: JSON.stringify({ name, phone, password, ...additionalData }),
      anonymous: WEB_COOKIE_AUTH_ENABLED,
    }),
  getProfile: () => api.get('/auth/profile'),
  getCookieSession: (signal: AbortSignal) => Promise.all(
    ['/auth/profile', '/permissions', '/auth/csrf'].map((endpoint) =>
      api.request(endpoint, { method: 'GET', signal, redirectOnUnauthorized: false })
    )
  ),
  transitionWebSession: (token: string, portal: PortalType, signal: AbortSignal) => {
    if (!WEB_COOKIE_AUTH_ENABLED) throw new Error('Web session transition is unavailable.');
    return api.request('/auth/transition-web-session', {
      method: 'POST',
      headers: { ...webTransportHeaders, Authorization: `Bearer ${token}` },
      body: JSON.stringify({ portal }),
      credentials: 'same-origin',
      mode: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      redirectOnUnauthorized: false,
      signal,
    });
  },
  logout: (signal?: AbortSignal) => api.request('/auth/logout', {
    method: 'POST',
    body: '{}',
    redirectOnUnauthorized: !WEB_COOKIE_AUTH_ENABLED,
    signal,
  }),
  exchangeSsoTicket: (ticket: string, portal?: PortalType, signal?: AbortSignal) =>
    api.request('/auth/exchange-sso-ticket', {
      method: 'POST',
      headers: webTransportHeaders,
      body: JSON.stringify(WEB_COOKIE_AUTH_ENABLED ? { ticket, portal } : { ticket }),
      redirectOnUnauthorized: false,
      signal,
    }),
  sendMobileOtp: (phone: string) => api.request('/auth/send-mobile-otp', {
    method: 'POST', headers: webTransportHeaders, body: JSON.stringify({ phone }),
    anonymous: true, redirectOnUnauthorized: false,
  }),
  verifyMobileOtp: (phone: string, otp: string, signupKyc = false) => api.request('/auth/verify-mobile-otp', {
    method: 'POST', headers: webTransportHeaders,
    body: JSON.stringify({ phone, otp, ...(signupKyc ? { signup_kyc: true } : {}) }),
    anonymous: true, redirectOnUnauthorized: false,
  }),
  uploadSignupKycPhoto: (kind: 'pan' | 'aadhaar', proof: string, photo: File, signal: AbortSignal) => {
    const body = new FormData();
    body.append('photo', photo);
    return api.request(`/auth/signup/kyc-uploads/${kind}`, {
      method: 'POST', body, headers: { 'X-Finonest-Signup-KYC-Proof': proof },
      signal, anonymous: true, redirectOnUnauthorized: false,
    });
  },
  changeLoginPhone: (phone: string, proof: string, currentMpin: string, signal?: AbortSignal) =>
    api.request('/auth/profile/phone', {
      method: 'PUT', body: JSON.stringify({ phone, otp_proof: proof, currentMpin }),
      signal, redirectOnUnauthorized: false,
    }),
  requestMpinReset: (phone: string) => api.request('/auth/forgot-mpin', {
    method: 'POST', body: JSON.stringify({ phone }), anonymous: true, redirectOnUnauthorized: false,
  }),
  resetMpin: (phone: string, otp: string, newMpin: string) => api.request('/auth/reset-mpin', {
    method: 'POST', body: JSON.stringify({ phone, otp, newMpin }), anonymous: true, redirectOnUnauthorized: false,
  }),
  setPermanentMpin: (newMpin: string, signal: AbortSignal) => api.request('/auth/set-permanent-mpin', {
    method: 'POST', body: JSON.stringify({ newMpin }), signal, redirectOnUnauthorized: false,
  }),
};

// Integrations API
export const integrationsAPI = {
  getInventory: () => api.get('/integrations/inventory'),
};

// Legacy supabase compatibility
export const supabase = {
  auth: {
    signInWithPassword: async ({ phone, password }: { phone: string; password: string }) => {
      try {
        const data = await authAPI.login(phone, password);
        if (data.token) {
          api.setToken(data.token);
        }
        return { data: { user: data.user }, error: null };
      } catch (error: any) {
        return { data: { user: null }, error: { message: error.message } };
      }
    },
    signUp: async ({ phone, password, options }: any) => {
      try {
        await authAPI.signup(options?.data?.full_name || 'User', phone, password);
        return { error: null };
      } catch (error: any) {
        return { error: { message: error.message } };
      }
    },
    signOut: async () => {
      clearAuthStorage();
      return {};
    },
    getSession: async () => {
      const hasSession = WEB_COOKIE_AUTH_ENABLED ? Boolean(webCsrfToken) : Boolean(authToken);
      return { data: { session: hasSession ? { user: {} } : null } };
    },
    onAuthStateChange: (callback: any) => {
      return { data: { subscription: { unsubscribe: () => { } } } };
    },
  },
};

export default api;
