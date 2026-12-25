import { useEffect, useRef, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { API_URL, getAuthHeaders } from '@/lib/api';

// Find My Car Value without an RC number: search the car (fills Make, Model, Trim) or pick Category -> Make -> Model ->
// Year -> Trim; Year and KMs driven are always entered by hand.
// The lists and the value come from our valuation engine through /find-lender/manual-catalogue and /find-lender/manual-value.

interface Option {
  value: string | number;
  label: string;
}

export interface ManualCarValueData {
  fair_market_retail_value: number;
  vehicle_make?: string;
  vehicle_model?: string;
  variant?: string;
  manufacturing_year?: number | string;
  fuel_type?: string;
  transmission?: string;
  image_url?: string;
  selection?: { label?: string; odometer_km?: number | null };
}

interface Props {
  onResult: (data: ManualCarValueData, kmsDriven: number | null) => void;
}

const MAX_KM = 2000000;

async function fetchOptions(params: Record<string, string>): Promise<{ options: Option[]; categories?: Option[] }> {
  const query = new URLSearchParams(params).toString();
  const response = await fetch(`${API_URL}/find-lender/manual-catalogue${query ? `?${query}` : ''}`, { headers: getAuthHeaders() });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error || 'Could not load the car list');
  return { options: Array.isArray(body?.options) ? body.options : [], categories: body?.categories };
}

const selectClass =
  'w-full appearance-none bg-transparent border-0 border-b border-border rounded-none px-0 py-3 pr-7 text-base truncate ' +
  'focus:outline-none focus:border-primary disabled:cursor-not-allowed';

function Dropdown({ id, placeholder, value, options, loading, disabled, onChange }: {
  id: string;
  placeholder: string;
  value: string;
  options: Option[];
  loading: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className={`relative ${disabled || loading ? 'opacity-60' : ''}`}>
      <label htmlFor={id} className="sr-only">{placeholder}</label>
      <svg aria-hidden="true" viewBox="0 0 12 8" className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 w-3 h-2 fill-muted-foreground">
        <path d="M0 0h12L6 8z" />
      </svg>
      <select
        id={id}
        value={value}
        disabled={disabled || loading}
        onChange={(e) => onChange(e.target.value)}
        className={`${selectClass} ${value ? 'text-foreground' : 'text-muted-foreground'}`}
      >
        <option value="" disabled>{loading ? 'Loading…' : placeholder}</option>
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)} className="text-foreground">{o.label}</option>
        ))}
      </select>
    </div>
  );
}

interface SearchResult {
  label: string;
  make: string;
  model: string;
  trim: string;
  years: number[];
}

/** Search box: type 'swift vxi', pick a car, and Make, Model and Trim are filled in. */
function CarSearchBox({ onPick }: { onPick: (r: SearchResult) => void }) {
  const [text, setText] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [searching, setSearching] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    const q = text.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    const id = ++requestId.current;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`${API_URL}/find-lender/manual-search?q=${encodeURIComponent(q)}`, { headers: getAuthHeaders() });
        const body = await response.json().catch(() => ({}));
        if (id !== requestId.current) return; // a newer search is on its way
        if (!response.ok) throw new Error(body?.error || 'Could not search the car list');
        setResults(Array.isArray(body?.results) ? body.results : []);
        setActive(-1);
        setOpen(true);
      } catch (err) {
        if (id === requestId.current) {
          setResults([]);
          toast.error(err instanceof Error ? err.message : 'Could not search the car list');
        }
      } finally {
        if (id === requestId.current) setSearching(false);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [text]);

  const choose = (r: SearchResult) => {
    onPick(r);
    setText(r.label);
    setOpen(false);
    setResults([]);
    requestId.current += 1; // the text change above must not search again
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || !results.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => (i + 1) % results.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => (i <= 0 ? results.length - 1 : i - 1)); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); choose(results[active]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div className="relative">
      <label htmlFor="mcv-search" className="sr-only">Search car</label>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
      <input
        id="mcv-search"
        type="text"
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls="mcv-search-list"
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `mcv-search-${active}` : undefined}
        autoComplete="off"
        value={text}
        onChange={(e) => { setText(e.target.value); setOpen(true); }}
        onKeyDown={onKeyDown}
        onFocus={() => results.length && setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        placeholder="Search car, e.g. Swift VXI"
        className="w-full bg-background border border-border rounded-xl pl-9 pr-9 py-3 text-base focus:outline-none focus:ring-2 focus:ring-primary/20"
      />
      {searching ? (
        <Loader2 aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-muted-foreground" />
      ) : text ? (
        <button type="button" aria-label="Clear search" onClick={() => { setText(''); setResults([]); setOpen(false); }}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted-foreground hover:text-foreground">
          <X className="w-4 h-4" />
        </button>
      ) : null}
      {open && text.trim().length >= 2 && !searching && (
        <ul id="mcv-search-list" role="listbox"
          className="absolute z-20 mt-1 w-full max-h-72 overflow-auto bg-card border border-border rounded-xl shadow-lg py-1">
          {results.length ? results.map((r, i) => (
            <li
              key={`${r.make}-${r.model}-${r.trim}`}
              id={`mcv-search-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); choose(r); }}
              className={`px-3 py-2.5 text-sm cursor-pointer ${i === active ? 'bg-muted' : 'hover:bg-muted/60'}`}
            >
              {r.label}
            </li>
          )) : (
            <li className="px-3 py-2.5 text-sm text-muted-foreground">No car found. Try fewer words.</li>
          )}
        </ul>
      )}
    </div>
  );
}

export default function ManualCarValueForm({ onResult }: Props) {
  const [categories, setCategories] = useState<Option[]>([]);
  const [makes, setMakes] = useState<Option[]>([]);
  const [models, setModels] = useState<Option[]>([]);
  const [years, setYears] = useState<Option[]>([]);
  const [trims, setTrims] = useState<Option[]>([]);
  const [category, setCategory] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [trim, setTrim] = useState('');
  const [kms, setKms] = useState('');
  const [loadingLevel, setLoadingLevel] = useState<'make' | 'model' | 'year' | 'trim' | null>('make');
  const [submitting, setSubmitting] = useState(false);
  // trim picked in the search box: filled in as soon as the year (typed by hand) loads the trims
  const pendingTrim = useRef('');

  const load = async (level: 'make' | 'model' | 'year' | 'trim', params: Record<string, string>, set: (o: Option[]) => void) => {
    setLoadingLevel(level);
    try {
      const { options, categories: cats } = await fetchOptions(params);
      set(options);
      if (cats && cats.length) {
        setCategories(cats);
        if (cats.length === 1) setCategory(String(cats[0].value));
      }
      return options;
    } catch (err) {
      set([]);
      toast.error(err instanceof Error ? err.message : 'Could not load the car list');
      return [];
    } finally {
      setLoadingLevel(null);
    }
  };

  useEffect(() => {
    void load('make', {}, setMakes);
  }, []);

  const pickMake = (value: string) => {
    pendingTrim.current = '';
    setMake(value); setModel(''); setYear(''); setTrim(''); setModels([]); setYears([]); setTrims([]);
    if (value) void load('model', { make: value }, setModels);
  };
  const pickModel = (value: string) => {
    pendingTrim.current = '';
    setModel(value); setYear(''); setTrim(''); setYears([]); setTrims([]);
    if (value) void load('year', { make, model: value }, setYears);
  };
  const pickYear = (value: string) => {
    setYear(value); setTrim(''); setTrims([]);
    if (!value) return;
    void load('trim', { make, model, year: value }, setTrims).then((options) => {
      const wanted = pendingTrim.current;
      if (wanted && options.some((o) => String(o.value) === wanted)) setTrim(wanted);
    });
  };

  // A car picked in the search box: Make, Model and Trim are filled in; Year (only the years that trim was sold in)
  // and KMs driven are still entered by hand.
  const pickSearchResult = (r: SearchResult) => {
    pendingTrim.current = r.trim;
    setMake(r.make); setModel(r.model); setYear(''); setTrim(''); setTrims([]);
    setYears(r.years.map((y) => ({ value: y, label: String(y) })));
    void load('model', { make: r.make }, setModels);
  };

  const pickTrim = (value: string) => {
    pendingTrim.current = '';
    setTrim(value);
  };

  const kmNumber = kms === '' ? null : Number(kms);
  const ready = Boolean(category && make && model && year && trim) && (kmNumber === null || (Number.isInteger(kmNumber) && kmNumber <= MAX_KM));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) {
      toast.error('Please select category, make, model, year and trim');
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/find-lender/manual-value`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ category, make, model, year: Number(year), trim, ...(kmNumber !== null ? { kilometers: kmNumber } : {}) }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.error || 'Could not find the value of this car');
      const data = body?.data as ManualCarValueData | undefined;
      if (!data || !(Number(data.fair_market_retail_value) > 0)) throw new Error('Could not find the value of this car');
      onResult(data, kmNumber);
      toast.success('Car value found successfully');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not find the value of this car');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <CarSearchBox onPick={pickSearchResult} />
      <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />or select<span className="h-px flex-1 bg-border" />
      </div>
      <div className="grid grid-cols-2 gap-x-5 gap-y-1">
        <Dropdown id="mcv-category" placeholder="Select Category" value={category} options={categories}
          loading={loadingLevel === 'make' && !categories.length} disabled={false} onChange={setCategory} />
        <Dropdown id="mcv-make" placeholder="Select Make" value={make} options={makes}
          loading={loadingLevel === 'make'} disabled={!category} onChange={pickMake} />
        <Dropdown id="mcv-model" placeholder="Select Model" value={model} options={models}
          loading={loadingLevel === 'model'} disabled={!make} onChange={pickModel} />
        <Dropdown id="mcv-year" placeholder="Select Year" value={year} options={years}
          loading={loadingLevel === 'year'} disabled={!model} onChange={pickYear} />
        <Dropdown id="mcv-trim" placeholder="Select Trim" value={trim} options={trims}
          loading={loadingLevel === 'trim'} disabled={!year} onChange={pickTrim} />
        <div>
          <label htmlFor="mcv-kms" className="sr-only">KMs Driven</label>
          <input
            id="mcv-kms"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={kms ? Number(kms).toLocaleString('en-IN') : ''}
            onChange={(e) => setKms(e.target.value.replace(/\D/g, '').slice(0, 7))}
            placeholder="Enter KMs Driven"
            className="w-full bg-transparent border-0 border-b border-border rounded-none px-0 py-3 text-base focus:outline-none focus:border-primary placeholder:text-muted-foreground"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting || !ready}
        className="w-full bg-primary text-primary-foreground py-3.5 rounded-xl font-medium flex items-center justify-center gap-2 hover:bg-primary/90 active:scale-[0.98] transition-all disabled:opacity-70 disabled:active:scale-100"
      >
        {submitting ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Fetching Value...
          </>
        ) : (
          <>
            <Search className="w-5 h-5" />
            Check Value
          </>
        )}
      </button>
    </form>
  );
}
