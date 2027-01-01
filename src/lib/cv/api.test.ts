// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchReport } from './api';
import { fetchReport as fetchTractorReport } from '@/lib/tractor/api';

// The credit report asks the server first whether a report or a consent of this person is already saved:
// only when neither is, an OTP is needed. The same for the customer and the guarantor.
const guarantor = { name: 'MOHAN SINGH', mobile: '9123456789', pan: 'ABCPK1234F' };
const answer = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const bodies = (spy: ReturnType<typeof vi.spyOn>) => spy.mock.calls.map(c => JSON.parse(String((c[1] as RequestInit).body)));

afterEach(() => vi.restoreAllMocks());

describe.each([['CV', fetchReport], ['Tractor', fetchTractorReport]])('%s credit report', (_name, get) => {
  it('a saved report of this person is used: no OTP and no new bureau pull', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(answer({ from_cache: true, credit_score: 741, full_report: { accounts: [] }, fetched_at: '2026-12-20T10:00:00Z' }));
    const report = await get(guarantor, false);
    expect(report).toMatchObject({ status: 'done', score: 741 });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(bodies(spy)[0]).toMatchObject({ pan: 'ABCPK1234F', mobile: '9123456789', check_cache_only: true });
  });

  it('a consent already given by this person is used: no OTP, the report is pulled', async () => {
    const spy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(answer({ cache_miss: true, consent_already_approved: true }))
      .mockResolvedValueOnce(answer({ credit_score: 702, full_report: { accounts: [] } }));
    expect(await get(guarantor, false)).toMatchObject({ status: 'done', score: 702 });
    expect(bodies(spy)[1].check_cache_only).toBeUndefined();
  });

  it('only with neither a saved report nor a consent, an OTP is asked', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(answer({ cache_miss: true, consent_already_approved: false, consent_required: true }));
    expect(await get(guarantor, false)).toBe('consent');
  });
});
