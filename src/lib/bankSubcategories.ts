export const ALLOWED_BANK_LOAN_SUBCATEGORIES = [
  'New Car Loan',
  'Used Car Loan',
] as const;

const EXCLUDED_EXACT_TOKENS = new Set([
  'gold',
  'gold loan',
  'business',
  'business loan',
  'home',
  'home loan',
  'housing',
  'housing loan',
  'loan against property',
  'lap',
  'personal',
  'personal loan',
  'two wheeler',
  'two-wheeler',
  'two_wheeler',
  '2w',
  'credit card',
  'credit_card',
  'cc',
]);

const EXCLUDED_SUBSTRINGS = [
  'gold loan',
  'business loan',
  'home loan',
  'housing loan',
  'loan against property',
  'personal loan',
  'two wheeler',
  'two-wheeler',
  'credit card',
  'credit_card',
];

/**
 * Returns true when a bank or branch subcategory label represents a non-vehicle
 * retail loan or retired card product that must not be offered in selectors/filters.
 */
export function isExcludedRetailLoanSubcategory(value: unknown): boolean {
  const normalized = String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) return false;
  if (EXCLUDED_EXACT_TOKENS.has(normalized)) return true;
  return EXCLUDED_SUBSTRINGS.some(sub => normalized.includes(sub));
}

/**
 * Sanitizes bank subcategory values on edit/submit so retired retail loan tags
 * are cleanly stripped without breaking legacy bank records.
 */
export function filterEditableBankSubcategories(rawSubs: unknown): string[] {
  const arr = Array.isArray(rawSubs)
    ? rawSubs
    : (typeof rawSubs === 'string' && rawSubs.trim() ? [rawSubs] : []);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of arr) {
    const trimmed = String(item ?? '').trim();
    if (!trimmed || isExcludedRetailLoanSubcategory(trimmed) || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

/**
 * Builds dropdown options for Product Management from a lender's bank subcategories,
 * normalizing car aliases while blocking excluded non-vehicle retail tags.
 */
export function buildAllowedProductSubcategoryOptions(
  rawBankSubs: unknown
): { value: string; label: string }[] {
  const arr = Array.isArray(rawBankSubs)
    ? rawBankSubs
    : (typeof rawBankSubs === 'string' && rawBankSubs.trim() ? [rawBankSubs] : []);
  const seen = new Set<string>();
  const result: { value: string; label: string }[] = [];

  for (const item of arr) {
    const raw = String(item ?? '').trim();
    if (!raw || isExcludedRetailLoanSubcategory(raw)) continue;
    const lower = raw.toLowerCase();
    let value: string;
    if (lower.includes('used car') || lower === 'ucl') {
      value = 'Used Car Loan';
    } else if (lower.includes('new car')) {
      value = 'New Car Loan';
    } else {
      value = raw.charAt(0).toUpperCase() + raw.slice(1);
    }
    if (!seen.has(value)) {
      seen.add(value);
      result.push({ value, label: value });
    }
  }

  return result;
}

/**
 * Normalizes a raw bank/branch product tag into a display subcategory filter label,
 * returning null for excluded retail loan / credit card labels.
 */
export function normalizeBranchSubcategoryLabel(raw: unknown): string | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed || isExcludedRetailLoanSubcategory(trimmed)) return null;
  const lower = trimmed.toLowerCase();
  if (lower.includes('used car') || lower.includes('ucl')) return 'Used Car Loan';
  if (lower.includes('new car')) return 'New Car Loan';
  return trimmed;
}

interface CollectSubcategoriesParams {
  bankSubcategory?: unknown;
  selectedCategory: string;
  branches: Array<Record<string, any>>;
}

/**
 * Builds deduplicated subcategory filter options for Bank Management & BranchFormTable,
 * preserving car/vehicle tags while suppressing excluded retail loan options.
 */
export function collectBankFilterSubcategories({
  bankSubcategory,
  selectedCategory,
  branches,
}: CollectSubcategoriesParams): string[] {
  if (!selectedCategory || selectedCategory === 'all') return [];

  const subSet = new Set<string>();
  const bSubs = Array.isArray(bankSubcategory)
    ? bankSubcategory
    : (bankSubcategory ? [bankSubcategory] : []);
  bSubs.forEach(s => {
    const label = normalizeBranchSubcategoryLabel(s);
    if (label) subSet.add(label);
  });

  if (selectedCategory.toLowerCase() === 'loan') {
    subSet.add('Used Car Loan');
    subSet.add('New Car Loan');
  }

  branches.forEach(b => {
    if (b.product) {
      String(b.product)
        .split(',')
        .map(p => p.trim())
        .forEach(p => {
          const label = normalizeBranchSubcategoryLabel(p);
          if (label) subSet.add(label);
        });
    }
    if (b.used_car_purchase || b.used_car_refinance_up || b.used_car_bt_top_up) {
      subSet.add('Used Car Loan');
    }
    if (b.new_car_purchase) {
      subSet.add('New Car Loan');
    }
  });

  return Array.from(subSet);
}
