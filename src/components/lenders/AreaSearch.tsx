import { useState } from 'react';
import { toast } from 'sonner';
import { getJson, errorText } from '@/components/serviceAreaApi';
import { INDIAN_STATES, titleCase, type Zone, type Point } from '@/components/serviceAreaUtils';
import type { BoundaryResult } from '@/components/ServiceAreaPicker';
import { FieldLabel, PrimaryButton, muted } from './lenderUi';

// Figma "Area search input" + "Area search result": search by state, district, city, locality or
// 6-digit pincode (the existing /banks/geo/area-search: OpenStreetMap boundaries, then India Post
// pincodes, then map locations to draw at). One search per click — no type-ahead.

type Kind = 'include' | 'exclude';
interface PostOffice { name: string; pincode: string; district: string; state: string }
interface PlaceLocation { name: string; context: string; lat: number; lng: number }

export type SearchHit =
  | { type: 'boundary'; title: string; context: string; zones: Zone[] }
  | { type: 'pincode'; title: string; context: string; pincode: string }
  | { type: 'location'; title: string; context: string; lat: number; lng: number };

interface Props {
  kind: Kind;
  state: string;
  onStateChange: (state: string) => void;
  /** Is this hit already in the list? */
  isAdded: (hit: SearchHit) => boolean;
  onAdd: (hit: SearchHit) => void;
  onView: (hit: SearchHit) => void;
}

const PINCODE = /^[1-9][0-9]{5}$/;
const zonesOf = (r: BoundaryResult): Zone[] => r.polygons.map((points: Point[], i) => ({ name: r.polygons.length > 1 ? `${r.label} (part ${i + 1})` : r.label, points }));
const kindLabel = (kind: string) => (kind.includes('administrative') ? 'Boundary' : kind.split('/').pop()?.replace(/_/g, ' ') || 'Area');

export default function AreaSearch({ kind, state, onStateChange, isAdded, onAdd, onView }: Props) {
  const [query, setQuery] = useState('');
  const [changingState, setChangingState] = useState(false);
  const [searching, setSearching] = useState(false);
  const [hits, setHits] = useState<SearchHit[] | null>(null);

  const run = async () => {
    const text = query.trim();
    if (text.length < 3) { toast.error('Type at least 3 letters, or a 6-digit pincode.'); return; }
    setSearching(true);
    try {
      if (PINCODE.test(text)) {
        setHits([{ type: 'pincode', title: text, context: 'Pincode · the whole pincode area', pincode: text }]);
        return;
      }
      const q = state ? `${text}, ${titleCase(state)}` : text;
      const data = await getJson(`/banks/geo/area-search?q=${encodeURIComponent(q)}`);
      const boundaries: SearchHit[] = ((data.results || []) as BoundaryResult[])
        .filter(r => r.has_boundary && r.polygons?.length && (!state || r.name.toLowerCase().includes(state)))
        .map(r => ({ type: 'boundary', title: r.label, context: `${titleCase(kindLabel(r.kind))} · ${r.name}`, zones: zonesOf(r) }));
      const offices: SearchHit[] = boundaries.length ? [] : ((data.post_offices || []) as PostOffice[])
        .map(o => ({ type: 'pincode', title: o.name, context: `Locality · ${o.district}, ${titleCase(o.state || '')} · ${o.pincode}`, pincode: o.pincode }));
      const places: SearchHit[] = boundaries.length ? [] : ((data.locations || []) as PlaceLocation[])
        .map(l => ({ type: 'location', title: l.name, context: `${l.context} · draw it on the map`, lat: l.lat, lng: l.lng }));
      const all = [...boundaries, ...offices, ...places];
      setHits(all);
      if (all[0]) onView(all[0]);
    } catch (e) {
      toast.error(errorText(e, 'Area search failed.'));
    } finally {
      setSearching(false);
    }
  };

  const verb = kind === 'include' ? 'Add area' : 'Exclude area';
  const done = kind === 'include' ? 'Added' : 'Excluded';
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className={muted}>State: {state ? titleCase(state) : 'All India'}</span>
        <button type="button" onClick={() => setChangingState(v => !v)} className="font-semibold text-primary hover:underline">Change state</button>
      </div>
      {changingState && (
        <select value={state} aria-label="State to search in"
          onChange={e => { onStateChange(e.target.value); setChangingState(false); setHits(null); }}
          className="h-10 w-full rounded-lg border border-border bg-white px-2 text-sm outline-none focus:border-primary">
          <option value="">All India</option>
          {INDIAN_STATES.map(s => <option key={s} value={s}>{titleCase(s)}</option>)}
        </select>
      )}

      <div className="space-y-2">
        <FieldLabel htmlFor={`area-search-${kind}`}><span className="text-foreground">Search area</span></FieldLabel>
        <input id={`area-search-${kind}`} value={query} onChange={e => { setQuery(e.target.value); setHits(null); }}
          onKeyDown={e => { if (e.key === 'Enter') run(); }} placeholder="e.g. Vaishali Nagar or 302021"
          className="h-[46px] w-full rounded-lg border border-border bg-white px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
        <p className={`text-[11px] ${muted}`}>State, district, city, locality or 6-digit pincode</p>
      </div>

      <div className="flex items-center justify-between">
        <PrimaryButton onClick={run} busy={searching}>Search</PrimaryButton>
        {hits && <span className={`text-[11px] ${muted}`}>{hits.length} matching result{hits.length === 1 ? '' : 's'}</span>}
      </div>

      {hits && hits.length === 0 && <p className={`text-xs ${muted}`}>Nothing found. Check the spelling, try the district name or a pincode, or draw the area on the map.</p>}
      {hits && hits.length > 0 && (
        <div className="max-h-56 space-y-2 overflow-y-auto">
          {hits.map((hit, i) => {
            const added = isAdded(hit);
            return (
              <div key={i} className="space-y-2 rounded-lg border border-border bg-white p-3">
                <p className="text-[13px] font-semibold">{hit.title}</p>
                <p className={`text-[11px] ${muted}`}>{hit.context}</p>
                <div className="flex items-center justify-between text-[11px] font-semibold text-primary">
                  <button type="button" onClick={() => onView(hit)} className="hover:underline">View on map</button>
                  {added ? <span>{done}</span> : (
                    <button type="button" onClick={() => onAdd(hit)} className={kind === 'exclude' ? 'text-destructive hover:underline' : 'hover:underline'}>
                      {hit.type === 'location' ? 'Draw here' : verb}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
