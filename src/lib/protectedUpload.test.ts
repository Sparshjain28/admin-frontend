// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./api', () => ({
  API_BASE_URL: 'https://staging-api.finonest.org',
  getAuthHeaders: () => ({ Authorization: 'Bearer test-jwt' }),
  resolvePortalUploadUrl: (url: string) => url,
}));

import {
  downloadProtectedUpload,
  fetchProtectedUploadBlob,
  isProtectedUploadPath,
  isSafeOpenUrl,
  resolveUploadUrl,
} from './protectedUpload';

describe('protectedUpload security guards (NEW-001 + FE-001)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('allows protected upload paths only for relative or exact API origin', () => {
    expect(isProtectedUploadPath('/uploads/kyc/pan.pdf')).toBe(true);
    expect(isProtectedUploadPath('https://staging-api.finonest.org/uploads/kyc/pan.pdf')).toBe(true);
    expect(isProtectedUploadPath('https://staging-api.finonest.org/api/uploads/kyc/pan.pdf')).toBe(true);
    expect(isProtectedUploadPath('https://staging-api.finonest.org/uploads/bank-logos/hdfc.png')).toBe(false);

    expect(isProtectedUploadPath('https://evil.com/uploads/kyc/pan.pdf')).toBe(false);
    expect(isProtectedUploadPath('https://blog.finonest.com/uploads/kyc/pan.pdf')).toBe(false);
    expect(isProtectedUploadPath('//evil.com/uploads/kyc/pan.pdf')).toBe(false);
  });

  it('refuses off-origin upload fetches before sending Bearer credentials', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    await expect(
      fetchProtectedUploadBlob('https://evil.com/uploads/kyc/pan.pdf')
    ).rejects.toThrow('Blocked untrusted upload fetch');
    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy.mockResolvedValueOnce({
      ok: true,
      blob: async () => new Blob(['pdf'], { type: 'application/pdf' }),
    });
    const blob = await fetchProtectedUploadBlob('/uploads/kyc/pan.pdf');
    expect(blob).toBeInstanceOf(Blob);
    expect(fetchSpy).toHaveBeenCalledWith(
      resolveUploadUrl('/uploads/kyc/pan.pdf'),
      expect.objectContaining({
        headers: { Authorization: 'Bearer test-jwt' },
        redirect: 'error',
      })
    );
  });

  it('enforces HTTPS on non-local hosts and validates downloadProtectedUpload URLs', async () => {
    expect(isSafeOpenUrl('https://admin.finonest.com/doc.pdf')).toBe(true);
    expect(isSafeOpenUrl('http://localhost:5000/uploads/a.pdf')).toBe(true);
    expect(isSafeOpenUrl('/uploads/a.pdf')).toBe(true);
    expect(isSafeOpenUrl('http://admin.finonest.com/doc.pdf')).toBe(false);
    expect(isSafeOpenUrl('https://evil.com/doc.pdf')).toBe(false);
    expect(isSafeOpenUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeOpenUrl('//evil.com/doc.pdf')).toBe(false);

    await expect(
      downloadProtectedUpload('https://evil.com/doc.pdf', 'doc.pdf')
    ).rejects.toThrow('Blocked unsafe document URL');
    await expect(
      downloadProtectedUpload('http://staging-api.finonest.org/uploads/bank-logos/a.png', 'a.png')
    ).rejects.toThrow('Blocked unsafe document URL');
  });
});
