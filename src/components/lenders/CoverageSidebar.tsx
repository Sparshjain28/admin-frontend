import type { ReactNode } from 'react';
import { PenLine, Trash2, X } from 'lucide-react';
import { INDIAN_STATES, titleCase, zoneName, type ServiceArea } from '@/components/serviceAreaUtils';
import { cn } from '@/lib/utils';

// Left panel of the coverage editor: states, cities, "Add an area" search, map areas and pincodes,
// one block under the other (same layout as the branch service-area dialog). Colours from the theme.

type Kind = 'include' | 'exclude';

interface Props {
  kind: Kind;
  area: ServiceArea;
  update: (next: ServiceArea) => void;
  /** The "Add an area" search block. */
  search: ReactNode;
  pinText: string;
  onPinText: (text: string) => void;
  selected: number | null;
  onFocusZone: (index: number) => void;
  onDraw: () => void;
  onClearAll: () => void;
  total: number;
}

const sectionLabel = 'text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground';
const Label = ({ children }: { children: ReactNode }) => <p className={cn(sectionLabel, 'mb-2')}>{children}</p>;
const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-lg border border-dashed border-border px-3 py-2.5 text-[12px] text-muted-foreground">{children}</p>
);

export default function CoverageSidebar(p: Props) {
  const inc = p.kind === 'include';
  const word = inc ? 'Serviceable' : 'Excluded';
  const cities = inc ? p.area.include_cities : p.area.exclude_cities;
  const zones = inc ? p.area.include_polygons : p.area.exclude_polygons;
  const cityKey = inc ? 'include_cities' : 'exclude_cities';
  const zoneKey = inc ? 'include_polygons' : 'exclude_polygons';
  const chip = inc ? 'bg-emerald-50 text-emerald-700' : 'bg-destructive/10 text-destructive';
  const dot = inc ? 'bg-emerald-600' : 'bg-destructive';

  const addState = (s: string) => {
    if (s && !p.area.include_states.includes(s)) p.update({ ...p.area, include_states: [...p.area.include_states, s] });
  };

  return (
    <div className="divide-y divide-border [&>*]:py-4 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
      {inc && (
        <div>
          <Label>States</Label>
          <select value="" onChange={e => addState(e.target.value)} aria-label="Add a state"
            className="h-10 w-full rounded-lg border border-border bg-white px-3 text-[13px] text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15">
            <option value="">+ Add a state</option>
            {INDIAN_STATES.filter(s => !p.area.include_states.includes(s)).map(s => <option key={s} value={s}>{titleCase(s)}</option>)}
          </select>
          {p.area.include_states.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {p.area.include_states.map(s => (
                <span key={s} className="inline-flex h-7 items-center gap-1 rounded-full bg-primary/10 px-2.5 text-xs font-medium text-primary">
                  {titleCase(s)}
                  <button type="button" aria-label={`Remove ${titleCase(s)}`} className="rounded-full p-0.5 hover:bg-primary/15"
                    onClick={() => p.update({ ...p.area, include_states: p.area.include_states.filter(x => x !== s) })}><X size={12} /></button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div>
        <Label>{word} cities ({cities.length})</Label>
        {cities.length === 0 ? (
          <Empty>Click a city on the map to add it.</Empty>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {cities.map(c => (
              <span key={c.place_id} className={cn('inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium', chip)}>
                {c.name}{c.state ? <span className="opacity-60">· {titleCase(c.state)}</span> : null}
                <button type="button" aria-label={`Remove ${c.name}`} className="rounded-full p-0.5 hover:bg-black/5"
                  onClick={() => p.update({ ...p.area, [cityKey]: cities.filter(x => x.place_id !== c.place_id) })}><X size={12} /></button>
              </span>
            ))}
          </div>
        )}
      </div>

      {p.search}

      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className={sectionLabel}>{word} areas ({zones.length})</p>
          <button type="button" onClick={p.onDraw} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
            <PenLine size={14} /> Draw on map
          </button>
        </div>
        {zones.length === 0 ? <Empty>No areas yet. Search above, or draw one on the map.</Empty> : (
          <div className="max-h-56 space-y-1.5 overflow-y-auto">
            {zones.map((z, i) => (
              <div key={i} className={cn('flex h-10 items-center gap-2 rounded-lg border px-3 text-[13px]',
                p.selected === i ? 'border-primary bg-primary/10' : 'border-border bg-white')}>
                <span className={cn('h-2 w-2 shrink-0 rounded-full', dot)} />
                <button type="button" onClick={() => p.onFocusZone(i)} title={zoneName(z, i)}
                  className="min-w-0 flex-1 truncate text-left text-foreground hover:underline">{zoneName(z, i)}</button>
                <button type="button" aria-label={`Remove ${zoneName(z, i)}`} className="text-muted-foreground hover:text-destructive"
                  onClick={() => p.update({ ...p.area, [zoneKey]: zones.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
              </div>
            ))}
            {p.selected !== null && <p className="text-[11px] text-muted-foreground">Drag the white corners on the map to change the shape.</p>}
          </div>
        )}
      </div>

      <div>
        <Label>{inc ? 'Pincodes' : 'Excluded pincodes'}</Label>
        <textarea value={p.pinText} onChange={e => p.onPinText(e.target.value)} rows={3}
          placeholder="302001, 302017 … (paste a list, or click a pincode on the map)"
          className={cn('w-full resize-y rounded-lg border bg-white px-3 py-2 text-[13px] text-foreground outline-none placeholder:text-muted-foreground/70 focus:ring-2',
            inc ? 'border-border focus:border-primary focus:ring-primary/15' : 'border-destructive/30 focus:border-destructive focus:ring-destructive/15')} />
      </div>

      {p.total > 0 && (
        <div className="flex items-center justify-between text-[13px]">
          <span className="text-muted-foreground">{p.total} {inc ? 'selected' : 'excluded'} in all</span>
          <button type="button" onClick={p.onClearAll} className="font-semibold text-destructive hover:underline">Clear all</button>
        </div>
      )}
    </div>
  );
}
