// Lender products (Used Car / New Car / CV-CE / Tractor) and how a branch stores them.
// Mirror of App-backend-main/src/utils/lenderProductCatalog.js — keep the two in step.
// - The lender has a product ON when its label is in banks.subcategory.
// - A branch serves a product's subproducts through tokens in its comma-separated `product` field.

export type ProductKey = 'used_car' | 'new_car' | 'cv_ce' | 'tractor';
export type SubproductKey = 'purchase' | 'refinance' | 'bt_topup';

export interface ProductDef {
  key: ProductKey;
  label: string;
  /** New Car Loan is a single product: its one token is always "purchase". */
  hasSubproducts: boolean;
  hasVehicleCategories: boolean;
  subproducts: Partial<Record<SubproductKey, string>>;
}

export const PRODUCTS: ProductDef[] = [
  {
    key: 'used_car', label: 'Used Car Loan', hasSubproducts: true, hasVehicleCategories: false,
    subproducts: { purchase: 'Used Car Purchase', refinance: 'Used Car Refinance Up', bt_topup: 'Used Car BT/Top Up' },
  },
  {
    key: 'new_car', label: 'New Car Loan', hasSubproducts: false, hasVehicleCategories: false,
    subproducts: { purchase: 'New Car Purchase' },
  },
  {
    key: 'cv_ce', label: 'CV/CE Loan', hasSubproducts: true, hasVehicleCategories: true,
    subproducts: { purchase: 'CV/CE Purchase', refinance: 'CV/CE Refinance', bt_topup: 'CV/CE BT/Top Up' },
  },
  {
    key: 'tractor', label: 'Tractor Loan', hasSubproducts: true, hasVehicleCategories: false,
    subproducts: { purchase: 'Tractor Purchase', refinance: 'Tractor Refinance', bt_topup: 'Tractor BT/Top Up' },
  },
];

export const SUBPRODUCT_LABELS: Record<SubproductKey, string> = { purchase: 'Purchase', refinance: 'Refinance', bt_topup: 'BT Topup' };
export const SUBPRODUCT_ORDER: SubproductKey[] = ['purchase', 'refinance', 'bt_topup'];
export const VEHICLE_CATEGORIES = ['LCV', 'LMV', 'LGV', 'MGV', 'SCV', 'ICV', 'HCV', 'CE', 'TRACTOR'] as const;

export const productDef = (key: string | null | undefined): ProductDef | undefined => PRODUCTS.find(p => p.key === key);
export const isProductKey = (key: string | null | undefined): key is ProductKey => Boolean(productDef(key));

const norm = (s: string) => s.toLowerCase().replace(/[-_/]/g, ' ').replace(/\s+/g, ' ').trim();
const splitTokens = (field: string | null | undefined) => String(field || '').split(',').map(t => t.trim()).filter(Boolean);

export function tokenProductKey(token: string): ProductKey | null {
  const t = norm(token);
  if (/^(cv ce|cv|ce)\b/.test(t)) return 'cv_ce';
  if (/^tractor\b/.test(t)) return 'tractor';
  if (t.includes('new car')) return 'new_car';
  if (t.includes('used car')) return 'used_car';
  return null;
}

function tokenSubproduct(token: string): SubproductKey | null {
  const t = norm(token);
  if (t.includes('top up') || /\bbt\b/.test(t) || t.includes('balance transfer')) return 'bt_topup';
  if (t.includes('refinance')) return 'refinance';
  if (t.includes('purchase')) return 'purchase';
  return null;
}

/** The subproducts a branch has ticked for one product, in display order. */
export function subproductsOf(productField: string | null | undefined, key: ProductKey): SubproductKey[] {
  const found = new Set(splitTokens(productField).filter(t => tokenProductKey(t) === key).map(tokenSubproduct));
  return SUBPRODUCT_ORDER.filter(sub => found.has(sub) && productDef(key)?.subproducts[sub]);
}

export const branchServesProduct = (productField: string | null | undefined, key: ProductKey) => subproductsOf(productField, key).length > 0;

/** "Used Car Loan" etc. in the lender's subcategory list (case-insensitive, also "Used Car" alone). */
export function lenderHasProduct(subcategory: unknown, key: ProductKey): boolean {
  const list = Array.isArray(subcategory) ? subcategory : [];
  const def = productDef(key)!;
  const want = norm(def.label).replace(/ loan$/, '');
  return list.some(s => norm(String(s)).replace(/ loan$/, '') === want);
}

export const lenderProducts = (subcategory: unknown): ProductDef[] => PRODUCTS.filter(p => lenderHasProduct(subcategory, p.key));

/** "Purchase · Refinance · BT Topup" for a set of subproducts. */
export const subproductText = (subs: SubproductKey[]) => subs.map(s => SUBPRODUCT_LABELS[s]).join(' · ');
