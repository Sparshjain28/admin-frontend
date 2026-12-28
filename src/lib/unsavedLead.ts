// The lead being filled in this tab, so leaving the form and coming back does not empty it.
// Kept in this tab only, for the signed-in user, and removed on sign out (see SESSION_DRAFT_KEYS in lib/api).

export type LeadKind = 'new' | 'used';

export type UnsavedLead = {
  /** Set once the server has the draft: the form then reopens that draft instead of the fields below. */
  leadId?: string;
  form?: Record<string, string>;
  // Answers of the checks already done, so they are not run (and paid for) again.
  panData?: unknown;
  rcData?: unknown;
  vehicleAge?: string;
  financeStatus?: string;
  panLookupFailed?: boolean;
  rcLookupFailed?: boolean;
  creditConsent?: { key: string; approved: boolean } | null;
};

const keyOf = (kind: LeadKind) => `unsaved_lead_${kind}`;

/** The product picked for a new lead, from the link of the form. */
export const leadKindOf = (params: URLSearchParams): LeadKind | null => {
  const caseType = params.get('case_type') || '';
  if (caseType === 'new_car_purchase') return 'new';
  return params.get('car') === 'used' || caseType.startsWith('used_car') ? 'used' : null;
};

export function readUnsavedLead(kind: LeadKind | null, userId: unknown): UnsavedLead | null {
  if (!kind) return null;
  try {
    const saved = JSON.parse(sessionStorage.getItem(keyOf(kind)) || 'null');
    return saved && saved.userId === String(userId) ? saved.lead : null;
  } catch {
    return null; // Storage blocked or unreadable: the form simply starts empty.
  }
}

export function writeUnsavedLead(kind: LeadKind, userId: unknown, lead: UnsavedLead) {
  try {
    sessionStorage.setItem(keyOf(kind), JSON.stringify({ userId: String(userId), lead }));
  } catch {
    // Storage blocked or full: the form still works, it just cannot be reopened.
  }
}

// The `newLead` mark of the last product-card link that opened the form in this tab.
const OPENED_KEY = 'add_lead_opened';

/**
 * A product card opens an empty form: its link carries a new `newLead` mark, seen here for the
 * first time, so what was kept is dropped. Coming back to the same page with the browser's Back
 * brings the same mark again, so the kept form is restored.
 */
export function startFreshIfNewMark(kind: LeadKind | null, mark: number) {
  if (!kind || !mark) return;
  try {
    if (sessionStorage.getItem(OPENED_KEY) === String(mark)) return;
    sessionStorage.setItem(OPENED_KEY, String(mark));
  } catch {
    return; // Storage blocked: nothing was kept either.
  }
  clearUnsavedLead(kind);
}

export function clearUnsavedLead(kind: LeadKind) {
  try {
    sessionStorage.removeItem(keyOf(kind));
  } catch {
    // Nothing was stored.
  }
}
