// Server calls of the CV loan flow: the same endpoints as Used Car Loan.
import { API_URL, getAuthHeaders } from '@/lib/api';
import { stateName, type Account, type DlCheck, type Rc } from './rules';

export type Who = 'applicant' | 'guarantor';

/** `status` is 0 when the server was not reached. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function send<T>(path: string, body: unknown, fallback: string, signal?: AbortSignal): Promise<T> {
  const isForm = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: isForm || body === undefined ? getAuthHeaders() : { 'Content-Type': 'application/json', ...getAuthHeaders() },
      credentials: 'include',
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError(fallback, 0);
  }
  const data = await res.json().catch(() => null);
  // Our own 4xx messages say what to correct; anything else gets the plain fallback.
  if (!res.ok) throw new ApiError(res.status < 500 && typeof data?.error === 'string' ? data.error : fallback, res.status);
  return data as T;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- these answers come in several shapes
type Loose = any;

export type PanAnswer = { name: string; dob: string; pan?: string };
export async function verifyPan(pan: string): Promise<PanAnswer> {
  const data = await send<Loose>('/kyc/verify-pan', { pan_number: pan }, 'PAN could not be verified right now.');
  const found = data?.data || data;
  if (!found?.full_name) throw new ApiError('PAN could not be verified. Check the number, or upload the PAN card.', 404);
  return { name: String(found.full_name), dob: String(found.dob || '') };
}
export async function readPanCard(file: File, pan: string): Promise<PanAnswer> {
  const body = new FormData();
  body.append('document', file);
  body.append('pan_number', pan);
  const data = await send<Loose>('/kyc/pan-extract-ocr', body, 'The PAN card could not be read. Upload a clearer photo.');
  if (!data?.success || !data.data?.full_name) throw new ApiError('The PAN card could not be read. Upload a clearer photo.', 422);
  return { name: String(data.data.full_name), dob: String(data.data.dob || ''), pan: data.data.pan_number || undefined };
}

/** Licence class and validity of a driver (CV loan). `dob` is the customer's, from the PAN. */
export async function verifyDrivingLicence(dlNumber: string, dob: string): Promise<DlCheck> {
  const data = await send<Loose>('/kyc/verify-driving-licence', { dl_number: dlNumber, dob }, 'The driving licence could not be checked right now.');
  if (!data?.success || !data.data) throw new ApiError('Driving licence details were not found.', 404);
  return data.data as DlCheck;
}

export type RcAnswer = { key: string; data: NonNullable<Rc>; vehicleAge: string; financeStatus: string };
export async function lookupRc(vehicleNumber: string, mobile: string): Promise<RcAnswer> {
  const data = await send<Loose>('/add-lead/details', { rc_number: vehicleNumber, mobile }, 'Vehicle details could not be loaded right now.');
  if (!data?.rcData) throw new ApiError('Vehicle details were not found.', 404);
  return { key: vehicleNumber, data: data.rcData, vehicleAge: data.vehicleAge || '', financeStatus: data.financeStatus || '' };
}
export async function readRcPhotos(front: File | undefined, back: File | undefined, vehicleNumber: string): Promise<RcAnswer> {
  const body = new FormData();
  if (front) body.append('documents', front);
  if (back) body.append('documents', back);
  body.append('rc_number', vehicleNumber);
  const data = await send<Loose>('/link-loan/rc-extract-ocr', body, 'The RC could not be read. Upload a clearer photo.');
  if (!data?.rcData) throw new ApiError('The RC could not be read. Upload a clearer photo.', 422);
  // The number printed on the RC wins over a mistyped one.
  const printed = data.rcData.vehicle_number_mismatch ? data.rcData.extracted_registration_number : '';
  const key = String(printed || vehicleNumber).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return { key, data: { ...data.rcData, source: 'ocr_fallback' }, vehicleAge: data.vehicleAge || '', financeStatus: data.financeStatus || '' };
}

export type Report = {
  /** PAN and mobile the report is for: it never counts for anybody else. */
  key: string;
  /** nohit: the bureau answered and has no record. failed: no answer. skipped: the user went on without it. */
  status: 'done' | 'nohit' | 'failed' | 'skipped';
  score: number;
  accounts: Account[];
  full: Loose;
  fetchedAt?: string;
  error?: string;
  /** Nothing (more) the user can correct: they may go on without the report, for manual review. */
  canSkip?: boolean;
  /** The bureau has this mobile under another PAN. Kept when the user goes on, for the reviewer. */
  mismatch?: boolean;
};
type ReportRequest = { name: string; mobile: string; pan: string };
export const reportKey = (p: { mobile: string; pan: string }) => `${p.pan}|${p.mobile}`;

/** A report is good for 90 days, the same as on the server. */
export const isFresh = (r?: Report) => !r?.fetchedAt || Date.now() - new Date(r.fetchedAt).getTime() < 90 * 86400000;

/**
 * The saved or a fresh credit report. 'consent': this person has not given consent yet, nothing was pulled.
 * The vehicle number is never sent: the server would then write this score on every lead of that vehicle,
 * so the guarantor's score would replace the applicant's.
 * `strict`: a saved report counts only when it is of this PAN and not older than 90 days.
 */
export async function fetchReport(who: ReportRequest, consentGiven: boolean): Promise<Report | 'consent'> {
  const message = 'The credit report service is not available right now.';
  const ask = (cacheOnly: boolean) => send<Loose>('/link-loan/credit-report', { name: who.name, mobile: who.mobile, pan: who.pan, strict: true, ...(cacheOnly ? { check_cache_only: true } : {}) }, message);
  let data: Loose = null;
  if (!consentGiven) {
    data = await ask(true);
    if (data?.cache_miss) {
      if (!data.consent_already_approved) return 'consent';
      data = null;
    }
  }
  data ??= await ask(false);
  const full = data?.full_report || {};
  const accounts: Account[] = Array.isArray(full.accounts) && full.accounts.length ? full.accounts : data?.auto_loans || [];
  const score = Number(data?.credit_score) || 0;
  return { key: reportKey(who), status: score > 0 || accounts.length > 0 ? 'done' : 'nohit', score, accounts, full, fetchedAt: data?.fetched_at || new Date().toISOString() };
}

/** Whole vehicle value from the valuation service, or null when it has none for this vehicle. */
export async function fetchValuation(vehicleNumber: string, kilometers: string): Promise<{ value: number | null; raw: unknown }> {
  let data = await send<Loose>('/find-lender/idv', { id_number: vehicleNumber, kilometers }, 'The vehicle value is not available right now.');
  if (Array.isArray(data)) data = data[0]?.json || data[0]?.output || data[0]?.data || data[0];
  const inner = data?.data || {};
  const pick = ['fair_market_retail_value', 'book_value', 'dealer_purchase_price', 'idv_value', 'idv', 'vehicle_value'].map(k => Number(inner[k] ?? data?.[k])).find(n => n > 0);
  return { value: pick ?? null, raw: data };
}

export type Lender = {
  bank_id: number | string;
  bank_name: string;
  logo_url?: string | null;
  is_serviceable?: boolean;
  policy_pending?: boolean;
  ineligible_reasons?: string[];
  branches?: LenderBranch[];
};
export type LenderBranch = {
  branch_id?: number | string; branch_name?: string; distance?: number | null; is_serviceable?: boolean;
  sales_manager_name?: string; sales_manager_mobile?: string; area_sales_manager_name?: string; area_sales_manager_mobile?: string;
};
export async function searchLenders(q: { address: string; pincode: string; state: string; case_type: string }, signal?: AbortSignal): Promise<Lender[]> {
  const failed = 'Lenders could not be loaded right now. Please try again.';
  const data = await send<Loose>('/find-lender/search-by-address', { ...q, radius: 50 }, failed, signal);
  // On a timeout the server answers with a plain bank list that was not matched to this case.
  if (!Array.isArray(data?.lenders) || data.stats?.timeout) throw new ApiError(failed, 503);
  return data.lenders;
}

/** City (the district) and state of a pincode, or null when it is not known: then they are typed. */
export async function placeOfPincode(pincode: string): Promise<{ city: string; state: string } | null> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 8000);
  try {
    const found = await send<Loose>(`/integrations/pincode/${pincode}`, undefined, '', stop.signal);
    // The answer is "block, district". The district is kept, so two people of one city always compare equal.
    const city = String(found?.city || '').split(',').pop()?.trim() || '';
    const state = /^(leh|kargil)\b/i.test(city) ? 'Ladakh' : stateName(String(found?.state || ''));
    return city && state ? { city, state } : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

export const saveDraft = (body: unknown) => send<{ id?: number | string; public_id?: string }>('/add-lead/submit', body, 'Draft could not be saved. Please try again.');
export const loadLead = (id: string) => send<Loose>(`/leads/${encodeURIComponent(id)}`, undefined, 'The draft could not be opened.');
export const loadLoan = (id: string) => send<Loose>(`/loans/${encodeURIComponent(id)}`, undefined, 'The application could not be opened.');
/** Document types already on an earlier application; the server copies them to the new one. */
export async function savedDocumentTypes(loanId: string, leadId: string): Promise<string[]> {
  const rows = await send<Loose>(loanId ? `/loans/${encodeURIComponent(loanId)}/documents` : `/documents/lead/${encodeURIComponent(leadId)}`, undefined, 'Documents could not be loaded.');
  return (Array.isArray(rows) ? rows : rows?.documents || []).map((d: Loose) => String(d.document_type || ''));
}
export const createLoan = (body: unknown) => send<{ id: number | string; public_id?: string; loan_number?: string }>('/loans', body, 'The application could not be submitted. Please try again.');

/** One file, tried twice: a phone's connection can drop during a large upload. */
export async function uploadDocument(loanId: string | number, type: string, file: File) {
  const once = () => {
    const body = new FormData();
    body.append('document', file);
    body.append('document_type', type);
    body.append('loan_id', String(loanId));
    return send('/documents', body, 'The file could not be uploaded.');
  };
  try { await once(); } catch {
    await new Promise(r => setTimeout(r, 1500));
    await once();
  }
}

export type TeamUser = { id: number | string; full_name?: string; role?: string; team_members?: TeamUser[] };
export async function assignableUsers(isLoanOps: boolean): Promise<TeamUser[]> {
  const data = await send<Loose>(isLoanOps ? '/users/my-team/hierarchy' : '/users/hierarchy', undefined, 'Team could not be loaded.');
  const flat = new Map<string, TeamUser>();
  const walk = (list: TeamUser[]) => list.forEach(u => { if (!flat.has(String(u.id))) flat.set(String(u.id), u); if (Array.isArray(u.team_members)) walk(u.team_members); });
  walk(Array.isArray(data) ? data : []);
  return [...flat.values()];
}
