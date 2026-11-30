import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, Trash2, Undo2, Check, MapPin, Crosshair, PenLine, Building2, Mail, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  ServiceArea, Zone, Point, City, EMPTY_AREA, INDIAN_STATES, titleCase, parsePincodes, hasAnyRule, normalizeArea, zoneName,
} from '@/components/serviceAreaUtils';
import { getJson, errorText, fetchPlace, fetchAreasAt, fetchCity, type PlaceInfo } from '@/components/serviceAreaApi';
import ServiceAreaSearch from '@/components/ServiceAreaSearch';
import { useServiceAreaMap, type Kind, type PickedFeatures } from '@/components/useServiceAreaMap';

// Where a bank, or one of its branches, serves for Find My Lender, on a Google map.
// Serviceable: states, cities, pincodes, map zones. Excluded: cities, pincodes, map zones (always win).
// A branch's own serviceable rules replace the bank's; the bank's exclusions still apply,
// and so does the branch's km radius (the circle on the map).

type Tab = Kind | 'test';
const polygonsKey = (kind: Kind) => (kind === 'include' ? 'include_polygons' : 'exclude_polygons');
const citiesKey = (kind: Kind) => (kind === 'include' ? 'include_cities' : 'exclude_cities');

interface CheckResult {
  customer: { lat: number; lng: number; pincode: string | null; state: string | null; city?: string | null };
  has_rules: boolean;
  area: { ok: boolean; reason: string | null };
  radius: { distance_km: number; limit_km: number; ok: boolean } | null;
  /** The branch checked: this branch, or (whole bank) the serving / nearest one. */
  branch: { id: number; name: string } | null;
  branches_in_radius?: number;
  /** Whole bank: every branch in range, nearest first. */
  branches?: { id: number; name: string; distance_km: number; limit_km: number; area_ok: boolean }[];
  serviceable: boolean;
}
/** A city / pincode clicked on the map, or the ones around a place picked in the search (`around`). */
interface Picked { cityId?: string; pincodeId?: string; city?: PlaceInfo | null; pincode?: PlaceInfo | null; loading: boolean; around?: string }

// State boundaries (OpenStreetMap), fetched once per session for the outline on the map.
const stateOutlineCache = new Map<string, Point[][]>();

interface Props {
  bankId: number | string;
  bankName?: string;
  /** Leave out to edit the bank-wide area. */
  branch?: { id: number; branch_name: string; latitude?: number | string | null; longitude?: number | string | null; geo_limit?: string | null } | null;
  onClose: () => void;
  onSaved: (result: { hasArea: boolean; appliedToBank: boolean }) => void;
}

export default function BranchServiceAreaDialog({ bankId, bankName, branch, onClose, onSaved }: Props) {
  const isBank = !branch;
  const branchId = branch?.id;
  const [tab, setTab] = useState<Tab>('include');
  const [area, setArea] = useState<ServiceArea>(EMPTY_AREA);
  const [bankArea, setBankArea] = useState<ServiceArea | null>(null);
  const [pinText, setPinText] = useState<Record<Kind, string>>({ include: '', exclude: '' });
  const [pincodePlaceIds, setPincodePlaceIds] = useState<Record<Kind, string[]>>({ include: [], exclude: [] });
  const [copyToAll, setCopyToAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [drawing, setDrawing] = useState<Kind | null>(null);
  const [draft, setDraft] = useState<Point[]>([]);
  const [selected, setSelected] = useState<{ kind: Kind; index: number } | null>(null);
  const [stateOutlines, setStateOutlines] = useState<Point[][]>([]);
  const [picked, setPicked] = useState<Picked | null>(null);
  /** A boundary found in the search, drawn on the map until it is added. */
  const [preview, setPreview] = useState<Zone[] | null>(null);

  const [testText, setTestText] = useState('');
  const [testing, setTesting] = useState(false);
  const [picking, setPicking] = useState(false);
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [showBranches, setShowBranches] = useState(false);

  const mapEl = useRef<HTMLDivElement>(null);
  const fittedToZones = useRef(false);

  const lat = Number(branch?.latitude);
  const lng = Number(branch?.longitude);
  const hasBranchPoint = !isBank && Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
  const radiusKm = parseInt(String(branch?.geo_limit || '').match(/\d+/)?.[0] || '', 10) || 0;
  const branchPin = useMemo(() => (hasBranchPoint ? { lat, lng, name: branch!.branch_name, radiusKm } : null), [hasBranchPoint, lat, lng, branch, radiusKm]);
  const start = useMemo(() => (hasBranchPoint ? { center: { lat, lng }, zoom: 10 } : { center: { lat: 22.6, lng: 79.0 }, zoom: 5 }), [hasBranchPoint, lat, lng]);
  const mode = drawing ? 'draw' : tab === 'test' && picking ? 'test' : 'pick';

  const changed = () => setCheck(null);

  const onMapClick = (p: Point) => {
    if (drawing) setDraft(d => [...d, p]);
    else if (mode === 'test') runCheck({ lat: p[0], lng: p[1] });
  };
  // A click on the map: the city and pincode under it, named by Google.
  const onPick = async ({ cityId, pincodeId }: PickedFeatures) => {
    setSelected(null);
    setPicked({ cityId, pincodeId, loading: true });
    const [city, pincode] = await Promise.all([
      cityId ? fetchPlace(cityId).catch(() => null) : null,
      pincodeId ? fetchPlace(pincodeId).catch(() => null) : null,
    ]);
    if (!city && !pincode) toast.error('Could not read this place from Google. Try again.');
    setPicked(p => (p && p.cityId === cityId && p.pincodeId === pincodeId ? { ...p, city, pincode, loading: false } : p));
  };
  // A place from the search (a mohalla, a street): go there and show the city and pincode it is in.
  const showAround = async (atLat: number, atLng: number, placeName: string) => {
    map.goTo(atLat, atLng, 14);
    setSelected(null);
    setPicked({ loading: true, around: placeName });
    try {
      const { city, pincode } = await fetchAreasAt(atLat, atLng);
      setPicked(p => (p?.around === placeName
        ? { around: placeName, city, pincode, cityId: city?.place_id, pincodeId: pincode?.place_id, loading: false } : p));
    } catch (e) {
      toast.error(errorText(e, 'Could not read this place from Google'));
      setPicked(p => (p?.around === placeName ? { ...p, loading: false } : p));
    }
  };
  // A city picked from the list: its Google boundary, with Serviceable / Exclude.
  const showCity = async (name: string, state: string, district: string) => {
    setSelected(null);
    setPicked({ loading: true });
    try {
      const city = await fetchCity(name, state, district);
      setPicked({ city, cityId: city.place_id, loading: false });
      if (city.lat != null && city.lng != null) map.goTo(city.lat, city.lng, 11);
    } catch (e) {
      setPicked(null);
      toast.error(errorText(e, `Could not find ${name} on the map`));
    }
  };
  const onZoneEdit = (kind: Kind, index: number, points: Point[]) => {
    if (points.length < 3) return;
    setArea(a => ({ ...a, [polygonsKey(kind)]: a[polygonsKey(kind)].map((z, i) => (i === index ? { ...z, points } : z)) }));
    changed();
  };

  const map = useServiceAreaMap({
    containerRef: mapEl, start, branch: branchPin, area, bankArea, stateOutlines, selected, mode, drawingKind: drawing, draft, preview,
    check: check ? { lat: check.customer.lat, lng: check.customer.lng, serviceable: check.serviceable } : null,
    picked: picked ? { cityId: picked.cityId, pincodeId: picked.pincodeId } : null,
    pincodePlaceIds, onMapClick, onPick, onZoneClick: (kind, index) => { setPicked(null); setSelected({ kind, index }); setTab(kind); }, onZoneEdit,
  });

  // Load the saved area (and, for a branch, the bank's for reference).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getJson(isBank ? `/banks/${bankId}/service-area` : `/banks/${bankId}/branches/${branchId}/service-area`);
        if (cancelled) return;
        const a = normalizeArea(data?.area);
        setArea(a);
        setPinText({ include: a.include_pincodes.join(', '), exclude: a.exclude_pincodes.join(', ') });
        if (!isBank && data?.bank_area) setBankArea(normalizeArea(data.bank_area));
      } catch (e) {
        toast.error(errorText(e, 'Could not load the service area'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [bankId, branchId, isBank]);

  // Once the saved area and the map are ready, show all of its zones (with the radius).
  useEffect(() => {
    const zones = [...area.include_polygons, ...area.exclude_polygons];
    if (loading || !map.ready || fittedToZones.current || zones.length === 0) return;
    fittedToZones.current = true;
    map.fitPoints(zones.flatMap(z => z.points), true);
  }, [loading, map.ready, area.include_polygons, area.exclude_polygons]); // eslint-disable-line react-hooks/exhaustive-deps

  // Outlines of the serviceable states.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const state of area.include_states) {
        if (stateOutlineCache.has(state)) continue;
        try {
          const data = await getJson(`/banks/geo/area-search?q=${encodeURIComponent(`${state}, India`)}`);
          const hit = (data.results as { has_boundary: boolean; kind: string; polygons: Point[][] }[]).find(r => r.has_boundary && r.kind === 'boundary/administrative');
          stateOutlineCache.set(state, hit ? hit.polygons : []);
        } catch {
          stateOutlineCache.set(state, []);
        }
        if (cancelled) return;
      }
      if (!cancelled) setStateOutlines(area.include_states.flatMap(s => stateOutlineCache.get(s) || []));
    })();
    return () => { cancelled = true; };
  }, [area.include_states]);

  const addZones = (kind: Kind, zones: Zone[]) => {
    setArea(a => ({ ...a, [polygonsKey(kind)]: [...a[polygonsKey(kind)], ...zones] }));
    changed();
    map.fitPoints(zones.flatMap(z => z.points));
    toast.success(`${kind === 'include' ? 'Serviceable' : 'Excluded'}: ${zones[0]?.name}`);
  };
  const startDrawing = (kind: Kind) => { setSelected(null); setPicked(null); setPicking(false); setDraft([]); setDrawing(kind); };
  const cancelDrawing = () => { setDraft([]); setDrawing(null); };
  const finishDrawing = () => {
    if (!drawing || draft.length < 3) { toast.error('Click at least 3 points on the map to make a zone.'); return; }
    const count = area[polygonsKey(drawing)].length;
    const kind = drawing;
    setArea(a => ({ ...a, [polygonsKey(kind)]: [...a[polygonsKey(kind)], { name: `Drawn zone ${count + 1}`, points: draft }] }));
    setSelected({ kind, index: count });
    changed();
    setDraft([]);
    setDrawing(null);
  };
  const removeZone = (kind: Kind, index: number) => {
    setArea(a => ({ ...a, [polygonsKey(kind)]: a[polygonsKey(kind)].filter((_, i) => i !== index) }));
    setSelected(null);
    changed();
  };
  const focusZone = (kind: Kind, index: number) => {
    const zone = area[polygonsKey(kind)][index];
    if (zone) map.fitPoints(zone.points);
    setSelected({ kind, index });
  };
  const addState = (state: string) => {
    if (!state || area.include_states.includes(state)) return;
    setArea(a => ({ ...a, include_states: [...a.include_states, state] }));
    changed();
  };
  const removeState = (state: string) => {
    setArea(a => ({ ...a, include_states: a.include_states.filter(s => s !== state) }));
    changed();
  };

  // A city clicked on the map. Moving it to the other list removes it from this one.
  const addCity = (place: PlaceInfo, kind: Kind) => {
    const city: City = { place_id: place.place_id, name: place.name, state: (place.state || '').toLowerCase() };
    const other: Kind = kind === 'include' ? 'exclude' : 'include';
    setArea(a => ({
      ...a,
      [citiesKey(other)]: a[citiesKey(other)].filter(c => c.place_id !== city.place_id),
      [citiesKey(kind)]: a[citiesKey(kind)].some(c => c.place_id === city.place_id) ? a[citiesKey(kind)] : [...a[citiesKey(kind)], city],
    }));
    changed();
    setPicked(null);
    setTab(kind);
    toast.success(`${kind === 'include' ? 'Serviceable' : 'Excluded'} city: ${city.name}`);
  };
  const removeCity = (kind: Kind, placeId: string) => {
    setArea(a => ({ ...a, [citiesKey(kind)]: a[citiesKey(kind)].filter(c => c.place_id !== placeId) }));
    changed();
  };
  // A pincode from the map, a suggestion or India Post. The whole pincode area counts.
  const addPincode = (pincode: string, placeName: string, kind: Kind, placeId?: string) => {
    const current = parsePincodes(pinText[kind]);
    if (!current.includes(pincode)) setPinText(p => ({ ...p, [kind]: [...current, pincode].join(', ') }));
    if (placeId) setPincodePlaceIds(p => ({ ...p, [kind]: [...p[kind].filter(id => id !== placeId), placeId] }));
    changed();
    setPicked(null);
    setTab(kind);
    toast.success(`${kind === 'include' ? 'Serviceable' : 'Excluded'} pincode ${pincode} (${placeName}). The whole pincode counts, not just this place.`);
  };
  const drawAt = (atLat: number, atLng: number, kind: Kind) => { map.goTo(atLat, atLng, 15); startDrawing(kind); };

  const payload = (): ServiceArea => ({ ...area, include_pincodes: parsePincodes(pinText.include), exclude_pincodes: parsePincodes(pinText.exclude) });

  const runCheck = async (at?: { lat: number; lng: number }) => {
    const text = testText.trim();
    if (!at && !text) { toast.error('Type an address or pincode, or click on the map.'); return; }
    setTesting(true);
    try {
      const where = at ? { lat: at.lat, lng: at.lng } : /^[1-9][0-9]{5}$/.test(text) ? { pincode: text } : { address: text };
      const data: CheckResult = await getJson(`/banks/${bankId}/service-area/check`, {
        method: 'POST',
        body: JSON.stringify({ scope: isBank ? 'bank' : 'branch', branch_id: branch?.id, area: payload(), ...where }),
      });
      setCheck(data);
      setShowBranches(false);
      if (!at) map.goTo(data.customer.lat, data.customer.lng, Math.max(map.zoom(), 11));
    } catch (e) {
      toast.error(errorText(e, 'Could not check this location'));
    } finally {
      setTesting(false);
    }
  };

  const save = async () => {
    if (drawing) { toast.error('Finish or cancel the zone you are drawing first.'); return; }
    const applyTo = !isBank && copyToAll ? 'bank' : 'branch';
    if (applyTo === 'bank' && !window.confirm('Copy this area to ALL branches of this bank? Their own areas will be replaced.')) return;
    setSaving(true);
    try {
      const data = await getJson(isBank ? `/banks/${bankId}/service-area` : `/banks/${bankId}/branches/${branch!.id}/service-area`, {
        method: 'PUT',
        body: JSON.stringify({ area: payload(), apply_to: applyTo }),
      });
      (data?.warnings || []).forEach((w: { message: string }) => toast.warning(w.message));
      toast.success(data?.cleared
        ? (isBank ? 'Bank area removed.' : 'Branch area removed. The bank area and km radius still apply.')
        : (isBank ? 'Saved for all branches of this bank.' : `Saved for ${data?.applied_branches ?? 1} branch(es).`));
      onSaved({ hasArea: !data?.cleared, appliedToBank: applyTo === 'bank' });
      onClose();
    } catch (e) {
      toast.error(errorText(e, 'Could not save the service area'));
    } finally {
      setSaving(false);
    }
  };

  // ---- pieces -------------------------------------------------------------
  const label = (text: string) => <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">{text}</p>;

  const cityList = (kind: Kind) => {
    const cities = area[citiesKey(kind)];
    return (
      <div>
        {label(`${kind === 'include' ? 'Serviceable' : 'Excluded'} cities (${cities.length})`)}
        {cities.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">Click a city on the map to add it.</p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {cities.map(c => (
              <span key={c.place_id} className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full ${kind === 'include' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                {c.name}{c.state ? <span className="opacity-60">· {titleCase(c.state)}</span> : null}
                <button type="button" onClick={() => removeCity(kind, c.place_id)} aria-label={`Remove ${c.name}`}><X size={11} /></button>
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  const zoneList = (kind: Kind) => {
    const zones = area[polygonsKey(kind)];
    return (
      <div>
        <div className="flex items-center justify-between mb-1">
          {label(`${kind === 'include' ? 'Serviceable' : 'Excluded'} areas (${zones.length})`)}
          <button type="button" onClick={() => startDrawing(kind)} className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline">
            <PenLine size={12} /> Draw on map
          </button>
        </div>
        {zones.length === 0 ? <p className="text-[11px] text-muted-foreground">None.</p> : (
          <div className="space-y-1">
            {zones.map((zone, i) => (
              <div key={i} className={`flex items-center gap-2 rounded-md border px-2 py-1 text-xs ${selected?.kind === kind && selected.index === i ? 'border-primary bg-primary/5' : 'border-border'}`}>
                <span className={`w-2 h-2 rounded-full shrink-0 ${kind === 'include' ? 'bg-green-500' : 'bg-red-500'}`} />
                <button type="button" className="flex-1 min-w-0 text-left truncate hover:underline" onClick={() => focusZone(kind, i)} title={zoneName(zone, i)}>
                  {zoneName(zone, i)}
                </button>
                <button type="button" onClick={() => removeZone(kind, i)} className="text-muted-foreground hover:text-red-600" aria-label={`Remove ${zoneName(zone, i)}`}>
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
            {selected?.kind === kind && <p className="text-[10px] text-muted-foreground">Drag the white corners on the map to change the shape.</p>}
          </div>
        )}
      </div>
    );
  };

  const pincodes = (kind: Kind) => (
    <div>
      {label(kind === 'include' ? 'Pincodes' : 'Excluded pincodes')}
      <textarea value={pinText[kind]} onChange={e => { setPinText(p => ({ ...p, [kind]: e.target.value })); changed(); }} rows={2}
        placeholder="302001, 302017 … (paste a list, or click a pincode on the map)"
        className={`w-full px-2 py-1 text-xs rounded-md border bg-background ${kind === 'exclude' ? 'border-red-200' : 'border-border'}`} />
    </div>
  );

  const search = (kind: Kind) => (
    <ServiceAreaSearch key={kind} kind={kind} states={area.include_states}
      onAddZones={zones => addZones(kind, zones)}
      onAddPincode={(pin, name) => addPincode(pin, name, kind)}
      onShowAround={showAround}
      onDrawAt={(atLat, atLng) => drawAt(atLat, atLng, kind)}
      onPreview={setPreview}
      onShowCity={showCity} />
  );

  // The city / pincode just clicked on the map, with Serviceable / Exclude buttons.
  const pickPanel = picked && !drawing && (
    <div className="absolute top-2 left-2 right-2 sm:right-auto sm:w-[360px] z-10 rounded-lg bg-background/95 shadow-lg border border-border p-2 space-y-1.5" data-testid="map-pick">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">On the map</span>
        <button type="button" onClick={() => setPicked(null)} aria-label="Close" className="p-0.5 rounded hover:bg-muted"><X size={13} /></button>
      </div>
      {picked.around && (
        <p className="text-[11px] text-muted-foreground">
          <b className="text-foreground">{picked.around}</b> has no boundary of its own. It is in this city and pincode area
          (highlighted). To leave out only {picked.around}, draw it.
        </p>
      )}
      {picked.loading && <p className="text-xs text-muted-foreground flex items-center gap-1"><Loader2 size={12} className="animate-spin" /> Reading the place…</p>}
      {!picked.loading && ([['city', picked.city], ['pincode', picked.pincode]] as const).map(([what, place]) => place && (
        <div key={what} className="flex items-center gap-1.5">
          {what === 'city' ? <Building2 size={13} className="text-muted-foreground shrink-0" /> : <Mail size={13} className="text-muted-foreground shrink-0" />}
          <span className="flex-1 min-w-0 text-xs truncate" title={[place.name, place.district, place.state].filter(Boolean).join(', ')}>
            <b>{place.name}</b> <span className="text-muted-foreground">{what === 'city' ? `city${place.state ? ` · ${place.state}` : ''}` : 'pincode area'}</span>
          </span>
          {(['include', 'exclude'] as Kind[]).map(kind => (
            <button key={kind} type="button"
              onClick={() => (what === 'city' ? addCity(place, kind) : addPincode(place.pincode || place.name, place.name, kind, place.place_id))}
              className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded text-white ${kind === 'include' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}`}>
              {kind === 'include' ? 'Serviceable' : 'Exclude'}
            </button>
          ))}
        </div>
      ))}
      {!picked.loading && !picked.city && !picked.pincode && <p className="text-xs text-muted-foreground">Google has no city or pincode here.</p>}
    </div>
  );

  const counts = {
    include: area.include_states.length + area.include_cities.length + area.include_polygons.length + parsePincodes(pinText.include).length,
    exclude: area.exclude_cities.length + area.exclude_polygons.length + parsePincodes(pinText.exclude).length,
  };
  const tabs: { id: Tab; text: string }[] = [
    { id: 'include', text: `Serviceable${counts.include ? ` (${counts.include})` : ''}` },
    { id: 'exclude', text: `Excluded${counts.exclude ? ` (${counts.exclude})` : ''}` },
    { id: 'test', text: 'Test' },
  ];

  return createPortal(
    <div className="fixed inset-0 bg-black/60 z-[100000] flex items-center justify-center p-2 sm:p-4" role="dialog" aria-modal="true" aria-label="Service area">
      <div className="bg-background rounded-2xl shadow-2xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-border">
          <div className="min-w-0">
            <h2 className="text-sm font-bold flex items-center gap-2 truncate">
              <MapPin size={15} className="text-primary shrink-0" />
              {isBank ? `${bankName || 'Bank'} — all branches` : branch!.branch_name}
            </h2>
            <p className="text-[11px] text-muted-foreground truncate">
              {isBank
                ? 'Applies to every branch. Each branch\'s km radius also applies.'
                : `Branch area${radiusKm > 0 ? ` • must also be within ${radiusKm} km (circle on the map)` : ''}`}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md hover:bg-muted" aria-label="Close"><X size={16} /></button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          <div className="lg:w-[340px] shrink-0 flex flex-col border-b lg:border-b-0 lg:border-r border-border max-h-[45vh] lg:max-h-none">
            <div className="flex border-b border-border" role="tablist">
              {tabs.map(t => (
                <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
                  className={`flex-1 px-2 py-2 text-xs font-semibold border-b-2 transition-colors ${tab === t.id
                    ? (t.id === 'exclude' ? 'border-red-600 text-red-700' : t.id === 'include' ? 'border-green-600 text-green-700' : 'border-primary text-primary')
                    : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
                  {t.text}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {loading ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 size={14} className="animate-spin" /> Loading…</div>
              ) : tab === 'include' ? (
                <>
                  <div>
                    {label('States')}
                    <select value="" onChange={e => addState(e.target.value)} className="w-full px-2 py-1 text-xs rounded-md border border-border bg-background">
                      <option value="">+ Add a state</option>
                      {INDIAN_STATES.filter(s => !area.include_states.includes(s)).map(s => <option key={s} value={s}>{titleCase(s)}</option>)}
                    </select>
                    {area.include_states.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {area.include_states.map(s => (
                          <span key={s} className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                            {titleCase(s)}
                            <button type="button" onClick={() => removeState(s)} aria-label={`Remove ${titleCase(s)}`} className="hover:text-blue-950"><X size={11} /></button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {cityList('include')}
                  {search('include')}
                  {zoneList('include')}
                  {pincodes('include')}
                  {!isBank && bankArea && hasAnyRule(bankArea) && (
                    <p className="text-[11px] text-amber-700">
                      The bank also has an area (faint on the map). {(area.include_states.length || area.include_cities.length || area.include_polygons.length || parsePincodes(pinText.include).length)
                        ? 'This branch uses its own serviceable rules.' : 'With nothing here, the bank\'s is used.'}
                    </p>
                  )}
                </>
              ) : tab === 'exclude' ? (
                <>
                  {cityList('exclude')}
                  {search('exclude')}
                  {zoneList('exclude')}
                  {pincodes('exclude')}
                  {!isBank && bankArea && (bankArea.exclude_polygons.length > 0 || bankArea.exclude_pincodes.length > 0 || bankArea.exclude_cities.length > 0) && (
                    <p className="text-[11px] text-amber-700">The bank&apos;s excluded cities, areas and pincodes apply here too.</p>
                  )}
                </>
              ) : (
                <div className="space-y-2">
                  {label('Is this customer serviceable?')}
                  <div className="flex gap-1">
                    <input value={testText} onChange={e => setTestText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') runCheck(); }}
                      placeholder="Address or pincode" className="flex-1 min-w-0 px-2 py-1 text-xs rounded-md border border-border bg-background" />
                    <Button size="sm" className="h-7 px-3 text-xs" onClick={() => runCheck()} disabled={testing}>
                      {testing ? <Loader2 size={13} className="animate-spin" /> : 'Check'}
                    </Button>
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
                    <input type="checkbox" checked={picking} onChange={e => setPicking(e.target.checked)} />
                    <Crosshair size={12} /> Check by clicking on the map
                  </label>
                  {check && (
                    <div className={`rounded-md p-2 text-[11px] space-y-0.5 ${check.serviceable ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`} data-testid="area-check-result">
                      <p className="font-bold text-xs">{check.serviceable ? '✅ Serviceable' : '❌ Not serviceable'}</p>
                      <p>{check.area.ok ? '✓' : '✗'} Area: {check.area.ok ? 'inside' : check.area.reason}</p>
                      <p>
                        {check.radius?.ok ? '✓' : '✗'} Radius: {!check.radius
                          ? (check.branch ? 'this branch has no map location' : 'no branch of this bank has a map location')
                          : `${check.radius.distance_km} km of ${check.radius.limit_km} km${check.radius.ok ? '' : ' — too far'}`}
                      </p>
                      {check.branch && (
                        <p className="break-words">
                          <span className="text-muted-foreground">{isBank ? (check.serviceable ? 'Served by: ' : 'Nearest branch: ') : 'Branch: '}</span>
                          <span className="font-semibold">{check.branch.name}</span>
                        </p>
                      )}
                      {isBank && check.branches_in_radius !== undefined && (
                        <div className="pt-1">
                          {check.branches?.length ? (
                            <button type="button" onClick={() => setShowBranches(v => !v)} aria-expanded={showBranches}
                              className="flex w-full items-center justify-between rounded border border-current/20 bg-white/60 px-1.5 py-1 font-medium hover:bg-white">
                              <span>{check.branches_in_radius} branch{check.branches_in_radius === 1 ? '' : 'es'} in range</span>
                              <ChevronDown size={13} className={`transition-transform ${showBranches ? 'rotate-180' : ''}`} />
                            </button>
                          ) : (
                            <p className="text-muted-foreground">{check.branches_in_radius} branch{check.branches_in_radius === 1 ? '' : 'es'} in range</p>
                          )}
                          {showBranches && !!check.branches?.length && (
                            <ul className="mt-1 space-y-0.5 max-h-40 overflow-y-auto" data-testid="area-check-branches">
                              {check.branches.map(b => (
                                <li key={b.id} className="flex gap-1">
                                  <span title={b.area_ok ? 'Area takes this customer' : 'Customer is outside this branch’s area'}>{b.area_ok ? '✓' : '✗'}</span>
                                  <span className="flex-1 min-w-0 break-words">{b.name}</span>
                                  <span className="shrink-0 text-muted-foreground">{b.distance_km} km</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {showBranches && (check.branches?.length ?? 0) < check.branches_in_radius && (
                            <p className="text-muted-foreground">+{check.branches_in_radius - (check.branches?.length ?? 0)} more</p>
                          )}
                        </div>
                      )}
                      <p className="text-muted-foreground">
                        {check.customer.city ? `${check.customer.city} • ` : ''}Pincode {check.customer.pincode || '—'} • {check.customer.state ? titleCase(check.customer.state) : 'state —'}
                      </p>
                    </div>
                  )}
                  <p className="text-[10px] text-muted-foreground">Checks the rules on screen, before you save.</p>
                </div>
              )}
            </div>
          </div>

          <div className="relative flex-1 min-h-[300px]">
            <div ref={mapEl} className="absolute inset-0" data-testid="service-area-map" />
            {!map.ready && !map.error && (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground gap-2"><Loader2 size={14} className="animate-spin" /> Loading Google map…</div>
            )}
            {map.error && (
              <div className="absolute bottom-2 left-2 right-2 z-10 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs px-3 py-2" role="alert">{map.error}</div>
            )}
            {pickPanel}
            {!picked && !drawing && mode === 'pick' && map.ready && (
              <div className="absolute top-2 left-2 z-10 rounded-md bg-background/90 shadow px-2 py-1 text-[11px] text-muted-foreground">
                Click a city or pincode on the map to add or exclude it
              </div>
            )}
            {drawing && (
              <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 rounded-lg bg-background/95 shadow px-2 py-1.5">
                <span className={`text-xs font-semibold ${drawing === 'include' ? 'text-green-700' : 'text-red-600'}`}>Click points ({draft.length})</span>
                <Button size="sm" className="h-7 text-xs" onClick={finishDrawing} disabled={draft.length < 3}><Check size={13} className="mr-1" />Done</Button>
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setDraft(d => d.slice(0, -1))} disabled={draft.length === 0} aria-label="Undo point"><Undo2 size={13} /></Button>
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={cancelDrawing}>Cancel</Button>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-border">
          {!isBank ? (
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
              <input type="checkbox" checked={copyToAll} onChange={e => setCopyToAll(e.target.checked)} /> Copy to all branches of this bank
            </label>
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" className="text-xs text-red-600" disabled={loading || saving}
              onClick={() => { setArea(EMPTY_AREA); setPinText({ include: '', exclude: '' }); setPincodePlaceIds({ include: [], exclude: [] }); setSelected(null); setPicked(null); setCheck(null); cancelDrawing(); }}>
              Clear all
            </Button>
            <Button variant="outline" size="sm" className="text-xs" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button size="sm" className="text-xs" onClick={save} disabled={loading || saving}>
              {saving ? <Loader2 size={14} className="animate-spin mr-1" /> : null} Save
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
