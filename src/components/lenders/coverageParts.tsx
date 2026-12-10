import { useState } from 'react';
import { Loader2, X, Building2, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { getJson, errorText, type PlaceInfo } from '@/components/serviceAreaApi';
import { titleCase, zoneName, type ServiceArea } from '@/components/serviceAreaUtils';
import { PrimaryButton, muted } from './lenderUi';

// Pieces of the coverage editor: the selected-areas list, the map pick panel and the location test.

type Kind = 'include' | 'exclude';
const red = 'text-destructive';

export interface AreaEntry { key: string; title: string; detail: string; remove: () => void; focus?: () => void }

/** Every rule of one kind as a row: states, cities, map zones, pincodes. */
export function areaEntries(area: ServiceArea, kind: Kind, update: (next: ServiceArea) => void, focusZone: (index: number) => void): AreaEntry[] {
  const inc = kind === 'include';
  const cities = inc ? area.include_cities : area.exclude_cities;
  const zones = inc ? area.include_polygons : area.exclude_polygons;
  const pins = inc ? area.include_pincodes : area.exclude_pincodes;
  const cityKey = inc ? 'include_cities' : 'exclude_cities';
  const zoneKey = inc ? 'include_polygons' : 'exclude_polygons';
  const pinKey = inc ? 'include_pincodes' : 'exclude_pincodes';
  return [
    ...(inc ? area.include_states : []).map(s => ({
      key: `state:${s}`, title: titleCase(s), detail: 'Whole state',
      remove: () => update({ ...area, include_states: area.include_states.filter(x => x !== s) }),
    })),
    ...cities.map(c => ({
      key: `city:${c.place_id}`, title: c.name, detail: `City${c.state ? ` · ${titleCase(c.state)}` : ''}`,
      remove: () => update({ ...area, [cityKey]: cities.filter(x => x.place_id !== c.place_id) }),
    })),
    ...zones.map((z, i) => ({
      key: `zone:${i}:${z.name}`, title: zoneName(z, i), detail: /^Drawn zone/.test(z.name) ? 'Custom boundary' : 'Map boundary',
      remove: () => update({ ...area, [zoneKey]: zones.filter((_, j) => j !== i) }), focus: () => focusZone(i),
    })),
    ...pins.map(p => ({
      key: `pin:${p}`, title: p, detail: 'Pincode · whole pincode area',
      remove: () => update({ ...area, [pinKey]: pins.filter(x => x !== p) }),
    })),
  ];
}

export function SelectedAreas({ kind, entries, onClearAll }: { kind: Kind; entries: AreaEntry[]; onClearAll: () => void }) {
  const inc = kind === 'include';
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide">
        <span className={muted}>{inc ? 'Selected areas' : 'Excluded areas'} · {entries.length}</span>
        {entries.length > 0 && <button type="button" onClick={onClearAll} className={`${red} hover:underline`}>Clear all</button>}
      </div>
      {entries.length === 0 ? (
        <p className={`text-xs ${muted}`}>{inc ? 'No serviceable areas selected.' : 'No areas excluded.'}</p>
      ) : (
        <div className="max-h-64 space-y-2 overflow-y-auto">
          {entries.map(e => (
            <div key={e.key} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${inc ? 'bg-primary/10' : 'bg-destructive/10'}`}>
              <button type="button" onClick={e.focus} disabled={!e.focus} className="min-w-0 flex-1 text-left disabled:cursor-default">
                <span className="block truncate text-[13px] font-semibold">{e.title}</span>
                <span className={`block truncate text-[11px] ${muted}`}>{e.detail}</span>
              </button>
              <button type="button" onClick={e.remove} className={`text-[11px] font-semibold ${red} hover:underline`}>Remove</button>
            </div>
          ))}
        </div>
      )}
      <p className={`text-[11px] ${muted}`}>Remove deletes the area from this list. Search and add it again at any time.</p>
    </div>
  );
}

export interface Picked { city?: PlaceInfo | null; pincode?: PlaceInfo | null; loading: boolean }

/** The city / pincode just clicked on the map, with one Add / Exclude button each. */
export function PickPanel({ kind, picked, onClose, onCity, onPincode }: {
  kind: Kind; picked: Picked; onClose: () => void; onCity: (p: PlaceInfo) => void; onPincode: (p: PlaceInfo) => void;
}) {
  const verb = kind === 'include' ? 'Add area' : 'Exclude area';
  return (
    <div className="absolute left-3 right-3 top-14 z-10 space-y-2 rounded-lg border border-border bg-white/95 p-3 shadow-lg sm:right-auto sm:w-[320px]">
      <div className="flex items-center justify-between">
        <span className={`text-[11px] font-semibold uppercase tracking-wide ${muted}`}>On the map</span>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded p-0.5 hover:bg-muted/60"><X size={13} /></button>
      </div>
      {picked.loading && <p className={`flex items-center gap-1 text-xs ${muted}`}><Loader2 size={12} className="animate-spin" /> Reading the place…</p>}
      {!picked.loading && ([['city', picked.city], ['pincode', picked.pincode]] as const).map(([what, place]) => place && (
        <div key={what} className="flex items-center gap-2">
          {what === 'city' ? <Building2 size={13} className="shrink-0 text-muted-foreground" /> : <Mail size={13} className="shrink-0 text-muted-foreground" />}
          <span className="min-w-0 flex-1 truncate text-xs"><b>{place.name}</b> <span className={muted}>{what === 'city' ? 'city' : 'pincode area'}</span></span>
          <button type="button" onClick={() => (what === 'city' ? onCity(place) : onPincode(place))}
            className={`shrink-0 text-[11px] font-semibold hover:underline ${kind === 'include' ? 'text-primary' : red}`}>{verb}</button>
        </div>
      ))}
      {!picked.loading && !picked.city && !picked.pincode && <p className={`text-xs ${muted}`}>Google has no city or pincode here.</p>}
    </div>
  );
}

interface CheckResult {
  customer: { lat: number; lng: number; pincode: string | null; state: string | null; city?: string | null };
  area: { ok: boolean; reason: string | null };
  radius: { distance_km: number; limit_km: number | null; ok: boolean } | null;
  branch: { id: number; name: string } | null;
  serviceable: boolean;
}

/** "Test location": is an address / pincode served by the rules on screen (before saving)? */
export function TestLocation({ request, unavailable, onResult }: {
  /** The body for POST /banks/:id/service-area/check, without the place. Null when it cannot be tested yet. */
  request: { bankId: number; body: Record<string, unknown> } | null;
  unavailable?: string;
  onResult: (at: { lat: number; lng: number; serviceable: boolean }) => void;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);

  const run = async () => {
    const t = text.trim();
    if (!request) return;
    if (!t) { toast.error('Type an address or a 6-digit pincode.'); return; }
    setBusy(true);
    try {
      const where = /^[1-9][0-9]{5}$/.test(t) ? { pincode: t } : { address: t };
      const data: CheckResult = await getJson(`/banks/${request.bankId}/service-area/check`, { method: 'POST', body: JSON.stringify({ ...request.body, ...where }) });
      setResult(data);
      onResult({ lat: data.customer.lat, lng: data.customer.lng, serviceable: data.serviceable });
    } catch (e) {
      toast.error(errorText(e, 'Could not check this location.'));
    } finally {
      setBusy(false);
    }
  };

  if (!request) return <p className={`text-xs ${muted}`}>{unavailable}</p>;
  return (
    <div className="space-y-3">
      <label htmlFor="coverage-test" className="block text-[13px] font-semibold">Is this customer serviceable?</label>
      <input id="coverage-test" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') run(); }}
        placeholder="Address or 6-digit pincode"
        className="h-[46px] w-full rounded-lg border border-border px-3 text-sm outline-none focus:border-primary" />
      <PrimaryButton onClick={run} busy={busy}>Check</PrimaryButton>
      {result && (
        <div className={`space-y-1 rounded-lg p-3 text-xs ${result.serviceable ? 'bg-emerald-50 text-emerald-700' : 'bg-destructive/10 text-destructive'}`} data-testid="coverage-test-result">
          <p className="text-[13px] font-semibold">{result.serviceable ? 'Serviceable' : 'Not serviceable'}</p>
          <p>Area: {result.area.ok ? 'inside' : result.area.reason}</p>
          {result.radius && (
            <p>Distance: {result.radius.distance_km} km{result.radius.limit_km ? ` of ${result.radius.limit_km} km` : ' (map area only, no km limit)'}{result.radius.ok ? '' : ' — too far'}</p>
          )}
          {result.branch && <p>Branch: {result.branch.name}</p>}
          <p className={muted}>{result.customer.city ? `${result.customer.city} · ` : ''}Pincode {result.customer.pincode || '—'}</p>
        </div>
      )}
      <p className={`text-[11px] ${muted}`}>Checks the areas on screen, before you save.</p>
    </div>
  );
}
