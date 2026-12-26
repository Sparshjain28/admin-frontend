// On mobile the Add Lead form shows one sub-screen at a time. Every field of a
// sub-screen sits inside an element marked `data-msub="<index>"`; the fields
// stay where they were, so the website's submit and validation run as before.

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * The first field of sub-screen `index` (inside `root`) that fails the
 * browser's own checks (required, type…). With `gear`, only that gear of the
 * sub-screen (elements marked `data-mgear="<gear>"`) is checked.
 */
export function firstInvalidField(root: HTMLElement | null, index: number, gear?: number): Field | null {
  if (!root) return null;
  const sub = `[data-msub="${index}"]`;
  const scopes = gear == null ? [sub] : [`${sub} [data-mgear="${gear}"]`, `${sub}[data-mgear="${gear}"]`];
  const fields = root.querySelectorAll<Field>(scopes.flatMap((sc) => [`${sc} input`, `${sc} select`, `${sc} textarea`]).join(", "));
  return Array.from(fields).find((f) => !f.disabled && !f.checkValidity()) ?? null;
}

/**
 * Class for a wrapper around grid items. `display: contents` keeps the wrapped
 * items in the grid, so the desktop layout is unchanged; on mobile only the
 * current sub-screen is shown.
 */
export const subScreenClass = (index: number, current: number) =>
  index === current ? "contents" : "max-md:hidden md:contents";

/**
 * Class for a wrapper around one block in a spaced stack (`space-y-*`). It stays
 * a normal block so the stack's spacing is unchanged on desktop.
 */
export const subBlockClass = (index: number, current: number) => (index === current ? "" : "max-md:hidden");

// The website's 7 steps grouped into the road's three stretches.
const STAGES = [
  { first: 1, last: 3 }, // Customer & car: details, vehicle, credit report
  { first: 4, last: 5 }, // Lender & income: lenders, income
  { first: 6, last: 7 }, // Docs & review: KYC, review
] as const;

/** Road progress (0 → 1) for website step `step`, on sub-screen `sub` of `subs`. */
export function journeyProgress(step: number, sub: number, subs: number): number {
  const stage = STAGES.findIndex((s) => step <= s.last);
  if (stage < 0) return 1;
  const { first, last } = STAGES[stage];
  const within = (step - first + sub / Math.max(1, subs)) / (last - first + 1);
  return (stage + within) / STAGES.length;
}
