import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  loadGoogleMaps, toLiteral, GOOGLE_MAP_ID, MAPS_AUTH_FAILED, MAPS_AUTH_MESSAGE, mapsAuthFailed,
  type MapsApi, type MarkerApi, type GMap, type GPolygon, type GCircle, type GMarker, type GPolyline,
  type FeatureLayer, type FeatureStyle, type Listener, type LatLngLiteral,
} from '@/lib/googleMaps';
import type { ServiceArea, Point, Zone } from '@/components/serviceAreaUtils';

// The Google map of the service-area editor: own zones (editable when selected), the bank's zones,
// state outlines, the branch and its km radius, the zone being drawn, the test marker, and the
// city / pincode boundaries (Google feature layers) that can be clicked to add them.

export type Kind = 'include' | 'exclude';
type Mode = 'pick' | 'draw' | 'test';

const COLORS: Record<Kind, { stroke: string; fill: string }> = {
  include: { stroke: '#16a34a', fill: '#22c55e' },
  exclude: { stroke: '#dc2626', fill: '#ef4444' },
};
const PICKED = '#2563eb';

export interface PickedFeatures { cityId?: string; pincodeId?: string; at: Point }

interface Options {
  containerRef: RefObject<HTMLDivElement | null>;
  start: { center: LatLngLiteral; zoom: number };
  branch: { lat: number; lng: number; name: string; radiusKm: number } | null;
  area: ServiceArea;
  bankArea: ServiceArea | null;
  stateOutlines: Point[][];
  /** Draw the state outlines as selected serviceable areas (green) instead of a faint guide line. */
  stateOutlinesSelected?: boolean;
  selected: { kind: Kind; index: number } | null;
  mode: Mode;
  drawingKind: Kind | null;
  draft: Point[];
  /** A boundary found in the search, shown (and zoomed to) before it is added. */
  preview: Zone[] | null;
  check: { lat: number; lng: number; serviceable: boolean } | null;
  picked: { cityId?: string; pincodeId?: string } | null;
  /** Place ids of pincodes added from the map, so they can be coloured. */
  pincodePlaceIds: Record<Kind, string[]>;
  onMapClick: (p: Point) => void;
  onPick: (p: PickedFeatures) => void;
  onZoneClick: (kind: Kind, index: number) => void;
  onZoneEdit: (kind: Kind, index: number, points: Point[]) => void;
}

const ll = ([lat, lng]: Point): LatLngLiteral => ({ lat, lng });
const pt = (p: LatLngLiteral): Point => [p.lat, p.lng];

export function useServiceAreaMap(o: Options) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const api = useRef<{ maps: MapsApi; marker: MarkerApi } | null>(null);
  const map = useRef<GMap | null>(null);
  const layers = useRef<{ city: FeatureLayer; pincode: FeatureLayer } | null>(null);
  const radiusCircle = useRef<GCircle | null>(null);
  const latest = useRef(o);
  latest.current = o;
  const hovered = useRef<{ city?: string; pincode?: string }>({});
  const pending = useRef<{ cityId?: string; pincodeId?: string; at?: Point; timer?: number }>({});

  // Load the API and make the map, once.
  useEffect(() => {
    let cancelled = false;
    const listeners: Listener[] = [];
    const onAuthFailed = () => setError(MAPS_AUTH_MESSAGE);
    window.addEventListener(MAPS_AUTH_FAILED, onAuthFailed);
    loadGoogleMaps().then(loaded => {
      if (cancelled || !o.containerRef.current) return;
      if (mapsAuthFailed()) { setError(MAPS_AUTH_MESSAGE); return; }
      if (!GOOGLE_MAP_ID) { setError('Google Map ID is missing: set VITE_GOOGLE_MAP_ID in the frontend .env.'); return; }
      api.current = loaded;
      const m = new loaded.maps.Map(o.containerRef.current, {
        mapId: GOOGLE_MAP_ID, center: o.start.center, zoom: o.start.zoom,
        disableDoubleClickZoom: true, gestureHandling: 'greedy', streetViewControl: false, mapTypeControl: false, fullscreenControl: false, clickableIcons: false,
      });
      map.current = m;
      const city = m.getFeatureLayer('LOCALITY');
      const pincode = m.getFeatureLayer('POSTAL_CODE');
      layers.current = { city, pincode };
      if (!city.isAvailable || !pincode.isAvailable) {
        setError('City and pincode boundaries are not switched on for this map ID (Google map style → feature layers).');
      }

      // Drawing / testing: every click is a point, at once. A click on a styled boundary (an added city,
      // say) reaches only that boundary's layer, and one on two layers reaches both, so take the point from
      // whichever event comes and skip the same point twice.
      let last = { key: '', at: 0 };
      const point = (p: Point) => {
        const key = p.join(',');
        if (key === last.key && Date.now() - last.at < 300) return;
        last = { key, at: Date.now() };
        latest.current.onMapClick(p);
      };
      // Picking: the map point and, from the feature layers, the city and pincode under it arrive as
      // separate events, so collect them for a moment.
      const settle = () => {
        const p = pending.current;
        pending.current = {};
        if (p.at && (p.cityId || p.pincodeId)) latest.current.onPick({ cityId: p.cityId, pincodeId: p.pincodeId, at: p.at });
      };
      const queue = () => { if (!pending.current.timer) pending.current.timer = window.setTimeout(settle, 80); };
      listeners.push(m.addListener('click', e => {
        if (!e.latLng) return;
        if (latest.current.mode !== 'pick') { point(pt(toLiteral(e.latLng))); return; }
        pending.current.at = pt(toLiteral(e.latLng));
        queue();
      }));
      const featureClick = (key: 'cityId' | 'pincodeId') => (e: { features: { placeId: string }[]; latLng?: { lat(): number; lng(): number } | null }) => {
        if (latest.current.mode !== 'pick') { if (e.latLng) point(pt(toLiteral(e.latLng))); return; }
        pending.current[key] = e.features[0]?.placeId;
        if (!pending.current.at && e.latLng) pending.current.at = pt(toLiteral(e.latLng));
        queue();
      };
      listeners.push(city.addListener('click', featureClick('cityId')));
      listeners.push(pincode.addListener('click', featureClick('pincodeId')));

      // Hover outline, only while picking.
      const hover = (key: 'city' | 'pincode') => (e: { features: { placeId: string }[] }) => {
        if (latest.current.mode !== 'pick') return;
        const id = e.features[0]?.placeId;
        if (hovered.current[key] === id) return;
        hovered.current = { ...hovered.current, [key]: id };
        restyle();
      };
      listeners.push(m.addListener('mousemove', () => {
        if (!hovered.current.city && !hovered.current.pincode) return;
        hovered.current = {};
        restyle();
      }));
      listeners.push(city.addListener('mousemove', hover('city')));
      listeners.push(pincode.addListener('mousemove', hover('pincode')));
      setReady(true);
    }).catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Google Maps could not be loaded.'); });
    return () => {
      cancelled = true;
      window.removeEventListener(MAPS_AUTH_FAILED, onAuthFailed);
      listeners.forEach(l => l.remove());
      if (pending.current.timer) window.clearTimeout(pending.current.timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Colours of cities and pincodes: added ones, the one just clicked, and the one under the mouse.
  function restyle() {
    const l = layers.current;
    if (!l) return;
    const { area, picked, pincodePlaceIds } = latest.current;
    const cityKind = (id: string): Kind | null =>
      area.exclude_cities.some(c => c.place_id === id) ? 'exclude' : area.include_cities.some(c => c.place_id === id) ? 'include' : null;
    const pinKind = (id: string): Kind | null =>
      pincodePlaceIds.exclude.includes(id) ? 'exclude' : pincodePlaceIds.include.includes(id) ? 'include' : null;
    const style = (kind: Kind | null, isPicked: boolean, isHovered: boolean, weight: number): FeatureStyle | null => {
      if (isPicked) return { strokeColor: PICKED, strokeWeight: weight + 1.5, fillColor: PICKED, fillOpacity: 0.12 };
      if (kind) return { strokeColor: COLORS[kind].stroke, strokeWeight: weight, fillColor: COLORS[kind].fill, fillOpacity: kind === 'exclude' ? 0.25 : 0.15 };
      if (isHovered) return { strokeColor: '#475569', strokeWeight: 1.5, fillColor: '#64748b', fillOpacity: 0.06 };
      // Google only reports clicks on styled boundaries, so every one gets an invisible fill while picking.
      return latest.current.mode === 'pick' ? { fillColor: '#ffffff', fillOpacity: 0.01, strokeOpacity: 0 } : null;
    };
    l.city.style = ({ feature }) => style(cityKind(feature.placeId), picked?.cityId === feature.placeId, hovered.current.city === feature.placeId, 2.5);
    l.pincode.style = ({ feature }) => style(pinKind(feature.placeId), picked?.pincodeId === feature.placeId, hovered.current.pincode === feature.placeId, 1.5);
  }
  useEffect(() => {
    if (ready) restyle();
  }, [ready, o.area.include_cities, o.area.exclude_cities, o.picked, o.pincodePlaceIds]);

  useEffect(() => {
    if (!map.current) return;
    if (o.mode !== 'pick' && (hovered.current.city || hovered.current.pincode)) { hovered.current = {}; restyle(); }
    map.current.setOptions({ draggableCursor: o.mode === 'pick' ? null : 'crosshair' });
  }, [ready, o.mode]);

  // Branch pin and its km radius.
  useEffect(() => {
    const a = api.current, m = map.current;
    if (!ready || !a || !m || !o.branch) return;
    const pin = new a.marker.PinElement({ background: '#0024A2', borderColor: '#001a75', glyphColor: '#fff', scale: 0.9 });
    const marker: GMarker = new a.marker.AdvancedMarkerElement({ map: m, position: { lat: o.branch.lat, lng: o.branch.lng }, title: o.branch.name, content: pin.element });
    const circle = o.branch.radiusKm > 0
      ? new a.maps.Circle({ map: m, center: { lat: o.branch.lat, lng: o.branch.lng }, radius: o.branch.radiusKm * 1000, strokeColor: '#0024A2', strokeOpacity: 0.7, strokeWeight: 1.5, fillOpacity: 0, clickable: false })
      : null;
    radiusCircle.current = circle;
    const b = circle?.getBounds();
    if (b) m.fitBounds(b, 20);
    return () => { marker.map = null; circle?.setMap(null); radiusCircle.current = null; };
  }, [ready, o.branch?.lat, o.branch?.lng, o.branch?.radiusKm, o.branch?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  // State outlines (OpenStreetMap) and the bank's zones, faint and not clickable.
  useEffect(() => {
    const a = api.current, m = map.current;
    if (!ready || !a || !m) return;
    const shapes: GPolygon[] = [];
    const look = o.stateOutlinesSelected
      ? { strokeColor: COLORS.include.stroke, strokeOpacity: 0.9, strokeWeight: 2, fillColor: COLORS.include.fill, fillOpacity: 0.12 }
      : { strokeColor: '#2563eb', strokeOpacity: 0.8, strokeWeight: 1.5, fillColor: '#3b82f6', fillOpacity: 0.03 };
    o.stateOutlines.forEach(points => shapes.push(new a.maps.Polygon({ map: m, paths: points.map(ll), ...look, clickable: false, zIndex: 1 })));
    if (o.stateOutlinesSelected && o.stateOutlines.length) {
      const b = new a.maps.LatLngBounds();
      o.stateOutlines.forEach(points => points.forEach(pt => b.extend(ll(pt))));
      m.fitBounds(b, 20);
    }
    (['include', 'exclude'] as Kind[]).forEach(kind => (o.bankArea?.[kind === 'include' ? 'include_polygons' : 'exclude_polygons'] || []).forEach(z => shapes.push(new a.maps.Polygon({
      map: m, paths: z.points.map(ll), strokeColor: COLORS[kind].stroke, strokeOpacity: 0.5, strokeWeight: 1, fillColor: COLORS[kind].fill, fillOpacity: 0.06, clickable: false, zIndex: 2,
    }))));
    return () => shapes.forEach(s => s.setMap(null));
  }, [ready, o.stateOutlines, o.stateOutlinesSelected, o.bankArea]);

  // Own zones. The selected one is editable: drag its corners, or the middle of an edge to add one.
  useEffect(() => {
    const a = api.current, m = map.current;
    if (!ready || !a || !m) return;
    const shapes: GPolygon[] = [];
    const listeners: Listener[] = [];
    const zones: Record<Kind, Zone[]> = { include: o.area.include_polygons, exclude: o.area.exclude_polygons };
    (['include', 'exclude'] as Kind[]).forEach(kind => {
      zones[kind].forEach((zone, index) => {
        const isSelected = o.selected?.kind === kind && o.selected.index === index && o.mode === 'pick';
        const poly = new a.maps.Polygon({
          map: m, paths: zone.points.map(ll), strokeColor: COLORS[kind].stroke, strokeWeight: isSelected ? 3 : 2,
          fillColor: COLORS[kind].fill, fillOpacity: kind === 'exclude' ? 0.28 : 0.18, editable: isSelected, clickable: o.mode === 'pick', zIndex: isSelected ? 5 : 3,
        });
        listeners.push(poly.addListener('click', () => latest.current.onZoneClick(kind, index)));
        if (isSelected) {
          const path = poly.getPath();
          const changed = () => latest.current.onZoneEdit(kind, index, path.getArray().map(p => pt(toLiteral(p))));
          listeners.push(path.addListener('set_at', changed), path.addListener('insert_at', changed), path.addListener('remove_at', changed));
        }
        shapes.push(poly);
      });
    });
    return () => { listeners.forEach(l => l.remove()); shapes.forEach(s => s.setMap(null)); };
  }, [ready, o.area.include_polygons, o.area.exclude_polygons, o.selected, o.mode]);

  // The zone being drawn: its line and a dot on each corner.
  useEffect(() => {
    const a = api.current, m = map.current;
    if (!ready || !a || !m || !o.drawingKind || o.draft.length === 0) return;
    const c = COLORS[o.drawingKind];
    const line: GPolygon | GPolyline = o.draft.length >= 3
      ? new a.maps.Polygon({ map: m, paths: o.draft.map(ll), strokeColor: c.stroke, strokeWeight: 2, fillColor: c.fill, fillOpacity: 0.15, clickable: false, zIndex: 6 })
      : new a.maps.Polyline({ map: m, path: o.draft.map(ll), strokeColor: c.stroke, strokeWeight: 2, clickable: false, zIndex: 6 });
    const dots = o.draft.map(p => {
      const dot = document.createElement('div');
      dot.style.cssText = `width:10px;height:10px;border-radius:50%;background:#fff;border:2px solid ${c.stroke};transform:translateY(5px)`;
      return new a.marker.AdvancedMarkerElement({ map: m, position: ll(p), content: dot });
    });
    return () => { line.setMap(null); dots.forEach(d => { d.map = null; }); };
  }, [ready, o.draft, o.drawingKind]);

  // Search preview: blue outline, and the map moves to it.
  useEffect(() => {
    const a = api.current, m = map.current;
    if (!ready || !a || !m || !o.preview?.length) return;
    const shapes = o.preview.map(z => new a.maps.Polygon({
      map: m, paths: z.points.map(ll), strokeColor: PICKED, strokeWeight: 2.5, fillColor: PICKED, fillOpacity: 0.1, clickable: false, zIndex: 4,
    }));
    let bounds = new a.maps.LatLngBounds();
    o.preview.forEach(z => z.points.forEach(p => { bounds = bounds.extend(ll(p)); }));
    if (!bounds.isEmpty()) m.fitBounds(bounds, 30);
    return () => shapes.forEach(s => s.setMap(null));
  }, [ready, o.preview]);

  // Test result pin.
  useEffect(() => {
    const a = api.current, m = map.current;
    if (!ready || !a || !m || !o.check) return;
    const color = o.check.serviceable ? '#16a34a' : '#dc2626';
    const pin = new a.marker.PinElement({ background: color, borderColor: '#fff', glyphColor: '#fff' });
    const marker = new a.marker.AdvancedMarkerElement({
      map: m, position: { lat: o.check.lat, lng: o.check.lng }, title: o.check.serviceable ? 'Serviceable' : 'Not serviceable', content: pin.element,
    });
    return () => { marker.map = null; };
  }, [ready, o.check]);

  const goTo = (lat: number, lng: number, zoom: number) => {
    map.current?.setCenter({ lat, lng });
    map.current?.setZoom(zoom);
  };
  const fitPoints = (points: Point[], withRadius = false) => {
    const a = api.current, m = map.current;
    if (!a || !m || points.length === 0) return;
    let bounds = new a.maps.LatLngBounds();
    points.forEach(p => bounds.extend(ll(p)));
    const r = withRadius ? radiusCircle.current?.getBounds() : null;
    if (r) bounds = bounds.union(r);
    m.fitBounds(bounds, 30);
  };
  const zoom = () => map.current?.getZoom() ?? 5;

  return { ready, error, goTo, fitPoints, zoom };
}
