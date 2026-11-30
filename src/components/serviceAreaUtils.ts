// Helpers for the lender service-area editor. Zones are named polygons of [lat, lng] points.

export type Point = [number, number];
/** A named polygon. Older saved zones may be bare point arrays; normalizeArea converts them. */
export interface Zone { name: string; points: Point[] }
/** A city picked on the Google map. The backend matches it against the customer's Google address. */
export interface City { place_id: string; name: string; state: string }

export interface ServiceArea {
  include_states: string[];
  include_pincodes: string[];
  include_polygons: Zone[];
  exclude_pincodes: string[];
  exclude_polygons: Zone[];
  include_cities: City[];
  exclude_cities: City[];
}

export const EMPTY_AREA: ServiceArea = {
  include_states: [], include_pincodes: [], include_polygons: [], exclude_pincodes: [], exclude_polygons: [], include_cities: [], exclude_cities: [],
};

export const INDIAN_STATES = [
  'andhra pradesh', 'arunachal pradesh', 'assam', 'bihar', 'chhattisgarh', 'goa', 'gujarat', 'haryana',
  'himachal pradesh', 'jharkhand', 'karnataka', 'kerala', 'madhya pradesh', 'maharashtra', 'manipur',
  'meghalaya', 'mizoram', 'nagaland', 'odisha', 'punjab', 'rajasthan', 'sikkim', 'tamil nadu', 'telangana',
  'tripura', 'uttar pradesh', 'uttarakhand', 'west bengal',
  'andaman and nicobar islands', 'chandigarh', 'dadra and nagar haveli and daman and diu', 'delhi',
  'jammu and kashmir', 'ladakh', 'lakshadweep', 'puducherry',
];

export const titleCase = (s: string) => s.replace(/\b\w/g, c => c.toUpperCase()).replace(/\bAnd\b/g, 'and');

export const parsePincodes = (text: string) => Array.from(new Set(text.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean)));

export const hasAnyRule = (a: ServiceArea | null | undefined) => Boolean(a && (
  a.include_states.length || a.include_pincodes.length || a.include_polygons.length || a.include_cities.length
  || a.exclude_pincodes.length || a.exclude_polygons.length || a.exclude_cities.length
));

// What the API sends back; older zones may be bare point arrays.
type RawZone = Point[] | { name?: string; points?: Point[] } | null | undefined;
export interface RawArea {
  include_states?: string[];
  include_pincodes?: string[];
  include_polygons?: RawZone[];
  exclude_pincodes?: string[];
  exclude_polygons?: RawZone[];
  include_cities?: City[];
  exclude_cities?: City[];
}

const toZone = (z: RawZone): Zone => (Array.isArray(z) ? { name: '', points: z } : { name: z?.name || '', points: z?.points || [] });

export const normalizeArea = (a: RawArea | null | undefined): ServiceArea => ({
  include_states: a?.include_states || [],
  include_pincodes: a?.include_pincodes || [],
  include_polygons: (a?.include_polygons || []).map(toZone),
  exclude_pincodes: a?.exclude_pincodes || [],
  exclude_polygons: (a?.exclude_polygons || []).map(toZone),
  include_cities: a?.include_cities || [],
  exclude_cities: a?.exclude_cities || [],
});

// Display name of a zone: its own name, else "Zone 3".
export const zoneName = (z: Zone, index: number) => z.name || `Zone ${index + 1}`;
