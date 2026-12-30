// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: 21, role: "manager" } }) }));
vi.mock("@/components/ConsentModal", () => ({ default: () => <div>Consent required fixture</div> }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const proof = "fixture-session-csrf";
const legacyOrigin = "https://api.example.test";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const showHeaders = (options?: RequestInit) => new Headers(options?.headers);

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("VITE_WEB_COOKIE_AUTH_ENABLED", "true");
  // jsdom has no matchMedia; the Lenders step asks it for the screen size.
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubEnv("VITE_API_URL", legacyOrigin + "/api");
  vi.stubEnv("VITE_API_BASE_URL", legacyOrigin);
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function install(network: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const client = await import("./api");
  client.setWebCsrfToken(proof);
  const send = vi.fn(network);
  vi.stubGlobal("fetch", client.createCookiePortalFetch(send));
  return { ...client, send };
}

it("preserves draft payloads and uses cookie credentials on save and resume", async () => {
  localStorage.setItem("auth_token", "old-staff-token");
  const { send, getAuthHeaders, supabase } = await install(async () => json({ draftId: 8 }));
  const payload = JSON.stringify({ form_data: { customerName: "Fixture", case_type: "Used Car" } });
  await fetch("/api/loan-drafts", { method: "POST", body: payload, headers: { "Content-Type": "application/json", ...getAuthHeaders() } });
  await fetch("/api/loan-drafts/8", { headers: getAuthHeaders() });
  await fetch("/api/link-loan/auto-check/8");

  const [save, resume, bureau] = send.mock.calls.map(([, options]) => options);
  expect(save?.body).toBe(payload);
  expect(save).toMatchObject({ credentials: "same-origin", redirect: "error", cache: "no-store" });
  expect(showHeaders(save).get("X-Finonest-CSRF-Token")).toBe(proof);
  expect(showHeaders(save).has("Authorization")).toBe(false);
  expect(showHeaders(resume).has("X-Finonest-CSRF-Token")).toBe(false);
  expect(showHeaders(bureau).get("X-Finonest-CSRF-Token")).toBe(proof);
  expect((await supabase.auth.getSession()).data.session).not.toBeNull();
  expect(localStorage.getItem("auth_token")).toBe("old-staff-token");
});

it("routes loan attachments, offline imports and payout uploads without overriding the multipart boundary", async () => {
  const { send } = await install(async () => json({ success: true }));
  for (const [endpoint, field] of [
    ["/api/documents", "document"],
    ["/api/loans/import-offline", "file"],
    ["/api/payouts/reward-schemes/base-payout/import", "file"],
  ]) {
    const formData = new FormData();
    formData.append(field, new File(["fixture"], "fixture.pdf"));
    await fetch(endpoint, { method: "POST", body: formData });
    const [, options] = send.mock.lastCall!;
    expect(options?.body).toBe(formData);
    expect(showHeaders(options).has("Content-Type")).toBe(false);
    expect(showHeaders(options).get("X-Finonest-CSRF-Token")).toBe(proof);
  }
});

it("retains binary export bodies and maps only known API upload origins to the portal", async () => {
  const { send, resolveImageUrl } = await install(async () => new Response("fixture-file", { headers: { "Content-Type": "application/pdf" } }));
  const { fetchProtectedUploadBlob, isProtectedUploadPath } = await import("./protectedUpload");
  const report = await fetch("/api/payouts/earnings/export");
  expect(await report.text()).toBe("fixture-file");
  const saved = `${legacyOrigin}/api/uploads/profile-photos/example.pdf`;
  expect(resolveImageUrl(saved)).toBe("/api/uploads/profile-photos/example.pdf");
  expect(isProtectedUploadPath(saved)).toBe(true);
  expect((await fetchProtectedUploadBlob(saved)).size).toBe("fixture-file".length);
  expect(send.mock.lastCall?.[0]).toBe("/api/uploads/profile-photos/example.pdf");
  expect(send.mock.lastCall?.[1]).toMatchObject({ credentials: "same-origin", redirect: "error", cache: "no-store" });
  await expect(fetchProtectedUploadBlob("https://unrelated.example/uploads/profile-photos/example.pdf"))
    .rejects.toThrow(/untrusted upload/);
  expect(send).toHaveBeenCalledTimes(2);
});

it("leaves external requests, caller credentials and signed downloads outside portal CSRF handling", async () => {
  const { send } = await install(async () => json({ success: true }));
  const external = { method: "POST", body: "fixture" };
  const partner = { method: "POST", headers: { Authorization: "Bearer partner-fixture" } };
  const anonymous: RequestInit = { credentials: "omit", cache: "no-store" };
  await fetch("https://external.example/api/loans", external);
  await fetch("/api/third-party/loans/leads", partner);
  await fetch("/api/documents/signed-fixture/download", anonymous);
  expect(send.mock.calls.map(([, options]) => options)).toEqual([external, partner, anonymous]);

  const protectedRequest = new Request(new URL("/api/loan-drafts", window.location.href), {
    method: "DELETE", headers: { "X-Fixture": "retained" },
  });
  await fetch(protectedRequest);
  const [, options] = send.mock.lastCall!;
  expect(showHeaders(options).get("X-Fixture")).toBe("retained");
  expect(showHeaders(options).get("X-Finonest-CSRF-Token")).toBe(proof);
});

it("preserves response statuses and never retries a rejected direct write", async () => {
  const { send } = await install(async () => json({ code: "CSRF_TOKEN_INVALID" }, 403));
  const result = await fetch("/api/loans/9", { method: "PATCH" });
  expect(result.status).toBe(403);
  expect(await result.json()).toEqual({ code: "CSRF_TOKEN_INVALID" });
  expect(send).toHaveBeenCalledTimes(1);
});

it("loads and saves bank comparison charges through the portal session", async () => {
  localStorage.setItem("auth_token", "old-staff-token");
  const { send } = await install(async (_, options) => options?.method === "PUT"
    ? json({ success: true, message: "Saved" })
    : json({ setting: { value: '{"gst_percentage":17}' } }));
  const { fetchBankCompareCharges, saveBankCompareCharges } = await import("@/services/loanComparisonSettingsService");

  const { config } = await fetchBankCompareCharges();
  expect(config.gst_percentage).toBe(17);
  await expect(saveBankCompareCharges(config)).resolves.toMatchObject({ success: true, message: "Saved" });

  const [[readUrl, read], [writeUrl, write]] = send.mock.calls;
  expect(readUrl).toBe("/api/settings/bank_compare_charges");
  expect(writeUrl).toBe(readUrl);
  expect(read).toMatchObject({ method: "GET", credentials: "same-origin" });
  expect(write).toMatchObject({ method: "PUT", credentials: "same-origin", body: JSON.stringify({ value: JSON.stringify(config) }) });
  expect(showHeaders(read).has("Authorization")).toBe(false);
  expect(showHeaders(write).has("Authorization")).toBe(false);
  expect(showHeaders(write).get("X-Finonest-CSRF-Token")).toBe(proof);
});

it("uses the configured API path and preserves legacy auth and missing-settings defaults", async () => {
  vi.stubEnv("VITE_WEB_COOKIE_AUTH_ENABLED", "false");
  vi.stubEnv("VITE_API_URL", legacyOrigin + "/gateway/api");
  localStorage.setItem("auth_token", "legacy-staff-fixture");
  const { send } = await install(async (_, options) => options?.method === "PUT"
    ? json({ success: true })
    : json({ error: "Setting not found" }, 404));
  const { DEFAULT_BANK_COMPARE_CHARGES, fetchBankCompareCharges, saveBankCompareCharges } = await import("@/services/loanComparisonSettingsService");

  const result = await fetchBankCompareCharges();
  expect(result).toEqual({ config: DEFAULT_BANK_COMPARE_CHARGES, rawResponse: null, isDefault: true });
  await expect(saveBankCompareCharges(result.config)).resolves.toMatchObject({ success: true });
  expect(send.mock.calls.map(([url]) => url)).toEqual(Array(2).fill(legacyOrigin + "/gateway/api/settings/bank_compare_charges"));
  for (const [, options] of send.mock.calls) {
    expect(showHeaders(options).get("Authorization")).toBe("Bearer legacy-staff-fixture");
    expect(showHeaders(options).has("X-Finonest-CSRF-Token")).toBe(false);
  }
});

it("preserves Bearer and passes requests through when the flag is off", async () => {
  vi.stubEnv("VITE_WEB_COOKIE_AUTH_ENABLED", "");
  localStorage.setItem("auth_token", "legacy-staff-fixture");
  localStorage.setItem("token", "legacy-consent-fixture");
  const { send, getAuthHeaders, API_URL, resolvePortalUploadUrl } = await install(async () => json({ success: true }));
  const headers = getAuthHeaders();
  const request = { method: "POST", headers };
  await fetch(`${API_URL}/loans`, request);
  expect(send).toHaveBeenCalledWith(legacyOrigin + "/api/loans", request);
  expect(headers.Authorization).toBe("Bearer legacy-staff-fixture");
  expect(getAuthHeaders("token").Authorization).toBe("Bearer legacy-consent-fixture");
  expect(resolvePortalUploadUrl(legacyOrigin + "/uploads/example")).toBe(legacyOrigin + "/uploads/example");
});

it("lets an authenticated CIBIL screen run its existing consent check without a local JWT", async () => {
  const { send } = await install(async () => json({ cache_miss: true }));
  const { default: CibilCreditReport } = await import("@/components/CibilCreditReport");
  const queryClient = new QueryClient();
  render(<QueryClientProvider client={queryClient}>
    <CibilCreditReport loan={{ id: 8, applicant_name: "Fixture", mobile: "9000000000", application_stage: "LOGIN" }} />
  </QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: /Fetch Bureau Report \(via Consent\)/i }));
  await screen.findByText("Consent required fixture");
  expect(send).toHaveBeenCalledTimes(1);
  const [url, options] = send.mock.lastCall!;
  expect(url).toBe("/api/link-loan/credit-report");
  expect(JSON.parse(String(options?.body)).check_cache_only).toBe(true);
  expect(showHeaders(options).get("X-Finonest-CSRF-Token")).toBe(proof);
  expect(localStorage.getItem("auth_token")).toBeNull();
});

it("queries lenders after a resumed draft restores its case type", async () => {
  const { send } = await install(async () => json({ lenders: [] }));
  const { default: LinkLoanFinderStep } = await import("@/components/LinkLoanFinderStep");
  const props = {
    address: "Fixture address",
    autoLoans: [],
    isSubmitting: false,
    selectedLoanId: null,
    onBack: vi.fn(), onNext: vi.fn(), onSubmit: vi.fn(), onApply: vi.fn(),
    partnerHeader: (action: React.ReactNode) => action,
  };
  const step = render(<LinkLoanFinderStep {...props} />);
  expect(send).not.toHaveBeenCalled();
  step.rerender(<LinkLoanFinderStep {...props} caseType="Used Car" />);
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  const [url, options] = send.mock.lastCall!;
  expect(url).toBe("/api/find-lender/search-by-address");
  expect(JSON.parse(String(options?.body))).toMatchObject({ address: "Fixture address", case_type: "Used Car" });
  expect(showHeaders(options).get("X-Finonest-CSRF-Token")).toBe(proof);
  await screen.findByText("No serviceable lenders found for this profile.");
});
