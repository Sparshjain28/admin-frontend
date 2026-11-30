import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { titleCase, type Point } from '@/components/serviceAreaUtils';
import { getJson, errorText } from '@/components/serviceAreaApi';

// District → tehsil / city of the state chosen in "Search in" (lists from the Local Government Directory).
// A district or tehsil comes with its map boundary (OpenStreetMap); a city with Google's.

export interface BoundaryResult { name: string; label: string; kind: string; lat: number; lng: number; polygons: Point[][]; has_boundary: boolean }
interface Parts { district: string | null; tehsils: string[]; cities: string[]; other_cities: string[] }

interface Props {
  state: string;
  onBoundary: (results: BoundaryResult[]) => void;
  onCity: (name: string, district: string) => void;
}

// The lists do not change while the app runs.
const districtCache = new Map<string, string[]>();
const partsCache = new Map<string, Parts>();

const selectClass = 'w-full min-w-0 px-1 py-1 text-[11px] rounded-md border border-border bg-background disabled:opacity-50';

export default function ServiceAreaPicker({ state, onBoundary, onCity }: Props) {
  const [districts, setDistricts] = useState<string[]>(districtCache.get(state) || []);
  const [district, setDistrict] = useState('');
  const [parts, setParts] = useState<Parts | null>(null);
  const [tehsil, setTehsil] = useState('');
  const [city, setCity] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  // Districts, and every city of the state (for a city picked without a district).
  useEffect(() => {
    let cancelled = false;
    setDistrict(''); setTehsil(''); setCity(''); setParts(partsCache.get(`${state}|`) || null);
    (async () => {
      try {
        if (!districtCache.has(state)) districtCache.set(state, (await getJson(`/banks/geo/districts?state=${encodeURIComponent(state)}`)).districts);
        if (!partsCache.has(`${state}|`)) partsCache.set(`${state}|`, await getJson(`/banks/geo/district-parts?state=${encodeURIComponent(state)}`));
        if (cancelled) return;
        setDistricts(districtCache.get(state) || []);
        setParts(partsCache.get(`${state}|`) || null);
      } catch (e) {
        if (!cancelled) toast.error(errorText(e, 'Could not load the districts'));
      }
    })();
    return () => { cancelled = true; };
  }, [state]);

  const showBoundary = async (kind: 'district' | 'tehsil', name: string, inDistrict = '') => {
    setBusy(`${kind}:${name}`);
    try {
      const q = new URLSearchParams({ kind, name, district: inDistrict, state });
      const results: BoundaryResult[] = (await getJson(`/banks/geo/boundary?${q}`)).results || [];
      if (!results.length) {
        toast.info(`No map boundary found for ${name}${kind === 'tehsil' ? ' tehsil' : ''}. Draw it on the map, or add its pincodes.`);
      }
      onBoundary(results);
    } catch (e) {
      toast.error(errorText(e, 'Could not load the boundary'));
    } finally {
      setBusy(null);
    }
  };

  const pickDistrict = async (name: string) => {
    setDistrict(name); setTehsil(''); setCity('');
    if (!name) { setParts(partsCache.get(`${state}|`) || null); return; }
    const key = `${state}|${name}`;
    try {
      if (!partsCache.has(key)) {
        partsCache.set(key, await getJson(`/banks/geo/district-parts?state=${encodeURIComponent(state)}&district=${encodeURIComponent(name)}`));
      }
      setParts(partsCache.get(key) || null);
    } catch (e) {
      toast.error(errorText(e, 'Could not load the tehsils and cities'));
    }
    showBoundary('district', name);
  };
  const pickTehsil = (name: string) => { setTehsil(name); setCity(''); if (name) showBoundary('tehsil', name, district); };
  const pickCity = (name: string) => { setCity(name); setTehsil(''); if (name) onCity(name, district); };

  const stateName = titleCase(state);
  return (
    <div className="mt-1.5 grid grid-cols-3 gap-1" data-testid="area-picker">
      <select value={district} onChange={e => pickDistrict(e.target.value)} className={selectClass} aria-label="District">
        <option value="">{districts.length ? 'District' : 'Loading…'}</option>
        {districts.map(d => <option key={d} value={d}>{d}</option>)}
      </select>
      <select value={tehsil} onChange={e => pickTehsil(e.target.value)} className={selectClass} aria-label="Tehsil" disabled={!district}>
        <option value="">{district ? 'Tehsil' : 'Tehsil (pick district)'}</option>
        {(district ? parts?.tehsils || [] : []).map(t => <option key={t} value={t}>{t}</option>)}
      </select>
      <select value={city} onChange={e => pickCity(e.target.value)} className={selectClass} aria-label="City">
        <option value="">City</option>
        {district && (parts?.cities.length || 0) > 0 && (
          <optgroup label={`In ${district}`}>{parts!.cities.map(c => <option key={`d-${c}`} value={c}>{c}</option>)}</optgroup>
        )}
        {(parts?.other_cities.length || 0) > 0 && (
          <optgroup label={district ? `Other cities in ${stateName}` : `Cities in ${stateName}`}>
            {parts!.other_cities.map(c => <option key={`s-${c}`} value={c}>{c}</option>)}
          </optgroup>
        )}
      </select>
      {busy && (
        <p className="col-span-3 text-[11px] text-muted-foreground flex items-center gap-1">
          <Loader2 size={11} className="animate-spin" /> Loading the boundary of {busy.split(':')[1]}…
        </p>
      )}
    </div>
  );
}
