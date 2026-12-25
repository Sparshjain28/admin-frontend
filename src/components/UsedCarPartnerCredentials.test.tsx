// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import UsedCarPartnerCredentials from './UsedCarPartnerCredentials';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn(), patch: vi.fn() }));
vi.mock('@/lib/api', () => ({ api }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

async function chooseUser(container: HTMLElement, selector: string, userId: number) {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  window.HTMLElement.prototype.scrollIntoView ||= () => {};
  await act(async () => { container.querySelector<HTMLButtonElement>(selector)!.click(); });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); });
  const option = document.querySelector<HTMLElement>(`[cmdk-item][data-value="${userId}"]`)!;
  expect(option).toBeTruthy();
  await act(async () => { option.click(); });
}

const activeKey = {
  id: 10, partner_id: 'partner-a', partner_name: 'Website A', name: 'Website backend',
  key_prefix: 'fnk_aaaa', scopes: ['used_car:auth:read', 'used_car:lead:write'],
  expires_at: '2099-02-01T00:00:00Z', revoked_at: null as string | null, disabled_at: null,
  assigned_user_id: 5, assigned_user_name: 'Fixture DSA', assigned_user_active: true,
};

it('lists masked keys together and rotates then revokes the selected old key', async () => {
  const rawKey = `fnk_${'f'.repeat(64)}`;
  let rows = [activeKey, { ...activeKey, id: 20, partner_id: 'partner-b', partner_name: 'Website B', key_prefix: 'fnk_bbbb' }];
  api.get.mockImplementation(async () => ({ keys: rows, environment: 'staging', nextOffset: null }));
  api.post.mockImplementation(async () => {
    rows = [{ ...activeKey, id: 30, key_prefix: 'fnk_ffff', scopes: [...activeKey.scopes, 'used_car:bureau', 'used_car:vehicle', 'used_car:offers', 'used_car:document:write', 'used_car:submit'] }, ...rows];
    return { apiKey: rawKey, key: rows[0] };
  });
  api.delete.mockImplementation(async (url: string) => {
    if (url.endsWith('/permanent')) {
      rows = rows.filter(row => row.id !== 10);
      return { success: true, deletedKeyId: 10 };
    }
    rows = rows.map(row => row.id === 10 ? { ...row, revoked_at: '2026-12-23T00:00:00Z' } : row);
    return { success: true };
  });
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  const storageWrites = vi.spyOn(window.Storage.prototype, 'setItem');
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => { root.render(<UsedCarPartnerCredentials />); });
    expect(api.get).toHaveBeenCalledWith('/admin/used-car-partners/keys?offset=0');
    expect(container.textContent).toContain('Website A');
    expect(container.textContent).toContain('Website B');
    expect(container.querySelector('#ucl-partner-select')).toBeNull();
    const originalRow = Array.from(container.querySelectorAll('tbody tr')).find(row => row.textContent?.includes('fnk_aaaa'))!;
    const rotate = Array.from(originalRow.querySelectorAll('button')).find(button => button.textContent === 'Rotate')!;
    await act(async () => { rotate.click(); });
    expect(api.post).toHaveBeenCalledWith('/admin/used-car-partners/partner-a/keys/10/rotate', { enableBureau: true, enableVehicle: true, enableOffers: true, enableDocuments: true, enableSubmit: true });
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('OTP verification and RC/IDV lookup and bank offers and document upload and loan submit permission'));
    expect(container.textContent).toContain(rawKey);
    expect(container.textContent).toContain('After updating the website, revoke the old key.');
    const revoke = Array.from(originalRow.querySelectorAll('button')).find(button => button.textContent === 'Revoke')!;
    await act(async () => { revoke.click(); });
    expect(api.delete).toHaveBeenCalledWith('/admin/used-car-partners/partner-a/keys/10');
    expect(originalRow.textContent).toContain('Revoked');
    const del = Array.from(originalRow.querySelectorAll('button')).find(button => button.textContent === 'Delete')!;
    expect(del).toBeTruthy();
    await act(async () => { del.click(); });
    expect(api.delete).toHaveBeenCalledWith('/admin/used-car-partners/partner-a/keys/10/permanent');
    expect(container.textContent).not.toContain('fnk_aaaa');
    expect(container.textContent).toContain(rawKey);
    const dismiss = Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'Dismiss')!;
    await act(async () => { dismiss.click(); });
    expect(container.textContent).not.toContain(rawKey);
    expect(storageWrites).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    container.remove();
    confirm.mockRestore();
    storageWrites.mockRestore();
  }
});

it('generates a key directly with an optional website name and default expiry, then lists it', async () => {
  const users = [{ id: 5, full_name: 'Fixture DSA', user_id: 'DSA5', role: 'dsa' }];
  const partner = { id: 'partner-a', name: 'Website A', assigned_user_id: 5, assigned_user_name: 'Fixture DSA' };
  let rows: typeof activeKey[] = [];
  api.get.mockImplementation(async (url: string) => url.includes('/assignable-users') ? { users, nextOffset: null }
    : { keys: rows, environment: 'staging', nextOffset: null });
  const rawKey = `fnk_${'a'.repeat(64)}`;
  api.post.mockImplementation(async () => {
    rows = [activeKey];
    return { partner, apiKey: rawKey, key: activeKey };
  });
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => { root.render(<UsedCarPartnerCredentials />); });
    expect(container.querySelector<HTMLInputElement>('#ucl-partner-name')!.value).toBe('');
    expect(container.querySelector<HTMLInputElement>('#ucl-generation-ttl')!.value).toBe('90');
    const generate = Array.from(container.querySelectorAll('button')).find(button => button.textContent?.includes('Generate API key'))!;
    expect(generate.disabled).toBe(true);
    await chooseUser(container, '#ucl-create-owner', 5);
    expect(generate.disabled).toBe(false);
    const bureauCheckbox = Array.from(container.querySelectorAll<HTMLLabelElement>('label'))
      .find(label => label.textContent?.includes('Bureau & OTP'))!
      .querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(bureauCheckbox.checked).toBe(true);
    await act(async () => { bureauCheckbox.click(); });
    expect(bureauCheckbox.checked).toBe(false);
    await act(async () => { generate.click(); });
    expect(api.post).toHaveBeenCalledWith('/admin/used-car-partners/generate-key', {
      assigned_user_id: 5,
      ttlDays: 90,
      scopes: [
        'used_car:auth:read',
        'used_car:lead:write',
        'used_car:vehicle',
        'used_car:offers',
        'used_car:document:write',
        'used_car:submit',
      ],
    });
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain(rawKey);
    expect(container.textContent).toContain('New API key for Fixture DSA');
    expect(container.textContent).toContain('fnk_aaaa…');
    expect(container.textContent).not.toContain('Issue API key');
    const clearButton = Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'Clear')!;
    await act(async () => { clearButton.click(); });
    expect(generate.disabled).toBe(true);
    expect(container.textContent).toContain('Select at least one permission');
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});

it('retains lead assignment management in the row actions', async () => {
  let rows = [activeKey];
  const users = [{ id: 6, full_name: 'Fixture BM', user_id: 'BM6', role: 'branch_manager' }];
  api.get.mockImplementation(async (url: string) => url.includes('/assignable-users') ? { users, nextOffset: null }
    : { keys: rows, environment: 'staging', nextOffset: null });
  api.patch.mockImplementation(async () => {
    rows = [{ ...activeKey, assigned_user_id: 6, assigned_user_name: 'Fixture BM' }];
    return { success: true };
  });
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => { root.render(<UsedCarPartnerCredentials />); });
    const more = container.querySelector<HTMLButtonElement>('[aria-label="More actions for Fixture DSA"]')!;
    await act(async () => { more.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    const change = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find(item => item.textContent === 'Change lead owner')!;
    expect(change).toBeTruthy();
    await act(async () => { change.click(); });
    await chooseUser(document.body, '#ucl-change-owner', 6);
    const save = Array.from(document.querySelectorAll('button')).find(button => button.textContent === 'Save assignment')!;
    await act(async () => { save.click(); });
    expect(api.patch).toHaveBeenCalledWith('/admin/used-car-partners/partner-a/assignment', { assigned_user_id: 6 });
    expect(container.textContent).toContain('Fixture BM');
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});

it('adds missing vehicle, offers and document upload permissions when rotating a bureau-enabled key', async () => {
  const bureauKey = { ...activeKey, id: 12, scopes: ['used_car:auth:read', 'used_car:lead:write', 'used_car:bureau'] };
  const rawKey = `fnk_${'e'.repeat(64)}`;
  api.get.mockImplementation(async () => ({ keys: [bureauKey], environment: 'staging', nextOffset: null }));
  api.post.mockImplementation(async () => ({ apiKey: rawKey, key: { ...bureauKey, id: 13, scopes: [...bureauKey.scopes, 'used_car:vehicle', 'used_car:offers', 'used_car:document:write', 'used_car:submit'] } }));
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => { root.render(<UsedCarPartnerCredentials />); });
    expect(container.textContent).toContain('auth:read · lead:write · bureau');
    const rotate = Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'Rotate')!;
    await act(async () => { rotate.click(); });
    expect(api.post).toHaveBeenCalledWith('/admin/used-car-partners/partner-a/keys/12/rotate', { enableVehicle: true, enableOffers: true, enableDocuments: true, enableSubmit: true });
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('RC/IDV lookup and bank offers and document upload and loan submit permission'));
  } finally {
    act(() => root.unmount());
    container.remove();
    confirm.mockRestore();
  }
});

it('shows API documentation even when backend configuration is unavailable', async () => {
  api.get.mockRejectedValue(new Error('Used Car Partner API is not configured.'));
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => { root.render(<UsedCarPartnerCredentials />); });
    expect(container.textContent).toContain('Used Car Partner API is not configured.');
    expect(container.textContent).toContain('Conditional income fields');
    expect(container.textContent).toContain('/api/v2/partner/used-car-loans/leads');
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});
