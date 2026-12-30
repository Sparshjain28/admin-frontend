import { useState, type ReactNode } from 'react';
import { Pencil, RefreshCw, TrendingUp } from 'lucide-react';

export type VehicleField = { label: string; value: string; tone?: 'good' | 'bad' };

type Props = {
  vehicle: string;
  plate: string;
  fields: VehicleField[];
  kilometers: string;
  /** Saves new kilometers and checks the car value again. */
  onSaveKilometers: (kilometers: string) => void;
  valuation: string;
  valuationLoading: boolean;
  onCheckValuation: () => void;
  /** What the partner still fills on this step (loan account, communication details). */
  children?: ReactNode;
};

const toneClass = { good: 'text-[#18744B]', bad: 'text-[#C0392B]' } as const;

// Add Lead step 2 on desktop. Left: number plate and vehicle name (as on the lenders step), the RC details from the lookup
// (read only, three per row), the odometer (kilometers, edited in place) and the IDV valuation. Right: only the blocks the partner fills (the children). Lookups stay in AddLead;
// the step buttons are the floating PartnerFooter.
export default function VehicleVerificationCard({
  vehicle, plate, fields, kilometers, onSaveKilometers,
  valuation, valuationLoading, onCheckValuation, children,
}: Props) {
  return (
    <div className="max-lg:space-y-[14px] lg:grid lg:grid-cols-[454fr_920fr] lg:gap-[14px] lg:items-start">
      <aside className="rounded-[28px] border border-[#DFE7EF] bg-white p-5">
        {/* Plate first, the name beside it in up to two lines (the full name shows on hover). */}
        <div className="flex items-center gap-4">
          <div className="flex h-[44px] shrink-0 items-center gap-2 rounded-[8px] border-2 border-[#191816] bg-white p-[2px] pr-3">
            <span className="flex h-full w-[26px] flex-col items-center justify-end rounded-[5px] bg-[#1B4A9C] pb-1 font-mono text-[9px] font-semibold text-white">IND</span>
            <span className="font-mono text-[18px] font-semibold tracking-wide text-[#191816]">{plate || '—'}</span>
          </div>
          <h2 title={vehicle} className="line-clamp-2 min-w-0 text-[17px] leading-snug text-[#191816]">{vehicle}</h2>
        </div>

        <p className="mt-4 text-sm text-[#696A67]">RC details</p>
        <dl className="mt-2 grid grid-cols-3 gap-2">
          {fields.map(field => (
            <div key={field.label} className="min-w-0 rounded-[12px] bg-[#F9F9F7] px-2.5 py-1.5">
              <dt className="text-[12px] text-[#696A67]">{field.label}</dt>
              <dd title={field.value} className={`mt-0.5 truncate text-[13px] font-medium ${field.tone ? toneClass[field.tone] : 'text-[#191816]'}`}>{field.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-3 rounded-[18px] border border-[#DFE7EF] px-4 py-3">
          <p className="text-sm text-[#696A67]">Odometer</p>
          <OdometerEdit kilometers={kilometers} busy={valuationLoading} onSave={onSaveKilometers} className="mt-2" />
        </div>

        <button type="button" onClick={onCheckValuation} disabled={valuationLoading} title="Check the car value again" className="mt-3 flex w-full items-center gap-3 rounded-[18px] bg-[#F7F7F5] px-4 py-2.5 text-left hover:bg-[#EDEDEA]">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white"><TrendingUp size={16} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-[#191816]">Vehicle valuation (IDV)</span>
            <span className="block text-[17px] font-semibold text-[#18744B]">{valuationLoading ? 'Calculating…' : valuation}</span>
          </span>
          <RefreshCw size={15} className={valuationLoading ? 'animate-spin text-[#01BED9]' : 'text-[#696A67]'} />
        </button>
      </aside>

      <section className="rounded-[28px] border border-[#DFE7EF] bg-white p-7">
        {/* Only the step bar: the page title above already names the step. */}
        <StepProgress current={2} className="" />

        {children && <div className="mt-6 space-y-4">{children}</div>}
      </section>
    </div>
  );
}

/**
 * The odometer digits with Edit on their left. Edit turns the digits into a field in the same place and
 * Edit into Cancel and Update, so nothing grows below. compact: the phone/tablet look (smaller digits,
 * teal text buttons).
 */
export function OdometerEdit({ kilometers, busy, onSave, compact = false, className = '' }: {
  kilometers: string;
  busy: boolean;
  onSave: (kilometers: string) => void;
  compact?: boolean;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const digits = kilometers.replace(/\D/g, '').slice(-6).padStart(6, '0').split('');
  const save = () => {
    const value = draft.replace(/\D/g, '');
    if (!value) return;
    onSave(value);
    setEditing(false);
  };
  const textBtn = compact
    ? 'h-9 px-1.5 text-sm font-semibold text-[#0E7490] disabled:opacity-50'
    : 'h-10 rounded-full bg-[#F7F7F5] px-4 text-sm font-medium text-[#191816] hover:bg-[#EDEDEA] disabled:opacity-50';
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {editing ? (
        <>
          <button type="button" onClick={() => setEditing(false)} className={compact ? 'h-9 px-1.5 text-sm font-semibold text-[#475569]' : textBtn}>Cancel</button>
          <button type="button" onClick={save} disabled={busy || !draft.replace(/\D/g, '')} className={textBtn}>Update</button>
          <input
            type="number"
            inputMode="numeric"
            aria-label="Kilometers"
            placeholder="e.g. 45000"
            autoFocus
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
            className={`min-w-0 flex-1 rounded-[10px] border border-[#CBD5E1] bg-white px-3 font-mono font-semibold text-[#191816] outline-none focus:border-[#2CC0D8] focus:ring-2 focus:ring-[#2CC0D8]/30 ${compact ? 'h-9 text-[15px]' : 'h-[48px] text-[20px]'}`}
          />
        </>
      ) : (
        <>
          <button type="button" onClick={() => { setDraft(kilometers); setEditing(true); }} aria-label="Edit kilometers" className={`flex shrink-0 items-center gap-1.5 ${textBtn}`}>
            <Pencil size={14} aria-hidden="true" />Edit
          </button>
          <div className="flex min-w-0 items-end gap-1" aria-label={`${Number(digits.join(''))} km`}>
            {digits.map((digit, i) => (
              <span key={i} aria-hidden="true" className={`flex items-center justify-center bg-[#161514] font-mono ${compact ? 'h-9 w-6 rounded-[7px] text-[17px]' : 'h-[48px] w-[32px] rounded-[9px] text-[24px]'} ${i === 5 ? 'text-[#7FDDEA]' : 'text-white'}`}>{digit}</span>
            ))}
            <span aria-hidden="true" className={`ml-1 text-[#696A67] ${compact ? 'pb-1 text-[13px]' : 'pb-1.5 text-[15px]'}`}>km</span>
          </div>
        </>
      )}
    </div>
  );
}

/** The seven Add Lead steps as the Figma progress strips. */
export const StepProgress = ({ current, className = 'mt-5' }: { current: number; className?: string }) => (
  <div className={`grid grid-cols-7 gap-1 ${className}`} role="img" aria-label={`Step ${current} of 7`}>
    {Array.from({ length: 7 }, (_, i) => (
      <span key={i} className={`h-2 rounded-full ${i < current ? 'bg-[#01BED9]' : 'bg-[#E9E9E6]'}`} />
    ))}
  </div>
);
