import { useEffect, useState } from 'react';
import { Loader2, Search, PenLine } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { INDIAN_STATES, titleCase, type Zone } from '@/components/serviceAreaUtils';
import { getJson, errorText } from '@/components/serviceAreaApi';
import ServiceAreaPicker, { type BoundaryResult } from '@/components/ServiceAreaPicker';

// "Add an area" / "Exclude an area": suggestions while typing (Ola Maps: streets, colonies, with pincode),
// and on Enter the boundary search (OpenStreetMap: district, tehsil, city), with India Post pincodes
// and map locations when a place has no boundary. With a state picked: district / tehsil / city lists.
// The boundary found is drawn on the map at once (preview) until it is added.

type Kind = 'include' | 'exclude';
type SearchResult = BoundaryResult;
interface PostOffice { name: string; pincode: string; district: string; state: string }
interface PlaceLocation { name: string; context: string; lat: number; lng: number }
interface Suggestion { name: string; context: string; description: string; pincode: string | null; lat: number | null; lng: number | null }

interface Props {
  kind: Kind;
  /** States to offer in "Search in": the serviceable states, or all of India. */
  states: string[];
  onAddZones: (zones: Zone[]) => void;
  onAddPincode: (pincode: string, placeName: string) => void;
  /** Show the city and pincode boundaries around a place that has none of its own. */
  onShowAround: (lat: number, lng: number, placeName: string) => void;
  onDrawAt: (lat: number, lng: number) => void;
  /** Draw a boundary on the map before it is added (null: remove it). */
  onPreview: (zones: Zone[] | null) => void;
  /** A city picked from the list: show its Google boundary. */
  onShowCity: (name: string, state: string, district: string) => void;
  /** Bigger fields (full-page coverage editor). The dialog keeps the compact size. */
  comfortable?: boolean;
}

const zonesOf = (r: SearchResult): Zone[] => r.polygons.map((points, i) => ({ name: r.polygons.length > 1 ? `${r.label} (part ${i + 1})` : r.label, points }));

const label = (text: string) => <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">{text}</p>;

export default function ServiceAreaSearch({ kind, states, onAddZones, onAddPincode, onShowAround, onDrawAt, onPreview, onShowCity, comfortable = false }: Props) {
  const [query, setQuery] = useState('');
  const [searchIn, setSearchIn] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [postOffices, setPostOffices] = useState<PostOffice[]>([]);
  const [locations, setLocations] = useState<PlaceLocation[]>([]);
  const [correctedTo, setCorrectedTo] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [suggestStatus, setSuggestStatus] = useState<'idle' | 'loading' | 'error'>('idle');

  // Suggestions while typing, a moment after the last key.
  useEffect(() => {
    const text = query.trim();
    if (text.length < 3) { setSuggestions([]); setSuggestStatus('idle'); return; }
    let cancelled = false;
    setSuggestStatus('loading');
    const timer = window.setTimeout(async () => {
      try {
        const data = await getJson(`/banks/geo/suggest?q=${encodeURIComponent(text)}&state=${encodeURIComponent(searchIn)}`);
        if (cancelled) return;
        setSuggestions(data?.suggestions || []);
        setSuggestStatus('idle');
      } catch {
        if (cancelled) return;
        setSuggestions([]);
        setSuggestStatus('error');
      }
    }, 350);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query, searchIn]);

  // The first boundary found is shown on the map straight away.
  useEffect(() => {
    onPreview(results.length ? zonesOf(results[0]) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results]);

  const clearResults = () => { setResults([]); setPostOffices([]); setLocations([]); setCorrectedTo(null); };
  const clearSearch = () => { clearResults(); setSuggestions([]); setQuery(''); };

  const runSearch = async () => {
    if (query.trim().length < 3) { toast.error('Type at least 3 letters, e.g. "Sri Ganganagar district".'); return; }
    setSearching(true);
    setSuggestions([]);
    try {
      const q = searchIn ? `${query.trim()}, ${titleCase(searchIn)}` : query.trim();
      const data = await getJson(`/banks/geo/area-search?q=${encodeURIComponent(q)}`);
      const found: SearchResult[] = (data.results || []).filter((r: SearchResult) => !searchIn || r.name.toLowerCase().includes(searchIn));
      const offices: PostOffice[] = found.length ? [] : (data.post_offices || []);
      const places: PlaceLocation[] = found.length ? [] : (data.locations || []);
      setResults(found);
      setPostOffices(offices);
      setLocations(places);
      setCorrectedTo(found.length ? data.corrected_to || null : null);
      if (!found.length && !offices.length && !places.length) toast.info('Nothing found for this name. Check the spelling, or type the pincode in the pincode box.');
    } catch (e) {
      toast.error(errorText(e, 'Area search failed'));
    } finally {
      setSearching(false);
    }
  };

  const addResult = (r: SearchResult) => {
    onAddZones(zonesOf(r));
    clearSearch();
  };
  const showListBoundary = (found: SearchResult[]) => {
    setSuggestions([]); setPostOffices([]); setLocations([]); setCorrectedTo(null);
    setResults(found);
  };
  const addPincode = (pincode: string, placeName: string) => { onAddPincode(pincode, placeName); clearSearch(); };
  const drawAt = (lat: number, lng: number) => { clearSearch(); onDrawAt(lat, lng); };

  const actionClass = `shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded text-white ${kind === 'include' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}`;
  const verb = kind === 'include' ? 'Add' : 'Exclude';
  const text = query.trim();
  const showingResults = results.length > 0 || postOffices.length > 0 || locations.length > 0;

  const big = comfortable;
  const field = big ? 'h-10 rounded-lg border border-border bg-white text-[13px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15' : '';
  return (
    <div>
      {big
        ? <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{kind === 'include' ? 'Add an area' : 'Exclude an area'}</p>
        : label(kind === 'include' ? 'Add an area' : 'Exclude an area')}
      <div className={big ? 'grid grid-cols-[1fr_auto] gap-2' : 'flex gap-1'}>
        <select value={searchIn} onChange={e => { setSearchIn(e.target.value); clearResults(); }}
          className={big ? `${field} col-span-2 w-full px-3` : 'w-[92px] shrink-0 px-1 py-1 text-[11px] rounded-md border border-border bg-background'} aria-label="Search in">
          <option value="">{big ? 'Search in: All India' : 'All India'}</option>
          {(states.length ? states : INDIAN_STATES).map(s => <option key={s} value={s}>{big ? `Search in: ${titleCase(s)}` : titleCase(s)}</option>)}
        </select>
        <input value={query} onChange={e => { setQuery(e.target.value); clearResults(); }} onKeyDown={e => { if (e.key === 'Enter') runSearch(); }}
          placeholder={kind === 'include' ? 'District, city, colony or street' : 'District, city, colony or street to leave out'}
          className={big ? `${field} min-w-0 px-3 placeholder:text-muted-foreground/70` : 'flex-1 min-w-0 px-2 py-1 text-xs rounded-md border border-border bg-background'} />
        <Button size="sm" className={big ? 'h-10 w-10 shrink-0 rounded-lg p-0' : 'h-7 px-2'} variant={big ? 'default' : 'outline'} onClick={runSearch} disabled={searching} aria-label="Search area">
          {searching ? <Loader2 size={big ? 16 : 13} className="animate-spin" /> : <Search size={big ? 16 : 13} />}
        </Button>
      </div>
      {searchIn && (
        <ServiceAreaPicker state={searchIn} onBoundary={showListBoundary}
          onCity={(name, district) => { clearResults(); onShowCity(name, searchIn, district); }} />
      )}

      {text.length >= 3 && !showingResults && !searching && (
        <div className="mt-1.5 rounded-md border border-border divide-y divide-border" data-testid="place-suggestions">
          {suggestStatus === 'loading' && suggestions.length === 0 && (
            <p className="px-2 py-1.5 text-[11px] text-muted-foreground flex items-center gap-1"><Loader2 size={11} className="animate-spin" /> Finding places…</p>
          )}
          {suggestStatus === 'error' && (
            <p className="px-2 py-1.5 text-[11px] text-amber-700">Suggestions are not available right now. Press Enter to search.</p>
          )}
          {suggestions.map((s, i) => (
            <div key={i} className="flex items-center gap-1.5 px-2 py-1.5">
              <button type="button" className="flex-1 min-w-0 text-left hover:underline" title={s.description}
                onClick={() => { if (s.lat != null && s.lng != null) onShowAround(s.lat, s.lng, s.name); }}>
                <span className="block text-xs font-semibold truncate">{s.name}</span>
                <span className="block text-[10px] text-muted-foreground truncate">{s.context}</span>
              </button>
              {s.pincode && <button type="button" onClick={() => addPincode(s.pincode!, s.name)} className={actionClass}>{verb} {s.pincode}</button>}
              {s.lat != null && s.lng != null && (
                <button type="button" onClick={() => drawAt(s.lat!, s.lng!)} title="Go there and draw the zone"
                  className="shrink-0 inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border border-border hover:bg-muted">
                  <PenLine size={10} /> Draw
                </button>
              )}
            </div>
          ))}
          {suggestStatus === 'idle' && suggestions.length === 0 && (
            <p className="px-2 py-1.5 text-[11px] text-muted-foreground">No street or colony with this name.</p>
          )}
          <button type="button" onClick={runSearch} className="w-full flex items-center gap-1.5 px-2 py-1.5 text-left text-[11px] hover:bg-muted">
            <Search size={11} className="shrink-0" />
            <span className="min-w-0 truncate">Boundary of <b>“{text}”</b> (district, tehsil, city)</span>
            <span className="ml-auto shrink-0 text-muted-foreground">Enter ↵</span>
          </button>
          {suggestions.length > 0 && <p className="px-2 py-0.5 text-[9px] text-muted-foreground text-right">Places by Ola Maps</p>}
        </div>
      )}

      {results.length > 0 && correctedTo && (
        <p className="mt-1 text-[11px] text-muted-foreground">Showing results for <b>{correctedTo}</b></p>
      )}
      {results.length > 0 && (
        <div className="mt-1.5 rounded-md border border-border divide-y divide-border max-h-44 overflow-y-auto">
          {results.map((r, i) => (
            <div key={i} className="flex items-center gap-2 px-2 py-1.5">
              <button type="button" className="flex-1 min-w-0 text-left text-xs font-semibold truncate hover:underline"
                onClick={() => onPreview(zonesOf(r))} title={`${r.name} — show on the map`}>{r.label}</button>
              <button type="button" onClick={() => addResult(r)} className={actionClass}>Add</button>
            </div>
          ))}
        </div>
      )}
      {postOffices.length > 0 && (
        <div className="mt-1.5 rounded-md border border-amber-200 bg-amber-50/60" data-testid="post-office-results">
          <p className="px-2 pt-1.5 text-[11px] text-amber-800">No map boundary for this place. Use its pincode:</p>
          <div className="divide-y divide-amber-100">
            {postOffices.map((o, i) => (
              <div key={i} className="flex items-center gap-2 px-2 py-1.5">
                <span className="flex-1 min-w-0 text-xs truncate" title={`${o.name}, ${o.district}, ${o.state}`}>
                  <b>{o.name}</b> <span className="text-muted-foreground">· {o.district}</span>
                </span>
                <button type="button" onClick={() => addPincode(o.pincode, o.name)} className={actionClass}>{verb} {o.pincode}</button>
              </div>
            ))}
          </div>
        </div>
      )}
      {locations.length > 0 && (
        <div className="mt-1.5 rounded-md border border-border" data-testid="place-locations">
          <p className="px-2 pt-1.5 text-[11px] text-muted-foreground">
            {postOffices.length ? 'Or draw it on the map:' : 'No map boundary for this place. Go there and draw it:'}
          </p>
          <div className="divide-y divide-border">
            {locations.map((l, i) => (
              <div key={i} className="flex items-center gap-2 px-2 py-1.5">
                <button type="button" className="flex-1 min-w-0 text-left text-xs truncate hover:underline" title={l.context}
                  onClick={() => onShowAround(l.lat, l.lng, l.name)}>
                  <b>{l.name}</b> <span className="text-muted-foreground">· {l.context}</span>
                </button>
                <button type="button" onClick={() => drawAt(l.lat, l.lng)}
                  className="shrink-0 inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded border border-border hover:bg-muted">
                  <PenLine size={10} /> Draw here
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
