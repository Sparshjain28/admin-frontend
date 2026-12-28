import type {
  BankInflowResponse,
  BillMappingWorkbenchResponse,
  SuggestedBillItem,
  TallyStatusInfo,
  TallyConfigInfo,
  TallyBillsResponse,
} from './types';
import { API_BASE_URL, API_URL, getAuthHeaders } from '@/lib/api';

export const API_BASE = API_URL;
export const FILE_ORIGIN = API_BASE_URL;

export function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    ...getAuthHeaders(),
    ...extra,
  };
}

export function buildDocumentUrl(filePath?: string | null): string {
  if (!filePath) return '';
  if (filePath.startsWith('http://') || filePath.startsWith('https://')) return filePath;
  const clean = filePath.startsWith('/') ? filePath : `/${filePath}`;
  return `${FILE_ORIGIN}${clean}`;
}

export function formatINR(value: number | string | null | undefined, withDecimals = true): string {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return withDecimals ? '₹0.00' : '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: withDecimals ? 2 : 0,
    maximumFractionDigits: withDecimals ? 2 : 0,
  }).format(num);
}

export function formatShortDate(dateValue?: string | null): string {
  if (!dateValue) return '-';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDayMonth(dateValue?: string | null): string {
  if (!dateValue) return '-';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
}

export function formatShortTime(dateValue?: string | null): string {
  if (!dateValue) return '';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    let errMsg = (data as { error?: string; message?: string }).error || (data as { message?: string }).message || `Request failed (${res.status})`;
    if (/html|502|offline|blocked|unreachable|econnrefused|etimedout/i.test(errMsg)) {
      errMsg = 'Tally is offline on the remote server';
    }
    throw new Error(errMsg);
  }
  return data as T;
}

export async function fetchTallyStatus(): Promise<TallyStatusInfo> {
  const res = await fetch(`${API_BASE}/accountant/tally/status`, {
    headers: authHeaders(),
  });
  return parseJson<TallyStatusInfo>(res);
}

export async function fetchTallyConfig(): Promise<TallyConfigInfo> {
  const res = await fetch(`${API_BASE}/accountant/tally/config`, {
    headers: authHeaders(),
  });
  return parseJson<TallyConfigInfo>(res);
}

export async function updateTallyConfig(payload: { tally_url: string; company_name?: string }): Promise<{
  success: boolean;
  connected: boolean;
  connectionReason?: string;
  companyFound?: string;
  tallyUrl?: string;
  message?: string;
}> {
  const res = await fetch(`${API_BASE}/accountant/tally/config`, {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function toggleTallyConnection(stop?: boolean): Promise<{
  success: boolean;
  isStopped: boolean;
  connected: boolean;
  message: string;
}> {
  const res = await fetch(`${API_BASE}/accountant/tally/toggle-stop`, {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ stop }),
  });
  return parseJson(res);
}

export async function syncPendingTally(): Promise<{
  success: boolean;
  message: string;
  result?: {
    total: number;
    synced: number;
    failed: number;
    details: Array<{ folioId: number; billNumber: string; success: boolean; error?: string }>;
  };
}> {
  const res = await fetch(`${API_BASE}/accountant/tally/sync-pending`, {
    method: 'POST',
    headers: authHeaders(),
  });
  return parseJson(res);
}

/** Receiving bank accounts (from the database; server fallback TALLY_RECEIVING_BANK_LEDGERS). */
export async function fetchReceivingAccounts(): Promise<string[]> {
  const res = await fetch(`${API_BASE}/accountant/receiving-accounts`, {
    headers: authHeaders(),
  });
  const data = await parseJson<{ bankAccounts?: string[] }>(res);
  return Array.isArray(data?.bankAccounts) ? data.bankAccounts : [];
}

export async function fetchBankInflowFolios(): Promise<BankInflowResponse> {
  const res = await fetch(`${API_BASE}/accountant/bank-inflow/folios`, {
    headers: authHeaders(),
  });
  return parseJson<BankInflowResponse>(res);
}

export async function checkFolioUtr(utr: string): Promise<{ unique: boolean; existingFolio?: { id: number; bill_number: string; lender_name?: string } | null }> {
  const res = await fetch(
    `${API_BASE}/accountant/folios/check-utr?utr=${encodeURIComponent(utr)}`,
    { headers: authHeaders() }
  );
  return parseJson(res);
}

export async function searchLoansForLinking(q: string): Promise<Array<{ id: number; customer_name?: string; applicant_name?: string; loan_number?: string; mobile?: string; financier_name?: string }>> {
  const res = await fetch(`${API_BASE}/loans/search?q=${encodeURIComponent(q)}`, {
    headers: authHeaders(),
  });
  const data = await parseJson<unknown>(res);
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object' && Array.isArray((data as { loans?: unknown[] }).loans)) {
    return (data as { loans: Array<{ id: number; customer_name?: string; applicant_name?: string; loan_number?: string; mobile?: string; financier_name?: string }> }).loans;
  }
  return [];
}

export async function createBankCreditFolio(formData: FormData) {
  const res = await fetch(`${API_BASE}/accountant/folios/bank-credit`, {
    method: 'POST',
    headers: authHeaders(),
    body: formData,
  });
  return parseJson<{ message: string }>(res);
}

export async function adminVerifyBankFolio(folioId: number, action: 'approve' | 'reject', adminRemarks = '') {
  const res = await fetch(`${API_BASE}/accountant/folios/${folioId}/admin-verify`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ action, admin_remarks: adminRemarks }),
  });
  return parseJson<{ message: string }>(res);
}

export async function importBankStatementEntries(payload: {
  file_name: string;
  receiving_account: string;
  entries: Array<{
    credit_date: string;
    utr_reference: string;
    amount: number;
    lender_name: string;
    remitter_name?: string;
    is_bulk?: boolean;
  }>;
}) {
  const res = await fetch(`${API_BASE}/accountant/folios/import-statement`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJson<{
    message: string;
    inserted: number;
    skippedDuplicates: number;
    invalidCount: number;
    duplicates: Array<{ index: number; utr: string; existingBillNumber: string }>;
  }>(res);
}

export async function reverseBankFolio(folioId: number, reason: string) {
  const res = await fetch(`${API_BASE}/accountant/folios/${folioId}/reverse`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ reason }),
  });
  return parseJson<{ message: string }>(res);
}

export async function fetchBillMappingWorkbench(): Promise<BillMappingWorkbenchResponse> {
  const res = await fetch(`${API_BASE}/accountant/bill-mapping/workbench`, {
    headers: authHeaders(),
  });
  return parseJson<BillMappingWorkbenchResponse>(res);
}

export async function fetchSuggestedBills(requestId: number, search = ''): Promise<{ suggestedBills: SuggestedBillItem[] }> {
  const res = await fetch(
    `${API_BASE}/accountant/bill-mapping/${requestId}/suggested-bills${search ? `?search=${encodeURIComponent(search)}` : ''}`,
    { headers: authHeaders() }
  );
  return parseJson(res);
}

export async function updateBillMappingOcr(
  requestId: number,
  fields: Record<string, string | number>
) {
  const res = await fetch(`${API_BASE}/accountant/bill-mapping/${requestId}/ocr-fields`, {
    method: 'PATCH',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(fields),
  });
  return parseJson<{ message: string }>(res);
}

export async function allocateAndMapBill(
  requestId: number,
  payload: {
    folio_id: number;
    allocated_amount: number;
    remark: string;
    mpin?: string;
    override_reason?: string;
  }
) {
  // Security audit M-01: allocation needs the approval PIN; outside the variance tolerance (or on a lender
  // mismatch) an Admin must add an override reason.
  const body: Record<string, unknown> = { ...payload };
  if (!body.mpin) {
    const pin = (window.prompt('Enter your approval PIN to map this bill:') || '').trim();
    if (!pin) throw new Error('Approval PIN is required to map a bill.');
    body.mpin = pin;
  }
  let res = await fetch(`${API_BASE}/accountant/bill-mapping/${requestId}/allocate`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
  if (res.status === 409) {
    const peek = await res.clone().json().catch(() => ({} as { code?: string; error?: string }));
    if ((peek as { code?: string }).code === 'OVERRIDE_REASON_REQUIRED') {
      const reason = (window.prompt(`${(peek as { error?: string }).error}\n\nOverride reason (min 10 characters):`) || '').trim();
      if (reason.length >= 10) {
        res = await fetch(`${API_BASE}/accountant/bill-mapping/${requestId}/allocate`, {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ ...body, override_reason: reason }),
        });
      }
    }
  }
  return parseJson<{
    message: string;
    billNumber: string;
    allocatedAmount: number;
    remainingInSuspense: number;
    variance: number;
  }>(res);
}

export async function sendBackMappingRequest(requestId: number, reason: string) {
  const res = await fetch(`${API_BASE}/accountant/bill-mapping/${requestId}/send-back`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ reason }),
  });
  return parseJson<{ message: string }>(res);
}

export async function createAndMapBillFromDm(
  requestId: number,
  payload: {
    bill_number: string;
    lender_name: string;
    amount: number;
    sanctioned_amount?: number;
    pf_amount?: number;
    insurance_amount?: number;
    doc_charges?: number;
    bank_name?: string;
    utr_reference?: string;
    disbursement_date?: string;
    customer_name?: string;
    loan_account_number?: string;
    remark: string;
  }
) {
  const res = await fetch(`${API_BASE}/accountant/bill-mapping/${requestId}/create-and-map-bill`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJson<{
    success: boolean;
    message: string;
    folio: any;
    billNumber: string;
  }>(res);
}

export async function fetchTallyApprovedBills(): Promise<TallyBillsResponse> {
  const res = await fetch(`${API_BASE}/accountant/tally-bills`, {
    headers: authHeaders(),
  });
  return parseJson<TallyBillsResponse>(res);
}

export async function syncTallyBill(id: number): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${API_BASE}/accountant/tally-bills/${id}/sync`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
  });
  return parseJson<{ success: boolean; message: string }>(res);
}

export async function syncAllPendingTally(): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${API_BASE}/accountant/tally/sync-pending`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
  });
  return parseJson<{ success: boolean; message: string }>(res);
}

export async function deleteTallyBill(
  id: number,
  remark: string
): Promise<{ success: boolean; message: string; tallyCancelled?: boolean; vchNumber?: string }> {
  const res = await fetch(`${API_BASE}/accountant/tally-bills/${id}/delete`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ remark }),
  });
  return parseJson<{ success: boolean; message: string; tallyCancelled?: boolean; vchNumber?: string }>(res);
}



