// Calls for the Lender → Product → Branch admin, with the logged-in user's token.
import { API_URL, API_BASE_URL, getAuthHeaders } from '@/lib/api';
import { getJson } from '@/components/serviceAreaApi';
import type { RawArea } from '@/components/serviceAreaUtils';
import type { ProductKey, SubproductKey } from './productCatalog';

const API = API_URL;
export const API_ORIGIN = API_BASE_URL;
const authHeader = getAuthHeaders;

export interface Lender {
  id: number;
  name: string;
  logo_url: string | null;
  status: string;
  category: string[] | null;
  subcategory: string[] | null;
  branch_count?: number;
}

export interface LenderBranch {
  id: number;
  bank_id: number;
  branch_name: string;
  state: string | null;
  location: string | null;
  geo_limit: string | null;
  product: string | null;
  sales_manager_name: string | null;
  sales_manager_mobile: string | null;
  sales_manager_email: string | null;
  area_sales_manager_name: string | null;
  area_sales_manager_mobile: string | null;
  area_sales_manager_email: string | null;
  vehicle_categories: string[] | null;
  status: string;
  latitude: number | string | null;
  longitude: number | string | null;
}

export interface BranchSave {
  branch_name: string;
  location: string;
  state?: string | null;
  geo_limit: string;
  status: string;
  product_key: ProductKey;
  subproducts: SubproductKey[];
  vehicle_categories?: string[];
  sales_manager_name: string;
  sales_manager_mobile: string;
  sales_manager_email: string;
  area_sales_manager_name: string;
  area_sales_manager_mobile: string;
  area_sales_manager_email: string;
}

export const logoUrl = (path: string | null | undefined) => (!path ? null : /^https?:/.test(path) ? path : `${API_ORIGIN}${path}`);

export const fetchLenders = (): Promise<Lender[]> => getJson('/banks?include=counts');
export const fetchLender = (id: number | string): Promise<Lender> => getJson(`/banks/${id}`);
export const fetchBranches = (bankId: number | string): Promise<LenderBranch[]> => getJson(`/banks/${bankId}/branches`);

async function sendForm(path: string, method: 'POST' | 'PUT', form: FormData) {
  const res = await fetch(`${API}${path}`, { method, headers: authHeader(), body: form });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || 'Request failed');
  return data;
}

/** Name / status / logo. Only the fields given are changed. */
export async function saveLender(id: number | null, fields: { name?: string; status?: string; logo?: File | null; subcategory?: string[]; category?: string[] }) {
  const form = new FormData();
  if (fields.name !== undefined) form.append('name', fields.name);
  if (fields.status !== undefined) form.append('status', fields.status);
  if (fields.logo) form.append('logo', fields.logo);
  if (fields.subcategory !== undefined) form.append('subcategory', JSON.stringify(fields.subcategory));
  if (fields.category !== undefined) form.append('category', JSON.stringify(fields.category));
  const data = await sendForm(id ? `/banks/${id}` : '/banks', id ? 'PUT' : 'POST', form);
  return (id ?? data?.bankId) as number;
}

export const saveBranch = (bankId: number | string, branchId: number | null, body: BranchSave): Promise<LenderBranch> =>
  getJson(branchId ? `/banks/${bankId}/branches/${branchId}` : `/banks/${bankId}/branches`, {
    method: branchId ? 'PUT' : 'POST', body: JSON.stringify(body),
  });

export const fetchBranchArea = (bankId: number | string, branchId: number) =>
  getJson(`/banks/${bankId}/branches/${branchId}/service-area`) as Promise<{ area: RawArea; bank_area: RawArea | null }>;
export const saveBranchArea = (bankId: number | string, branchId: number, area: RawArea) =>
  getJson(`/banks/${bankId}/branches/${branchId}/service-area`, { method: 'PUT', body: JSON.stringify({ area, apply_to: 'branch' }) });
/** Which branches of the lender have their own area (for the "Map area" badges). */
export const fetchAreaBranchIds = async (bankId: number | string): Promise<number[]> =>
  ((await getJson(`/banks/${bankId}/service-areas`)) as { branch_ids: number[] }).branch_ids || [];

export const fetchProductArea = (bankId: number | string, productKey: ProductKey) =>
  getJson(`/banks/${bankId}/products/${productKey}/service-area`) as Promise<{ area: RawArea }>;
export const saveProductArea = (bankId: number | string, productKey: ProductKey, area: RawArea) =>
  getJson(`/banks/${bankId}/products/${productKey}/service-area`, { method: 'PUT', body: JSON.stringify({ area }) });
