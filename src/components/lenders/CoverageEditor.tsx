import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Loader2, Check, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { fetchPlace, fetchAreasAt, fetchCity, errorText, getJson, type PlaceInfo } from '@/components/serviceAreaApi';
import { EMPTY_AREA, parsePincodes, type ServiceArea, type Zone, type Point, type City } from '@/components/serviceAreaUtils';
import { useServiceAreaMap, type PickedFeatures } from '@/components/useServiceAreaMap';
import ServiceAreaSearch from '@/components/ServiceAreaSearch';
import CoverageSidebar from './CoverageSidebar';
import { areaEntries, PickPanel, TestLocation, type Picked } from './coverageParts';
import { LenderPage, PageHeader, Panel, PrimaryButton, SecondaryButton, Note, muted } from './lenderUi';
import { cn } from '@/lib/utils';

// Figma 06 · Select serviceable area (include, green) and 09 · Non-serviceable areas (exclude, red).
// Edits one kind of rule of `initial`; the other kind is passed back untouched.

type Kind = 'include' | 'exclude';

// State boundaries (OpenStreetMap), fetched once per session for the outline of a whole-state rule.
const stateOutlineCache = new Map<string, Point[][]>();

interface Props {
  kind: Kind;
  heading: string;
  crumbs: ReactNode;
  title: string;
  subtitle: string;
  backLabel: string;
  primaryLabel: string;
  initial: ServiceArea;
  defaultState?: string;
  /** Branch pin and km radius on the map (serviceable area of a branch). */
  branchPin?: { lat: number; lng: number; name: string; radiusKm: number } | null;
  /** Request for "Test location", or null with the reason it is not available yet. */
  testRequest: (area: ServiceArea) => { bankId: number; body: Record<string, unknown> } | null;
  testUnavailable?: string;
  /** The primary action needs at least one area (include) or not (exclude: empty clears the list). */
  requireOne?: boolean;
  onCancel: () => void;
  onDone: (area: ServiceArea) => Promise<void> | void;
}

const keyOf = (kind: Kind) => ({
  zones: kind === 'include' ? 'include_polygons' : 'exclude_polygons',
  cities: kind === 'include' ? 'include_cities' : 'exclude_cities',
  pins: kind === 'include' ? 'include_pincodes' : 'exclude_pincodes',
} as const);

export default function CoverageEditor(p: Props) {
  const k = keyOf(p.kind);
  const [area, setArea] = useState<ServiceArea>(p.initial);
  const [tab, setTab] = useState<'areas' | 'test'>('areas');
  const [preview, setPreview] = useState<Zone[] | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [draft, setDraft] = useState<Point[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [picked, setPicked] = useState<(Picked & { cityId?: string; pincodeId?: string; around?: string }) | null>(null);
  const [pinText, setPinText] = useState(() => p.initial[keyOf(p.kind).pins].join(', '));
  const [pinIds, setPinIds] = useState<string[]>([]);
  const [check, setCheck] = useState<{ lat: number; lng: number; serviceable: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const mapEl = useRef<HTMLDivElement>(null);
  const [stateOutlines, setStateOutlines] = useState<Point[][]>([]);

  // Whole states have no polygon of their own: draw each state's boundary on the map.
  const states = p.kind === 'include' ? area.include_states : [];
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const st of states) {
        if (stateOutlineCache.has(st)) continue;
        try {
          const data = await getJson(`/banks/geo/area-search?q=${encodeURIComponent(`${st}, India`)}`);
          const hit = ((data.results || []) as { has_boundary: boolean; kind: string; polygons: Point[][] }[])
            .find(r => r.has_boundary && r.kind === 'boundary/administrative');
          stateOutlineCache.set(st, hit ? hit.polygons : []);
        } catch {
          stateOutlineCache.set(st, []);
        }
        if (cancelled) return;
      }
      if (cancelled) return;
      const outlines = states.flatMap(st => stateOutlineCache.get(st) || []);
      setStateOutlines(outlines);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [states.join('|')]);

  // The map shows only the kind being edited.
  const shown = useMemo<ServiceArea>(() => (p.kind === 'include'
    ? { ...EMPTY_AREA, include_states: area.include_states, include_pincodes: area.include_pincodes, include_polygons: area.include_polygons, include_cities: area.include_cities }
    : { ...EMPTY_AREA, exclude_pincodes: area.exclude_pincodes, exclude_polygons: area.exclude_polygons, exclude_cities: area.exclude_cities }), [area, p.kind]);
  const start = useMemo(() => (p.branchPin ? { center: { lat: p.branchPin.lat, lng: p.branchPin.lng }, zoom: 10 } : { center: { lat: 26.9, lng: 75.8 }, zoom: 7 }), [p.branchPin]);

  const update = (next: ServiceArea) => { setArea(next); setCheck(null); };
  const onPick = async ({ cityId, pincodeId }: PickedFeatures) => {
    setSelected(null);
    setPicked({ cityId, pincodeId, loading: true });
    const [city, pincode] = await Promise.all([
      cityId ? fetchPlace(cityId).catch(() => null) : null,
      pincodeId ? fetchPlace(pincodeId).catch(() => null) : null,
    ]);
    setPicked(cur => (cur && cur.cityId === cityId && cur.pincodeId === pincodeId ? { ...cur, city, pincode, loading: false } : cur));
  };

  const map = useServiceAreaMap({
    containerRef: mapEl, start, branch: p.branchPin || null, area: shown, bankArea: null, stateOutlines, stateOutlinesSelected: true,
    selected: selected === null ? null : { kind: p.kind, index: selected }, mode: drawing ? 'draw' : 'pick', drawingKind: drawing ? p.kind : null,
    draft, preview, check, picked: picked ? { cityId: picked.cityId, pincodeId: picked.pincodeId } : null,
    pincodePlaceIds: p.kind === 'include' ? { include: pinIds, exclude: [] } : { include: [], exclude: pinIds },
    onMapClick: pt => { if (drawing) setDraft(d => [...d, pt]); },
    onPick,
    onZoneClick: (_kind, index) => { setPicked(null); setSelected(index); },
    onZoneEdit: (_kind, index, points) => {
      if (points.length < 3) return;
      setArea(a => ({ ...a, [k.zones]: a[k.zones].map((z, i) => (i === index ? { ...z, points } : z)) }));
    },
  });

  const addZones = (zones: Zone[]) => { update({ ...area, [k.zones]: [...area[k.zones], ...zones] }); setPreview(null); map.fitPoints(zones.flatMap(z => z.points)); };
  const addPincode = (pin: string, placeId?: string) => {
    if (!area[k.pins].includes(pin)) {
      const pins = [...area[k.pins], pin];
      update({ ...area, [k.pins]: pins });
      setPinText(pins.join(', '));
    }
    if (placeId) setPinIds(ids => [...ids.filter(id => id !== placeId), placeId]);
  };
  const addCity = (place: PlaceInfo) => {
    const city: City = { place_id: place.place_id, name: place.name, state: (place.state || '').toLowerCase() };
    if (!area[k.cities].some(c => c.place_id === city.place_id)) update({ ...area, [k.cities]: [...area[k.cities], city] });
    setPicked(null);
  };
  const startDrawing = () => { setPicked(null); setSelected(null); setDraft([]); setDrawing(true); };
  const finishDrawing = () => {
    if (draft.length < 3) { toast.error('Click at least 3 points on the map to make an area.'); return; }
    const count = area[k.zones].length;
    update({ ...area, [k.zones]: [...area[k.zones], { name: `Drawn zone ${count + 1}`, points: draft }] });
    setSelected(count);
    setDraft([]);
    setDrawing(false);
  };

  const onPinText = (text: string) => { setPinText(text); update({ ...area, [k.pins]: parsePincodes(text) }); };
  // A suggestion or place without its own boundary: show the city and pincode around it.
  const showAround = async (lat: number, lng: number, name: string) => {
    map.goTo(lat, lng, 14);
    setSelected(null);
    setPicked({ loading: true, around: name });
    try {
      const { city, pincode } = await fetchAreasAt(lat, lng);
      setPicked(cur => (cur?.around === name ? { around: name, city, pincode, cityId: city?.place_id, pincodeId: pincode?.place_id, loading: false } : cur));
    } catch (e) {
      toast.error(errorText(e, 'Could not read this place from Google.'));
      setPicked(cur => (cur?.around === name ? { ...cur, loading: false } : cur));
    }
  };
  // A city picked from a state's list: its Google boundary, with Add / Exclude.
  const showCity = async (name: string, st: string, district: string) => {
    setSelected(null);
    setPicked({ loading: true });
    try {
      const city = await fetchCity(name, st, district);
      setPicked({ city, cityId: city.place_id, loading: false });
      if (city.lat != null && city.lng != null) map.goTo(city.lat, city.lng, 11);
    } catch (e) {
      setPicked(null);
      toast.error(errorText(e, `Could not find ${name} on the map.`));
    }
  };

  const entries = areaEntries(area, p.kind, update, i => { const z = area[k.zones][i]; if (z) map.fitPoints(z.points); setSelected(i); });
  const clearAll = () => { setPinText(''); update(p.kind === 'include'
    ? { ...area, include_states: [], include_cities: [], include_polygons: [], include_pincodes: [] }
    : { ...area, exclude_cities: [], exclude_polygons: [], exclude_pincodes: [] }); };

  const done = async () => {
    if (drawing) { toast.error('Finish or cancel the area you are drawing first.'); return; }
    setSaving(true);
    try { await p.onDone(area); } finally { setSaving(false); }
  };

  const inc = p.kind === 'include';
  const tabClass = (on: boolean) => cn('flex-1 border-b-2 px-2 py-2.5 text-[13px] font-semibold transition-colors',
    on ? (inc ? 'border-emerald-600 text-emerald-700' : 'border-destructive text-destructive') : 'border-transparent text-muted-foreground hover:text-foreground');

  return (
    <LenderPage>
      <PageHeader title={p.heading} subtitle={p.crumbs} />
      <Panel className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">{p.title}</h2>
            <p className={`text-[13px] ${muted}`}>{p.subtitle}</p>
          </div>
          <SecondaryButton onClick={p.onCancel}>{p.backLabel}</SecondaryButton>
        </div>
        <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
          <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-white lg:max-h-[620px]">
            <div className="flex border-b border-border bg-white" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'areas'} className={tabClass(tab === 'areas')} onClick={() => setTab('areas')}>
                {inc ? 'Serviceable' : 'Excluded'}
              </button>
              <button type="button" role="tab" aria-selected={tab === 'test'} className={tabClass(tab === 'test')} onClick={() => setTab('test')}>Test</button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {tab === 'areas' ? (
                <CoverageSidebar kind={p.kind} area={area} update={update} pinText={pinText} onPinText={onPinText}
                  selected={selected} onFocusZone={i => { const z = area[k.zones][i]; if (z) map.fitPoints(z.points); setSelected(i); }}
                  onDraw={startDrawing} onClearAll={clearAll} total={entries.length}
                  search={(
                    <ServiceAreaSearch comfortable kind={p.kind} states={p.kind === 'include' ? area.include_states : []}
                      onAddZones={addZones} onAddPincode={pin => addPincode(pin)} onShowAround={showAround}
                      onDrawAt={(lat, lng) => { map.goTo(lat, lng, 15); startDrawing(); }}
                      onPreview={setPreview} onShowCity={showCity} />
                  )} />
              ) : (
                <TestLocation request={p.testRequest(area)} unavailable={p.testUnavailable} onResult={setCheck} />
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="relative h-[360px] overflow-hidden rounded-lg border border-border bg-muted lg:h-[560px]">
              <div ref={mapEl} className="absolute inset-0" data-testid="coverage-map" />
              {!map.ready && !map.error && <div className={`absolute inset-0 flex items-center justify-center gap-2 text-xs ${muted}`}><Loader2 size={14} className="animate-spin" /> Loading map…</div>}
              {map.error && <div className="absolute bottom-3 left-3 right-3 z-10 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800" role="alert">{map.error}</div>}
              {!drawing && (
                <div className="absolute left-3 top-3 z-10 flex items-center gap-3 rounded-lg bg-white px-3 py-2 text-[11px] shadow-sm">
                  <span className={muted}>Map preview</span>
                  <button type="button" onClick={startDrawing} className="font-semibold text-primary hover:underline">Draw area</button>
                </div>
              )}
              {drawing && (
                <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 rounded-lg bg-white px-3 py-2 shadow">
                  <span className={`text-xs font-semibold ${inc ? 'text-emerald-700' : 'text-destructive'}`}>Click points ({draft.length})</span>
                  <button type="button" onClick={finishDrawing} disabled={draft.length < 3} className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-xs font-semibold text-white disabled:opacity-40"><Check size={12} />Done</button>
                  <button type="button" onClick={() => setDraft(d => d.slice(0, -1))} disabled={!draft.length} aria-label="Undo point" className="rounded-md border border-border p-1 disabled:opacity-40"><Undo2 size={12} /></button>
                  <button type="button" onClick={() => { setDraft([]); setDrawing(false); }} className="text-xs font-semibold text-muted-foreground">Cancel</button>
                </div>
              )}
              {picked && !drawing && (
                <PickPanel kind={p.kind} picked={picked} onClose={() => setPicked(null)} onCity={addCity}
                  onPincode={place => { addPincode(place.pincode || place.name, place.place_id); setPicked(null); }} />
              )}
            </div>
            <p className={`text-[11px] ${muted}`}>Map preview · Selected areas are highlighted in {inc ? 'green' : 'red'}.</p>
            <p className={`text-[13px] ${muted}`}>Search by state, district, city, locality or pincode.<br />You can also draw a custom boundary on the map, or click a city or pincode on it.</p>
          </div>
        </div>

        <Note>{inc ? 'Add an area from search results. Remove any selection you do not need.' : 'Exclude blocks an area for this product. Remove restores it after you save.'}</Note>
        <div className="flex justify-end gap-4">
          <SecondaryButton onClick={p.onCancel} disabled={saving}>Cancel</SecondaryButton>
          <PrimaryButton onClick={done} busy={saving} disabled={p.requireOne && entries.length === 0}>{p.primaryLabel}</PrimaryButton>
        </div>
      </Panel>
    </LenderPage>
  );
}
