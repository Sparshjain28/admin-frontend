import { afterEach, expect, it, vi } from 'vitest';
import { downloadAgreementPdf, fetchAgreementPdfUrl } from './dsaFiles';

vi.mock('@/lib/api', () => ({
  API_URL: '/api',
  getAuthHeaders: () => ({ Authorization: 'Bearer fixture' }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('loads a PDF preview by application ID or a signed PDF by file ID', async () => {
  const content = new TextEncoder().encode('%PDF-fixture');
  const readBlobUrl = globalThis.fetch;
  const fetch = vi.fn(async () => new Response(content));
  vi.stubGlobal('fetch', fetch);

  for (const fileId of [null, 27]) {
    const url = await fetchAgreementPdfUrl(19, fileId);
    const pdf = await (await readBlobUrl(url)).arrayBuffer();
    expect(new Uint8Array(pdf)).toEqual(content);
    URL.revokeObjectURL(url);
  }
  expect(fetch.mock.calls).toEqual([
    ['/api/dsa-applications/19/agreement/preview', { headers: { Authorization: 'Bearer fixture' } }],
    ['/api/dsa-applications/files/27', { headers: { Authorization: 'Bearer fixture' } }],
  ]);
});

it('downloads via the reviewer route when an older signed agreement has no file ID', async () => {
  vi.useFakeTimers();
  const fetch = vi.fn(async () => new Response('%PDF-fixture'));
  vi.stubGlobal('fetch', fetch);
  const click = vi.fn();
  const link = { click, remove: vi.fn(), href: '', download: '' };
  vi.stubGlobal('document', { body: { appendChild: vi.fn() }, createElement: vi.fn(() => link) });

  await downloadAgreementPdf(19, null, 'signed.pdf');
  expect(fetch).toHaveBeenCalledWith('/api/dsa-applications/19/agreement/download', {
    headers: { Authorization: 'Bearer fixture' },
  });
  expect(link.download).toBe('signed.pdf');
  expect(click).toHaveBeenCalledOnce();
  vi.runAllTimers();
});

it('rejects an invalid reviewer ID and surfaces API permission errors', async () => {
  const fetch = vi.fn(async () => Response.json({ error: 'Access denied' }, { status: 403 }));
  vi.stubGlobal('fetch', fetch);

  await expect(fetchAgreementPdfUrl('me')).rejects.toThrow('valid application');
  expect(fetch).not.toHaveBeenCalled();
  await expect(fetchAgreementPdfUrl(19)).rejects.toThrow('Access denied');
});
