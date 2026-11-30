// Loads the Google Maps JavaScript API once, with the browser key (VITE_GOOGLE_MAPS_KEY).
// The map ID carries the cloud style with the boundary feature layers (state, city, pincode).
// Only the parts of the API this app uses are typed here.

export const GOOGLE_MAP_ID = (import.meta.env.VITE_GOOGLE_MAP_ID as string | undefined) || '35b6fdc6c414e74344723eee';
const KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY as string | undefined;

export interface LatLngLiteral { lat: number; lng: number }
export interface GLatLng { lat(): number; lng(): number }
export interface Listener { remove(): void }
export interface GMouseEvent { latLng: GLatLng | null }
export interface GBounds { extend(p: LatLngLiteral): GBounds; union(b: GBounds): GBounds; isEmpty(): boolean }
export interface GPath { getArray(): GLatLng[]; addListener(event: 'set_at' | 'insert_at' | 'remove_at', cb: () => void): Listener }
export interface ShapeOptions {
  map?: GMap | null; strokeColor?: string; strokeOpacity?: number; strokeWeight?: number; fillColor?: string; fillOpacity?: number;
  clickable?: boolean; editable?: boolean; zIndex?: number;
}
export interface GPolygon { setMap(m: GMap | null): void; getPath(): GPath; addListener(event: 'click', cb: () => void): Listener }
export interface GPolyline { setMap(m: GMap | null): void; getPath(): GPath }
export interface GCircle { setMap(m: GMap | null): void; getBounds(): GBounds | null }
export interface GMarker { map: GMap | null }

export interface PlaceFeature { placeId: string }
export interface FeatureEvent { features: PlaceFeature[]; latLng?: GLatLng | null }
export interface FeatureStyle { strokeColor?: string; strokeOpacity?: number; strokeWeight?: number; fillColor?: string; fillOpacity?: number }
export interface FeatureLayer {
  isAvailable: boolean;
  style: ((o: { feature: PlaceFeature }) => FeatureStyle | null | undefined) | null;
  addListener(event: 'click' | 'mousemove', cb: (e: FeatureEvent) => void): Listener;
}
export type FeatureType = 'LOCALITY' | 'POSTAL_CODE' | 'ADMINISTRATIVE_AREA_LEVEL_1';

export interface GMap {
  setCenter(p: LatLngLiteral): void;
  setZoom(z: number): void;
  getZoom(): number | undefined;
  fitBounds(b: GBounds, padding?: number): void;
  setOptions(o: { draggableCursor?: string | null }): void;
  addListener(event: 'click' | 'mousemove', cb: (e: GMouseEvent) => void): Listener;
  getFeatureLayer(type: FeatureType): FeatureLayer;
}

export interface MapsApi {
  Map: new (el: HTMLElement, opts: Record<string, unknown>) => GMap;
  Polygon: new (opts: ShapeOptions & { paths: LatLngLiteral[] | LatLngLiteral[][] }) => GPolygon;
  Polyline: new (opts: ShapeOptions & { path: LatLngLiteral[] }) => GPolyline;
  Circle: new (opts: ShapeOptions & { center: LatLngLiteral; radius: number }) => GCircle;
  LatLngBounds: new () => GBounds;
}
export interface MarkerApi {
  AdvancedMarkerElement: new (opts: { map: GMap; position: LatLngLiteral; title?: string; content?: HTMLElement }) => GMarker;
  PinElement: new (opts: { background?: string; borderColor?: string; glyphColor?: string; scale?: number }) => { element: HTMLElement };
}

interface GoogleGlobal { maps?: { importLibrary(name: string): Promise<unknown> } }
type MapsWindow = Window & { google?: GoogleGlobal; gm_authFailure?: () => void } & Record<string, unknown>;

let loading: Promise<{ maps: MapsApi; marker: MarkerApi }> | null = null;
let authFailed = false;
export const MAPS_AUTH_FAILED = 'finonest:maps-auth-failed';
export const MAPS_AUTH_MESSAGE = 'Google refused the map key. Check its website restriction and that Maps JavaScript API is enabled.';
export const mapsAuthFailed = () => authFailed;

export function loadGoogleMaps(): Promise<{ maps: MapsApi; marker: MarkerApi }> {
  if (loading) return loading;
  const w = window as unknown as MapsWindow;
  loading = new Promise<void>((resolve, reject) => {
    if (w.google?.maps?.importLibrary) { resolve(); return; }
    if (!KEY) { reject(new Error('Google Maps key is missing: set VITE_GOOGLE_MAPS_KEY in the frontend .env.')); return; }
    const callback = '__finonestMapsReady';
    w[callback] = () => resolve();
    // Google calls this when the key is refused (wrong website, API not enabled, billing), often after the map is up.
    w.gm_authFailure = () => {
      authFailed = true;
      window.dispatchEvent(new Event(MAPS_AUTH_FAILED));
      reject(new Error(MAPS_AUTH_MESSAGE));
    };
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(KEY)}&v=weekly&loading=async&callback=${callback}`;
    script.async = true;
    script.onerror = () => reject(new Error('Google Maps could not be loaded. Check the internet connection.'));
    document.head.appendChild(script);
  }).then(async () => {
    const google = (window as unknown as MapsWindow).google!;
    const [core, maps, marker] = await Promise.all(['core', 'maps', 'marker'].map(name => google.maps!.importLibrary(name)));
    // LatLngBounds lives in the core library; the shapes and the map in maps.
    return { maps: { ...(core as object), ...(maps as object) } as MapsApi, marker: marker as MarkerApi };
  });
  loading.catch(() => { loading = null; });
  return loading;
}

export const toLiteral = (p: GLatLng): LatLngLiteral => ({ lat: Math.round(p.lat() * 1e6) / 1e6, lng: Math.round(p.lng() * 1e6) / 1e6 });
