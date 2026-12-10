// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));

vi.mock('@/utils/portalConfig', async (original) => {
  const actual = await original<typeof import('@/utils/portalConfig')>();
  return {
    ...actual,
    getCurrentPortal: () => 'admin',
    isRoleAllowedOnCurrentPortal: (role?: string) => actual.PORTALS.admin.allowedRoles.includes(role || ''),
  };
});

const fixtureRole = 'admin';
const oldPhone = '9000000000';
const newPhone = '9000000001';
const code = '123456';
const mpin = '1234';
const proof = 'fixture-otp-proof';
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });

async function fixture({ cookie = true, needsProof = false } = {}) {
  vi.stubEnv('VITE_WEB_COOKIE_AUTH_ENABLED', String(cookie));
  if (!cookie) localStorage.setItem('auth_token', 'old-fixture-token');
  let phone = oldPhone;
  let csrf = 'old-fixture-csrf';
  let token = 'old-fixture-token';
  const sent = vi.fn();
  const verified = vi.fn();
  const saved = vi.fn();
  const checked = vi.fn();
  const onChanged = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, options?: RequestInit) => {
    const path = new URL(String(input), window.location.origin).pathname;
    const headers = new Headers(options?.headers);
    const body = typeof options?.body === 'string' ? JSON.parse(options.body) : null;
    switch (path) {
      case '/api/auth/profile': return json({ id: 4, name: 'Fixture', phone, role: fixtureRole });
      case '/api/permissions': return json({ userId: 4, role: fixtureRole, permissions: { loans: true } });
      case '/api/auth/csrf': return json({ csrfToken: csrf });
      case '/api/auth/send-mobile-otp':
        expect(options?.credentials).toBe('omit');
        expect(headers.has('Authorization')).toBe(false);
        sent(body);
        return json({ success: true });
      case '/api/auth/verify-mobile-otp':
        expect(options?.credentials).toBe('omit');
        expect(headers.has('Authorization')).toBe(false);
        verified(body);
        return json(needsProof ? { success: true } : { success: true, otp_proof: proof });
      case '/api/auth/profile/phone':
        expect(options?.method).toBe('PUT');
        if (cookie) expect(headers.get('X-Finonest-CSRF-Token')).toBe(csrf);
        else expect(headers.get('Authorization')).toBe('Bearer ' + token);
        saved(body);
        if (body.currentMpin !== mpin) return json({ success: false, error: 'Current MPIN is incorrect' }, 403);
        phone = body.phone;
        csrf = 'rotated-fixture-csrf';
        token = 'rotated-fixture-token';
        return json(cookie ? { success: true } : { success: true, token });
      case '/api/fixture-write':
        checked(headers);
        return json({ success: true });
      default: throw new Error('Unexpected test request ' + path);
    }
  }));
  const { PhoneChangeDialog } = await import('./PhoneChangeDialog');
  const { AuthProvider, useAuth } = await import('@/contexts/AuthContext');
  const { api } = await import('@/lib/api');
  function ProfileFixture() {
    const { user } = useAuth();
    if (!user) return <p>Restoring profile</p>;
    return <>
      <output data-testid="current-phone">{user.phone}</output>
      <PhoneChangeDialog currentPhone={user.phone} onChanged={onChanged} />
      <button onClick={() => void api.post('/fixture-write', {})}>Check session transport</button>
    </>;
  }
  render(<AuthProvider><ProfileFixture /></AuthProvider>);
  fireEvent.click(await screen.findByRole('button', { name: 'Change' }));
  return { sent, verified, saved, checked, onChanged };
}

async function requestCode() {
  fireEvent.change(screen.getByLabelText('New mobile number'), { target: { value: newPhone } });
  fireEvent.click(screen.getByRole('button', { name: 'Send OTP' }));
  fireEvent.change(await screen.findByLabelText('SMS verification code'), { target: { value: code } });
}

function submit(currentMpin = mpin) {
  fireEvent.change(screen.getByLabelText('Current MPIN'), { target: { value: currentMpin } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify and save' }));
}

describe('M-01 profile mobile number change', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    sessionStorage.clear();
    vi.stubEnv('VITE_API_URL', '/api');
    vi.stubEnv('VITE_API_BASE_URL', 'https://fixture.example.test');
    window.history.replaceState({}, '', '/profile');
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each([true, false])('sends the verified proof and preserves the rotated session (cookie: %s)', async (cookie) => {
    const { sent, verified, saved, checked, onChanged } = await fixture({ cookie });
    fireEvent.change(screen.getByLabelText('New mobile number'), { target: { value: oldPhone } });
    expect((screen.getByRole('button', { name: 'Send OTP' }) as HTMLButtonElement).disabled).toBe(true);
    await requestCode();
    expect((screen.getByRole('button', { name: 'Verify and save' }) as HTMLButtonElement).disabled).toBe(true);
    submit();

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(newPhone));
    expect(screen.getByTestId('current-phone').textContent).toBe(newPhone);
    expect(sent).toHaveBeenCalledWith({ phone: newPhone });
    expect(verified).toHaveBeenCalledWith({ phone: newPhone, otp: code });
    expect(saved).toHaveBeenCalledWith({ phone: newPhone, otp_proof: proof, currentMpin: mpin });

    fireEvent.click(screen.getByRole('button', { name: 'Check session transport' }));
    await waitFor(() => expect(checked).toHaveBeenCalled());
    const headers: Headers = checked.mock.calls[0][0];
    expect(headers.get(cookie ? 'X-Finonest-CSRF-Token' : 'Authorization')).toBe(
      cookie ? 'rotated-fixture-csrf' : 'Bearer rotated-fixture-token',
    );
    expect(localStorage.getItem('auth_token')).toBe(cookie ? null : 'rotated-fixture-token');
  });

  it('requires server proof before sending the authenticated phone update', async () => {
    const { saved, onChanged } = await fixture({ needsProof: true });
    await requestCode();
    submit();

    expect((await screen.findByRole('alert')).textContent).toContain('Could not verify');
    expect(saved).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
    expect(screen.getByTestId('current-phone').textContent).toBe(oldPhone);
  });

  it('does not apply a rejected MPIN and allows a retry with the verified number', async () => {
    const { verified, saved, onChanged } = await fixture();
    await requestCode();
    submit('4321');

    expect((await screen.findByRole('alert')).textContent).toBe('Current MPIN is incorrect');
    expect(onChanged).not.toHaveBeenCalled();
    expect(screen.getByTestId('current-phone').textContent).toBe(oldPhone);
    submit();

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(newPhone));
    expect(saved).toHaveBeenCalledTimes(2);
    expect(verified).toHaveBeenCalledTimes(1);
  });
});
