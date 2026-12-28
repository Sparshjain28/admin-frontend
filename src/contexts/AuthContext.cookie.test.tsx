// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mode = vi.hoisted(() => ({
  portal: "admin" as "admin" | "sales" | "ops",
  native: false,
}));

vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => mode.native } }));
vi.mock("sonner", () => ({ Toaster: () => null, toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/utils/ssoRedirect", async (original) => ({
  ...await original<typeof import("@/utils/ssoRedirect")>(),
  replaceSsoLocation: vi.fn((path: string) => window.history.replaceState({}, "", path)),
}));
vi.mock("@/utils/portalConfig", async (original) => {
  const actual = await original<typeof import("@/utils/portalConfig")>();
  return {
    ...actual,
    getCurrentPortal: () => mode.portal,
    isRoleAllowedOnCurrentPortal: (role?: string) => actual.PORTALS[mode.portal].allowedRoles.includes(role || ""),
  };
});
vi.mock("@/pages/dsa/DsaFileViewerHost", () => ({ DsaFileViewerHost: () => null }));
vi.mock("@/components/DashboardLayout", () => ({ default: ({ children }: React.PropsWithChildren) => <>{children}</> }));
vi.mock("@/pages/category/LoanSelection", () => ({ default: () => null }));
vi.mock("@/hooks/useScreenshotProtection", () => ({ useScreenshotProtection: () => {} }));
vi.mock("@/pages/Dashboard", () => ({ default: () => <h1>Dashboard fixture</h1> }));
vi.mock("@/pages/Loans", () => ({ default: () => <h1>Protected loans fixture</h1> }));
vi.mock("@/pages/OperationsDashboard", () => ({ default: () => <h1>Operations dashboard fixture</h1> }));
vi.mock("@/pages/LoanOperationsDashboard", () => ({ default: () => <h1>Loan operations fixture</h1> }));
vi.mock("@/pages/AccountantDashboard", () => ({ default: () => <h1>Accountant dashboard fixture</h1> }));
vi.mock("@/pages/DownloadDocuments", () => ({ default: () => <h1>Signed document fixture</h1> }));
const user = (role = "admin") => ({ id: 15, name: "Fixture", phone: "0000000000", role });
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const csrfToken = "fixture-csrf-proof";

function mockServer({
  role = "admin", signedIn = true, loginToken = "", mustChangeMpin = false,
  ssoStatus = 200, applySsoCookie = true, ssoToken = "",
  missingSessionCode = "TOKEN_EXPIRED", transitionUserId = user().id,
  beforeTransition = async () => {},
}: {
  role?: string; signedIn?: boolean; loginToken?: string; mustChangeMpin?: boolean;
  ssoStatus?: number; applySsoCookie?: boolean; ssoToken?: string;
  missingSessionCode?: string; transitionUserId?: number; beforeTransition?: () => Promise<void>;
} = {}) {
  let sessionCsrf = csrfToken;
  const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    switch (url) {
      case "/api/auth/login":
        signedIn = true;
        return response({ user: user(role), ...(loginToken && { token: loginToken }) });
      case "/api/auth/exchange-sso-ticket":
        if (ssoStatus !== 200) return response({ error: "Invalid or already used SSO ticket" }, ssoStatus);
        signedIn = applySsoCookie;
        return response({ user: user(role), ...(ssoToken && { token: ssoToken }) });
      case "/api/auth/transition-web-session":
        await beforeTransition();
        if (signedIn) return response({ code: "WEB_SESSION_ALREADY_PRESENT" }, 409);
        signedIn = true;
        return response({ userId: transitionUserId });
      case "/api/auth/profile":
        return signedIn ? response({ ...user(role), must_change_mpin: mustChangeMpin }) : response({ code: missingSessionCode, error: "Expired" }, 401);
      case "/api/permissions":
        return signedIn ? response({ userId: user().id, role, permissions: { loans: true } }) : response({ error: "Unauthorized" }, 401);
      case "/api/auth/csrf":
        return signedIn ? response({ csrfToken: sessionCsrf }) : response({ error: "Unauthorized" }, 401);
      case "/api/auth/set-permanent-mpin":
        if (!signedIn || !mustChangeMpin) return response({ error: "Setup session required" }, 401);
        if (new Headers(options?.headers).get("X-Finonest-CSRF-Token") !== sessionCsrf) {
          return response({ error: "CSRF token required" }, 403);
        }
        mustChangeMpin = false;
        sessionCsrf = "fixture-rotated-csrf";
        return response({ success: true });
      case "/api/auth/forgot-mpin":
        return response({ success: true, message: "If this mobile number is registered, an OTP has been sent." });
      case "/api/auth/reset-mpin":
        return response({ success: true });
      case "/api/auth/verify-mobile-otp":
        return response({ success: true, otp_proof: "fixture-otp-proof" });
      case "/api/auth/logout":
        expect(new Headers(options?.headers).get("X-Finonest-CSRF-Token")).toBe(csrfToken);
        signedIn = false;
        return response({ success: true });
      case "/api/fixture-write":
        return response({ success: true });
      default:
        throw new Error(`Unexpected request ${url}`);
    }
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function mountApp(path: string, strict = false) {
  window.history.replaceState({}, "", path);
  const { default: App } = await import("@/App");
  return render(strict ? <React.StrictMode><App /></React.StrictMode> : <App />);
}

describe("CA-07 internal session bootstrap", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    localStorage.clear();
    sessionStorage.clear();
    mode.portal = "admin";
    mode.native = false;
    vi.stubEnv("VITE_WEB_COOKIE_AUTH_ENABLED", "true");
    vi.stubEnv("VITE_API_URL", "https://api.example.test/api");
    vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test");
  });

  afterEach(() => {
    cleanup();
    document.cookie = "auth_token=; Max-Age=0; path=/";
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(["admin", "ops", "sales"] as const)("redirects public signup to login on the %s portal", async (portal) => {
    mode.portal = portal;
    mockServer({ signedIn: false, missingSessionCode: "NO_TOKEN" });
    await mountApp("/signup");
    await waitFor(() => expect(window.location.pathname).toBe("/login"));
  });

  it("restores an Admin session on a direct protected URL and a fresh mount without Bearer or cached user data", async () => {
    localStorage.setItem("auth_token", "old-legacy-token");
    localStorage.setItem("cached_user", JSON.stringify({ id: 909, role: "admin" }));
    const fetchMock = mockServer();
    const first = await mountApp("/loans");
    await screen.findByText("Protected loans fixture");
    first.unmount();
    await mountApp("/loans");
    await screen.findByText("Protected loans fixture");
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/auth/profile")).toHaveLength(2);
    for (const [, request] of fetchMock.mock.calls) {
      expect(request?.credentials).toBe("same-origin");
      expect(new Headers(request?.headers).has("Authorization")).toBe(false);
    }
    const { getAuthToken, api } = await import("@/lib/api");
    expect(getAuthToken()).toBeNull();
    await api.post("/fixture-write", {});
    expect(new Headers(fetchMock.mock.lastCall?.[1]?.headers).get("X-Finonest-CSRF-Token")).toBe(csrfToken);
    expect(Object.values(localStorage)).not.toContain(csrfToken);
    expect(localStorage.getItem("auth_token")).toBeNull();
  });

  it("confirms the transitioned cookie in two open tabs and preserves in-progress draft data", async () => {
    const legacyToken = "old-legacy-token";
    localStorage.setItem("auth_token", legacyToken);
    localStorage.setItem("cached_user", JSON.stringify(user()));
    localStorage.setItem("cached_permissions", "{}");
    localStorage.setItem("customer_token", "customer-fixture");
    localStorage.setItem("token", "separate-fixture");
    document.cookie = "auth_token=legacy-settings-token; path=/";
    const drafts = { loan_draft_data: "loan-fixture", reapply_loan_data: "reapply-fixture", current_draft_id: "42" };
    for (const [key, value] of Object.entries(drafts)) sessionStorage.setItem(key, value);

    let exchanges = 0;
    let releaseExchanges!: () => void;
    const bothTabsReady = new Promise<void>((resolve) => { releaseExchanges = resolve; });
    const fetchMock = mockServer({ signedIn: false, missingSessionCode: "NO_TOKEN", beforeTransition: async () => {
      expect(localStorage.getItem("auth_token")).toBe(legacyToken);
      if (++exchanges === 2) releaseExchanges();
      await bothTabsReady;
    } });
    await mountApp("/loans");
    await mountApp("/loans");
    await waitFor(() => expect(screen.getAllByText("Protected loans fixture")).toHaveLength(2));

    expect(exchanges).toBe(2);
    for (const [url, request] of fetchMock.mock.calls) {
      const headers = new Headers(request?.headers);
      if (url === "/api/auth/transition-web-session") {
        expect(request).toMatchObject({ credentials: "same-origin", mode: "same-origin", redirect: "error", cache: "no-store" });
        expect(headers.get("Authorization")).toBe(`Bearer ${legacyToken}`);
        expect(headers.get("X-Finonest-Auth-Transport")).toBe("cookie");
        expect(JSON.parse(String(request?.body))).toEqual({ portal: "admin" });
      } else {
        expect(headers.has("Authorization")).toBe(false);
      }
    }
    for (const key of ["auth_token", "cached_user", "cached_permissions"]) expect(localStorage.getItem(key)).toBeNull();
    expect(document.cookie).not.toContain("auth_token=");
    expect(localStorage.getItem("customer_token")).toBe("customer-fixture");
    expect(localStorage.getItem("token")).toBe("separate-fixture");
    for (const [key, value] of Object.entries(drafts)) expect(sessionStorage.getItem(key)).toBe(value);
  });

  it("keeps stored auth and draft data when the cookie profile does not confirm the exchanged identity", async () => {
    localStorage.setItem("auth_token", "old-legacy-token");
    sessionStorage.setItem("loan_draft_data", "unsaved-fixture");
    mockServer({ signedIn: false, missingSessionCode: "NO_TOKEN", transitionUserId: 999 });
    await mountApp("/loans");
    await screen.findAllByRole("heading", { name: "Sign In" });
    expect(screen.queryByText("Protected loans fixture")).toBeNull();
    expect(localStorage.getItem("auth_token")).toBe("old-legacy-token");
    expect(sessionStorage.getItem("loan_draft_data")).toBe("unsaved-fixture");
  });

  it("keeps credentials written by another tab while the exchange is in progress", async () => {
    localStorage.setItem("auth_token", "old-legacy-token");
    mockServer({ signedIn: false, missingSessionCode: "NO_TOKEN", beforeTransition: async () => {
      localStorage.setItem("auth_token", "newer-token");
      localStorage.setItem("cached_permissions", "newer-permissions");
    } });
    await mountApp("/loans");
    await screen.findByText("Protected loans fixture");
    expect(localStorage.getItem("auth_token")).toBe("newer-token");
    expect(localStorage.getItem("cached_permissions")).toBe("newer-permissions");
  });

  it("restores Sales through permissions and the default dashboard redirect", async () => {
    mode.portal = "sales";
    mockServer({ role: "sales_manager" });
    await mountApp("/");
    await screen.findByText("Dashboard fixture");
    expect(window.location.pathname).toBe("/dashboard");
  });

  it("settles an expired session on login without reviving the cached user", async () => {
    localStorage.setItem("auth_token", "old-legacy-token");
    localStorage.setItem("cached_user", JSON.stringify(user()));
    const fetchMock = mockServer({ signedIn: false });
    await mountApp("/loans");
    await screen.findAllByRole("heading", { name: "Sign In" });
    expect(window.location.pathname).toBe("/login");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/auth/transition-web-session")).toBe(false);
  });

  it("settles a network failure with a useful login message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Network offline")));
    await mountApp("/loans");
    await screen.findAllByRole("heading", { name: "Sign In" });
    const { toast } = await import("sonner");
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/could not restore/i));
  });

  it("rejects a cross-portal profile before showing protected content", async () => {
    mockServer({ role: "sales_manager" });
    await mountApp("/loans");
    await screen.findAllByRole("heading", { name: "Sign In" });
    expect(screen.queryByText("Protected loans fixture")).toBeNull();
  });

  it.each([
    ["operation_team", "/ops/dashboard", "Operations dashboard fixture"],
    ["ops_team", "/ops/dashboard", "Operations dashboard fixture"],
    ["loan_operations", "/loan-ops/dashboard", "Loan operations fixture"],
    ["accountant", "/accountant/dashboard", "Accountant dashboard fixture"],
  ])("signs %s in via the Ops form and routes to their dashboard", async (role, destination, screenTitle) => {
    mode.portal = "ops";
    const fetchMock = mockServer({ role, signedIn: false });
    await mountApp("/ops-login");
    await screen.findByText("Operations Login");
    fireEvent.change(screen.getByPlaceholderText("10-digit phone number"), { target: { value: "0000000000" } });
    fireEvent.change(screen.getByPlaceholderText("4-digit MPIN"), { target: { value: "0000" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
    await screen.findByText(screenTitle);
    expect(window.location.pathname).toBe(destination);
    const login = fetchMock.mock.calls.find(([url]) => url === "/api/auth/login");
    expect(JSON.parse(String(login?.[1]?.body)).portal).toBe("ops");
    expect(new Headers(login?.[1]?.headers).get("X-Finonest-Auth-Transport")).toBe("cookie");
    expect(localStorage.getItem("auth_token")).toBeNull();
    expect(localStorage.getItem("cached_user")).toBeNull();
  });

  it("refuses a legacy token response when the frontend expects a cookie", async () => {
    mode.portal = "ops";
    mockServer({ role: "operation_team", signedIn: false, loginToken: "unexpected-token" });
    await mountApp("/ops-login");
    await screen.findByText("Operations Login");
    fireEvent.change(screen.getByPlaceholderText("10-digit phone number"), { target: { value: "0000000000" } });
    fireEvent.change(screen.getByPlaceholderText("4-digit MPIN"), { target: { value: "0000" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/invalid cookie login response/i);
    expect(localStorage.getItem("auth_token")).toBeNull();
  });

  it("times out an unresponsive session restore and releases the loading state", async () => {
    const { AuthProvider, useAuth } = await import("./AuthContext");
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn((_: string, options: RequestInit) => new Promise((_, reject) => {
      options.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    })));
    function Probe() {
      const state = useAuth();
      return <p>{state.isLoading ? "Loading fixture" : state.sessionRestoreError}</p>;
    }
    render(<AuthProvider><Probe /></AuthProvider>);
    expect(screen.getByText("Loading fixture")).toBeTruthy();
    await act(async () => vi.advanceTimersByTimeAsync(12_000));
    expect(screen.getByText(/could not restore/i)).toBeTruthy();
  });

  it("keeps the session on a failed cookie logout and clears it after server confirmation", async () => {
    const fetchMock = mockServer();
    const handle = fetchMock.getMockImplementation()!;
    let failLogout = true;
    fetchMock.mockImplementation((url, options) => url === "/api/auth/logout" && failLogout
      ? Promise.resolve(response({ code: "CSRF_TOKEN_INVALID" }, 403)) : handle(url, options));
    const { AuthProvider, useAuth } = await import("./AuthContext");
    function Probe() {
      const { user, logout } = useAuth();
      return <><p>{user ? "Signed in" : "Signed out"}</p><button onClick={() => void logout()}>Sign out</button></>;
    }
    render(<AuthProvider><Probe /></AuthProvider>);
    await screen.findByText("Signed in");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Sign out" })));
    expect(screen.getByText("Signed in")).toBeTruthy();
    failLogout = false;
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await screen.findByText("Signed out");
  });

  it.each(["flag off", "native platform"])("keeps the Bearer client path for %s", async (scenario) => {
    if (scenario === "flag off") vi.stubEnv("VITE_WEB_COOKIE_AUTH_ENABLED", "");
    else mode.native = true;
    localStorage.setItem("auth_token", "fixture-bearer");
    const fetchMock = vi.fn().mockResolvedValue(response({ user: user(), token: "fixture-bearer" }));
    vi.stubGlobal("fetch", fetchMock);
    const { authAPI, getAuthToken, WEB_COOKIE_AUTH_ENABLED } = await import("@/lib/api");
    expect(WEB_COOKIE_AUTH_ENABLED).toBe(false);
    expect(getAuthToken()).toBe("fixture-bearer");
    await authAPI.login("0000000000", "0000", "admin");
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.example.test/api/auth/login");
    expect(new Headers(options.headers).get("Authorization")).toBe("Bearer fixture-bearer");
    expect(new Headers(options.headers).has("X-Finonest-Auth-Transport")).toBe(false);
  });

  it("confirms the destination cookie before replacing the SSO URL and bootstraps a fresh page", async () => {
    const fetchMock = mockServer({ signedIn: false });
    const { replaceSsoLocation } = await import("@/utils/ssoRedirect");
    const page = await mountApp("/sso?ticket=fixture-ticket&redirect=%2Floans", true);
    await vi.waitFor(() => expect(replaceSsoLocation).toHaveBeenCalledWith("/loans"));
    const request = fetchMock.mock.calls.filter(([url]) => url === "/api/auth/exchange-sso-ticket");
    expect(request).toHaveLength(1);
    const headers = new Headers(request[0][1]?.headers);
    expect(headers.get("X-Finonest-Auth-Transport")).toBe("cookie");
    expect(headers.has("Authorization")).toBe(false);
    expect(JSON.parse(String(request[0][1]?.body))).toEqual({ ticket: "fixture-ticket", portal: "admin" });
    expect(localStorage.getItem("auth_token")).toBeNull();
    page.unmount();
    await mountApp("/loans");
    await screen.findByText("Protected loans fixture");
  });

  it.each([
    [{ ssoStatus: 401 }, "Invalid or already used SSO ticket"],
    [{ applySsoCookie: false }, "Expired"],
  ] as const)("stays on the SSO error screen when the ticket or cookie cannot be verified", async (options, message) => {
    mockServer({ signedIn: false, ...options });
    const { replaceSsoLocation } = await import("@/utils/ssoRedirect");
    await mountApp("/sso?ticket=fixture-ticket");
    await screen.findByText(message);
    expect(replaceSsoLocation).not.toHaveBeenCalled();
    expect(localStorage.getItem("auth_token")).toBeNull();
  });

  it("keeps the legacy SSO Bearer response when the frontend flag is off", async () => {
    vi.stubEnv("VITE_WEB_COOKIE_AUTH_ENABLED", "");
    vi.stubEnv("VITE_API_URL", "/api");
    const fetchMock = mockServer({ signedIn: false, ssoToken: "legacy-ticket-result" });
    const { replaceSsoLocation } = await import("@/utils/ssoRedirect");
    await mountApp("/sso?ticket=legacy-ticket");
    await vi.waitFor(() => expect(replaceSsoLocation).toHaveBeenCalledWith("/"));
    const [, options] = fetchMock.mock.calls.find(([url]) => url === "/api/auth/exchange-sso-ticket")!;
    expect(new Headers(options?.headers).has("X-Finonest-Auth-Transport")).toBe(false);
    expect(JSON.parse(String(options?.body))).toEqual({ ticket: "legacy-ticket" });
    expect(localStorage.getItem("auth_token")).toBe("legacy-ticket-result");
  });

  it("keeps a protected URL in setup until permanent MPIN and rotated session are confirmed", async () => {
    const fetchMock = mockServer({ mustChangeMpin: true });
    const tab = await mountApp("/loans");
    await screen.findByText("Set your permanent MPIN");
    expect(screen.queryByText("Protected loans fixture")).toBeNull();
    tab.unmount();
    await mountApp("/set-permanent-mpin");
    await screen.findByText("Set your permanent MPIN");
    fireEvent.change(screen.getByLabelText(/^New MPIN$/i), { target: { value: "5837" } });
    fireEvent.change(screen.getByLabelText(/^Confirm new MPIN$/i), { target: { value: "5837" } });
    fireEvent.click(screen.getByRole("button", { name: "Save MPIN" }));
    await screen.findByText("Dashboard fixture");
    const { api } = await import("@/lib/api");
    await api.post("/fixture-write", {});
    expect(new Headers(fetchMock.mock.lastCall?.[1]?.headers).get("X-Finonest-CSRF-Token")).toBe("fixture-rotated-csrf");
    expect(localStorage.getItem("auth_token")).toBeNull();
  });

  it("permits a signed document link during staff MPIN setup", async () => {
    mockServer({ mustChangeMpin: true });
    await mountApp("/download-documents/signed-fixture");
    await screen.findByText("Signed document fixture");
    expect(screen.queryByText("Set your permanent MPIN")).toBeNull();
  });

  it("uses the same anonymous OTP reset for first-time and forgotten MPIN without signing the user in", async () => {
    const fetchMock = mockServer({ signedIn: false });
    await mountApp("/forgot-mpin");
    fireEvent.change(await screen.findByPlaceholderText("10-digit phone number"), { target: { value: "9000000000" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Send OTP" })[0]);
    fireEvent.change(await screen.findByPlaceholderText("6-digit OTP"), { target: { value: "000000" } });
    fireEvent.change(screen.getByPlaceholderText("4-digit MPIN"), { target: { value: "5837" } });
    fireEvent.change(screen.getByPlaceholderText("Confirm 4-digit MPIN"), { target: { value: "5837" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Reset MPIN" })[0]);
    await screen.findAllByText("Your MPIN has been reset successfully");
    for (const endpoint of ["/api/auth/forgot-mpin", "/api/auth/reset-mpin"]) {
      const [, options] = fetchMock.mock.calls.find(([url]) => url === endpoint)!;
      expect(options?.credentials).toBe("omit");
      expect(new Headers(options?.headers).has("Authorization")).toBe(false);
    }
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/auth/login")).toBe(false);
    expect(localStorage.getItem("auth_token")).toBeNull();
  });

  it("keeps web OTP verification proof-only and guards SSO destinations", async () => {
    const fetchMock = mockServer({ signedIn: false });
    const { authAPI } = await import("@/lib/api");
    expect(await authAPI.verifyMobileOtp("9000000000", "000000")).toEqual({ success: true, otp_proof: "fixture-otp-proof" });
    const [, options] = fetchMock.mock.lastCall!;
    expect(options?.credentials).toBe("omit");
    expect(new Headers(options?.headers).get("X-Finonest-Auth-Transport")).toBe("cookie");
    const { safeSsoRedirect } = await import("@/utils/ssoRedirect");
    for (const input of ["https://elsewhere.example", "//elsewhere.example", "/a/..//elsewhere.example", "/sso?ticket=old"]) {
      expect(safeSsoRedirect(input)).toBe("/");
    }
    expect(safeSsoRedirect("/loans?view=ops#details")).toBe("/loans?view=ops#details");
  });
});
