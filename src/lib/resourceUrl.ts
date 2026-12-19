const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): boolean {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

/**
 * Prefer DB-backed UUID `public_id` for loan URLs (`/loans/:id`, `/loans/edit/:id`, etc.),
 * falling back cleanly to `loan_public_id` or numeric `id`.
 */
export function getLoanUrlId(loanOrId: any): string {
  if (loanOrId == null) return '';
  if (typeof loanOrId === 'string' || typeof loanOrId === 'number') {
    return String(loanOrId);
  }
  const candidate =
    loanOrId.public_id ||
    loanOrId.loan_public_id ||
    loanOrId.loan_application_status?.loan_public_id ||
    loanOrId.id ||
    loanOrId.loan_id ||
    loanOrId.loan_application_status?.loan_id;
  return candidate != null ? String(candidate) : '';
}

/**
 * Prefer DB-backed UUID `public_id` for lead URLs (`/leads/:id`),
 * falling back cleanly to `lead_public_id` or numeric `id`.
 */
export function getLeadUrlId(leadOrId: any): string {
  if (leadOrId == null) return '';
  if (typeof leadOrId === 'string' || typeof leadOrId === 'number') {
    return String(leadOrId);
  }
  const candidate =
    leadOrId.public_id ||
    leadOrId.lead_public_id ||
    leadOrId.leadPublicId ||
    leadOrId.id ||
    leadOrId.leadId ||
    leadOrId.lead_id;
  return candidate != null ? String(candidate) : '';
}

export function isNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { status?: number; response?: { status?: number }; message?: string };
  if (anyErr.status === 404 || anyErr.response?.status === 404) return true;
  const msg = String(anyErr.message || '').toLowerCase();
  return msg.includes('404') || msg.includes('not found');
}
