// Used Car case-type rules, ported from the public website
// (Fino new Web: frontend/src/pages/loans/UsedCarLoanForm.tsx — checkNameMatch,
// checkIsTaxi, evaluateLoanOptions — and lib/vehicleFinance.ts — isNotFinancedStatus).
// The Auto Loans app uses the same decision matrix. After the RC and PAN lookups,
// only the loan plans that fit the car are offered:
//
//   Private car:  same name + financed      -> BT / Top-up
//                 same name + not financed  -> Refinance
//                 other name + financed     -> Purchase, BT / Top-up
//                 other name + not financed -> Purchase, Refinance
//   Taxi / commercial:
//                 same name                 -> Refinance
//                 other name + financed     -> Purchase
//                 other name + not financed -> Purchase, Refinance

export type UsedCarCaseType = 'used_car_purchase' | 'used_car_refinance' | 'used_car_bt_topup';

type RcInfo = Record<string, unknown> | null | undefined;

/** PAN / credit-report name vs RC owner name (website `checkNameMatch`): titles ignored, first name (or initial) and 2+ words must match. */
export function checkNameMatch(panName: string, rcOwnerName: string): boolean {
  if (!panName || !rcOwnerName) return false;
  const rawClean1 = panName.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
  const rawClean2 = rcOwnerName.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
  if (rawClean1 === rawClean2) return true;

  const stopWords = new Set(['mr', 'mrs', 'ms', 'shri', 'smt', 'dr', 'shree', 'md', 'mohd']);
  const cleanTokens = (name: string) =>
    name
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 0 && !stopWords.has(t));

  const tokens1 = cleanTokens(panName);
  const tokens2 = cleanTokens(rcOwnerName);
  if (tokens1.length === 0 || tokens2.length === 0) return false;
  if (tokens1.join(' ') === tokens2.join(' ')) return true;

  const firstName1 = tokens1[0];
  const firstName2 = tokens2[0];
  const firstMatch = firstName1.length === 1 || firstName2.length === 1 ? firstName1[0] === firstName2[0] : firstName1 === firstName2;
  if (!firstMatch) return false;

  const matchingTokens = tokens1.filter((t) => tokens2.includes(t));
  const minTokens = Math.min(tokens1.length, tokens2.length);
  if (minTokens >= 2) return matchingTokens.length >= 2;
  return matchingTokens.length >= minTokens && firstMatch;
}

/** Taxi / commercial vehicle from the RC record (website `checkIsTaxi`). */
export function checkIsTaxi(info: RcInfo): boolean {
  if (!info) return false;
  if (info.is_taxi === true || info.isTaxi === true || info.is_commercial === true || info.isCommercial === true || info.taxi === true || info.commercial === true) {
    return true;
  }
  const keys = [
    'vehicle_class', 'vehicleClass', 'vehicle_class_desc', 'vehicle_class_description', 'class_description',
    'vehicle_category', 'vehicleCategory', 'category', 'class', 'rc_class', 'vehicle_type', 'vehicleType',
    'type', 'body_type', 'bodyType', 'use_type', 'usage', 'vch_catg', 'commercial', 'permit_type', 'permitType',
  ];
  const str = keys.map((k) => info[k]).filter(Boolean).join(' ').toLowerCase();
  return ['taxi', 'cab', 'commercial', 'transport', 'tourist', 'contract carriage', 'maxi'].some((w) => str.includes(w));
}

/** Finance-status text that means "no loan on this car" (website `isNotFinancedStatus`). */
export function isNotFinancedStatus(value: unknown): boolean {
  const text = String(value ?? '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  if (!text) return false;
  return /^(not|non|un)\s?(financed|hypothecated)\b/.test(text) || /^(no|none|nil|never|closed|noc)\b/.test(text);
}

/**
 * Whether the RC shows a loan on the car (website rule): the RC's own
 * `financed` flag, else its finance-status text, else whether a financer is named.
 * `financeStatus` is the status the Add Lead RC lookup already returned.
 */
export function isRcFinanced(rc: RcInfo, financeStatus?: string): boolean {
  const full = (rc?.full_rc_data as RcInfo) || {};
  const info: Record<string, unknown> = { ...full, ...(rc || {}) };
  if (typeof info.financed === 'boolean') return info.financed;
  if (info.is_financed === true || info.finance_status === true) return true;
  const financeRaw = String(info.finance_status || financeStatus || '').trim().toUpperCase();
  if (financeRaw) return !isNotFinancedStatus(financeRaw) && /ACTIVE|YES|FINANCED|HYPOTHECAT/.test(financeRaw);
  return Boolean(String(info.financer || '').trim());
}

/** The website's decision matrix, in the web app's case-type values (first = default). */
export function evaluateLoanOptions(isNameSame: boolean, isFinanced: boolean, isTaxi = false): UsedCarCaseType[] {
  if (isTaxi) {
    if (isNameSame) return ['used_car_refinance'];
    if (isFinanced) return ['used_car_purchase'];
    return ['used_car_purchase', 'used_car_refinance'];
  }
  if (isNameSame && isFinanced) return ['used_car_bt_topup'];
  if (isNameSame) return ['used_car_refinance'];
  if (isFinanced) return ['used_car_purchase', 'used_car_bt_topup'];
  return ['used_car_purchase', 'used_car_refinance'];
}

export const ALL_USED_CAR_CASE_TYPES: UsedCarCaseType[] = ['used_car_purchase', 'used_car_refinance', 'used_car_bt_topup'];

/**
 * The used-car loan plans to offer. With both names and the RC known, the
 * matrix decides (`fromData: true`); otherwise (RC or PAN lookup failed) every
 * plan stays open and the partner picks, as before.
 */
export function usedCarCaseOptions(panName: string, rc: RcInfo, financeStatus?: string) {
  const ownerName = String(rc?.owner_name || (rc?.full_rc_data as RcInfo)?.owner_name || '');
  if (!rc || !panName || !ownerName) {
    return { options: ALL_USED_CAR_CASE_TYPES, fromData: false, nameSame: false, financed: false, taxi: false };
  }
  const nameSame = checkNameMatch(panName, ownerName);
  const financed = isRcFinanced(rc, financeStatus);
  const taxi = checkIsTaxi(rc) || checkIsTaxi(rc.full_rc_data as RcInfo);
  return { options: evaluateLoanOptions(nameSame, financed, taxi), fromData: true, nameSame, financed, taxi };
}

/**
 * Product and plan to show for a saved case type, whichever spelling it was saved with:
 * "new_car_purchase" -> New Car / purchase, "Used Car BT/Top-up" -> Used Car / BT/Top-up, "Purchase" -> Used Car / Purchase.
 */
export function caseTypeLabel(caseType: unknown): { product: string; plan: string } {
  const text = String(caseType ?? '').replace(/_/g, ' ').trim();
  // Commercial vehicle: "cv_purchase" on a lead, "Commercial Vehicle-Purchase" on a loan.
  const cv = text.match(/^(?:cv(?![ /]*ce\b)|commercial vehicle)\b(?: loan)?[\s-]*(.*)$/i);
  if (cv) return { product: 'Commercial Vehicle', plan: cv[1] };
  const match = text.match(/^(new car|used car|two[ -]wheeler)(?: loan)?[\s-]*(.*)$/i);
  return match ? { product: match[1], plan: match[2] } : { product: 'Used Car', plan: text };
}

const PLAN_NAMES: Record<string, string> = { bttopup: 'BT/Top-up', topup: 'Top-up', bt: 'BT' };

/**
 * One readable name for a saved case type, for the listings:
 * "new_car_purchase" -> New Car (Purchase), "used_car_bt_topup" and "Used Car BT/Top-up" -> Used Car (BT/Top-up).
 * A type that names no car product or known plan is shown as it was saved, a missing one as a dash.
 */
export function caseTypeName(caseType: unknown): string {
  const saved = String(caseType ?? '').trim();
  if (!saved) return '—';
  const { product, plan } = caseTypeLabel(saved);
  const namesProduct = product === 'Commercial Vehicle' || /^(new|used)[ _]car|^two[ _-]wheeler/i.test(saved);
  if (!namesProduct && !/^(purchase|re-?finance|bt|top[ _-]?up|balance transfer)\b/i.test(plan)) return saved;
  const productName = product.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
  const planName = PLAN_NAMES[plan.toLowerCase().replace(/[^a-z]/g, '')] || `${plan.charAt(0).toUpperCase()}${plan.slice(1)}`;
  return planName ? `${productName} (${planName})` : productName;
}

type ListedLoan = { case_type?: string | null; maker_name?: string | null; maker_model?: string | null; model_variant_name?: string | null };

const withoutPrefix = (text: string, prefix: string) =>
  prefix && `${text} `.toLowerCase().startsWith(`${prefix} `.toLowerCase()) ? text.slice(prefix.length).trim() : text;

/**
 * Brand + model and variant of a new car loan, for the listings (a new car has no vehicle number to show).
 * The price list repeats the model in many variants ("Aura S Corporate"); it is said once. Null for any other loan.
 */
export function newCarName(loan: ListedLoan): { car: string; variant: string } | null {
  if (caseTypeLabel(loan.case_type).product.toLowerCase() !== 'new car') return null;
  const make = (loan.maker_name || '').trim();
  const model = withoutPrefix((loan.maker_model || '').trim(), make);
  const variant = withoutPrefix(withoutPrefix((loan.model_variant_name || '').trim(), make), model);
  const car = [make, model].filter(Boolean).join(' ');
  return car ? { car, variant } : null;
}
