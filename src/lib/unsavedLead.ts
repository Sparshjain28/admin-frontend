// The lead being filled in this tab, so leaving the form and coming back does not empty it.
// What was typed and the PAN / RC answers stay in the memory of the page, never in the browser's storage:
// a refresh before the server has the draft empties the form. The storage only holds the id of that draft.
// Both are for the signed-in user only and removed on sign out (see clearAuthStorage in lib/api).

export type LeadKind = 'new' | 'used' | 'cv' | 'tractor';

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

const inMemory = new Map<LeadKind, { userId: string; lead: UnsavedLead }>();

/** The product picked for a new lead, from the link of the form. */
export const leadKindOf = (params: URLSearchParams): LeadKind | null => {
  const caseType = params.get('case_type') || '';
  if (caseType === 'new_car_purchase') return 'new';
  if (params.get('car') === 'cv') return 'cv';
  if (params.get('car') === 'tractor') return 'tractor';
  return params.get('car') === 'used' || caseType.startsWith('used_car') ? 'used' : null;
};

export function readUnsavedLead(kind: LeadKind | null, userId: unknown): UnsavedLead | null {
  if (!kind) return null;
  const typed = inMemory.get(kind);
  if (typed) return typed.userId === String(userId) ? typed.lead : null;
  try {
    const saved = JSON.parse(sessionStorage.getItem(keyOf(kind)) || 'null');
    // An older version of the app kept the typed details here.
    if (saved?.lead?.form) sessionStorage.removeItem(keyOf(kind));
    const leadId = saved?.userId === String(userId) ? saved.lead?.leadId : undefined;
    return leadId ? { leadId: String(leadId) } : null;
  } catch {
    return null; // Storage blocked or unreadable: the form simply starts empty.
  }
}

export function writeUnsavedLead(kind: LeadKind, userId: unknown, lead: UnsavedLead) {
  clearUnsavedLead(kind);
  if (!lead.leadId) {
    inMemory.set(kind, { userId: String(userId), lead });
    return;
  }
  try {
    sessionStorage.setItem(keyOf(kind), JSON.stringify({ userId: String(userId), lead: { leadId: lead.leadId } }));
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

/** Drops the typed details of every lead from memory, on sign out. */
export const forgetTypedLeads = () => inMemory.clear();

export function clearUnsavedLead(kind: LeadKind) {
  inMemory.delete(kind);
  try {
    sessionStorage.removeItem(keyOf(kind));
  } catch {
    // Nothing was stored.
  }
}
