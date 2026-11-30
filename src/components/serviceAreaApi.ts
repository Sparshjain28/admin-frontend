// Calls to the service-area API, with the logged-in user's token.
import { API_URL } from '@/lib/api';

const API = API_URL;
const authHeader = () => ({ Authorization: `Bearer ${localStorage.getItem('auth_token')}` });

export const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message) || fallback;

export async function getJson(path: string, init?: RequestInit) {
  const res = await fetch(`${API}${path}`, { ...init, headers: { ...authHeader(), ...(init?.body ? { 'Content-Type': 'application/json' } : {}) } });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || 'Request failed');
  return data;
}

/** A city or pincode clicked on the Google map, as named by Google. */
export interface PlaceInfo { place_id: string; name: string; kind: 'city' | 'pincode' | 'other'; state: string | null; district: string | null; pincode: string | null }

export const fetchPlace = async (placeId: string): Promise<PlaceInfo> =>
  (await getJson(`/banks/geo/place?id=${encodeURIComponent(placeId)}`)).place;

/** A city picked from the list, with where it is. Rejects when Google has no boundary for it. */
export const fetchCity = async (name: string, state: string, district: string): Promise<PlaceInfo & { lat: number | null; lng: number | null }> =>
  (await getJson(`/banks/geo/city?${new URLSearchParams({ name, state, district })}`)).place;

/** The city and pincode area at a point, for a place picked in the search. */
export const fetchAreasAt = async (lat: number, lng: number): Promise<{ city: PlaceInfo | null; pincode: PlaceInfo | null }> =>
  getJson(`/banks/geo/at?lat=${lat}&lng=${lng}`);
