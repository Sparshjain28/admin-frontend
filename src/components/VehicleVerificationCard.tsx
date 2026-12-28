import type { ReactNode } from 'react';
import { RefreshCw, TrendingUp } from 'lucide-react';

export type VehicleField = { label: string; value: string; tone?: 'good' | 'bad' };

type Props = {
  vehicle: string;
  plate: string;
  matched: boolean;
  fields: VehicleField[];
  kilometers: string;
  onKilometersChange: (value: string) => void;
  onUpdateKilometers: () => void;
  valuation: string;
  valuationLoading: boolean;
  onCheckValuation: () => void;
  /** What the partner still fills on this step (loan account, communication details). */
  children?: ReactNode;
};

const toneClass = { good: 'text-[#18744B]', bad: 'text-[#C0392B]' } as const;

// Add Lead step 2 on desktop. Left: vehicle name and number plate, the RC details from the lookup (read only, two per row),
// the odometer (kilometers) and the IDV valuation. Right: only the blocks the partner fills (the children). Lookups stay in AddLead;
// the step buttons are the floating PartnerFooter.
export default function VehicleVerificationCard({
  vehicle, plate, matched, fields, kilometers, onKilometersChange, onUpdateKilometers,
  valuation, valuationLoading, onCheckValuation, children,
}: Props) {
  const digits = kilometers.replace(/\D/g, '').slice(-6).padStart(6, '0').split('');
  return (
    <div className="max-lg:space-y-[14px] lg:grid lg:grid-cols-[454fr_920fr] lg:gap-[14px] lg:items-start">
      <aside className="rounded-[28px] border border-[#DFE7EF] bg-white p-6">
        {/* Name on its own line (a long one ends with …, the full name shows on hover); plate and chip below it. */}
        <h2 title={vehicle} className="truncate text-[22px] leading-tight tracking-[-0.4px] text-[#191816]">{vehicle}</h2>
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${matched ? 'bg-[#DCF5E5] text-[#18744B]' : 'bg-[#FFF1E6] text-[#C2570C]'}`}>
            {matched ? 'Vehicle matched' : 'Not verified'}
          </span>
          <div className="flex h-[44px] shrink-0 items-center gap-2 rounded-[8px] border-2 border-[#191816] bg-white p-[2px] pr-3">
            <span className="flex h-full w-[26px] flex-col items-center justify-end rounded-[5px] bg-[#1B4A9C] pb-1 font-mono text-[9px] font-semibold text-white">IND</span>
            <span className="font-mono text-[18px] font-semibold tracking-wide text-[#191816]">{plate || '—'}</span>
          </div>
        </div>

        <p className="mt-6 text-sm text-[#696A67]">RC details</p>
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3">
          {fields.map(field => (
            <div key={field.label} className="min-w-0 rounded-[14px] bg-[#F9F9F7] px-3 py-[10px] last:odd:col-span-2">
              <dt className="text-[12px] text-[#696A67]">{field.label}</dt>
              <dd title={field.value} className={`mt-1 truncate text-[14px] font-medium ${field.tone ? toneClass[field.tone] : 'text-[#191816]'}`}>{field.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-4 rounded-[18px] border border-[#DFE7EF] p-4">
          <p className="text-sm text-[#696A67]">Odometer</p>
          <div className="mt-3 flex items-end gap-1" aria-hidden="true">
            {digits.map((digit, i) => (
              <span key={i} className={`flex h-[48px] w-[32px] items-center justify-center rounded-[9px] bg-[#161514] font-mono text-[24px] ${i === 5 ? 'text-[#7FDDEA]' : 'text-white'}`}>{digit}</span>
            ))}
            <span className="ml-2 pb-1.5 text-[15px] text-[#696A67]">km</span>
          </div>
          <div className="mt-3 flex gap-2">
            <input
              type="number"
              aria-label="Kilometers"
              placeholder="e.g. 45000"
              value={kilometers}
              onChange={e => onKilometersChange(e.target.value)}
              className="h-11 min-w-0 flex-1 rounded-full bg-[#F7F7F5] px-4 text-sm font-medium text-[#191816] outline-none focus:ring-2 focus:ring-[#01BED9]/40"
            />
            <button type="button" onClick={onUpdateKilometers} disabled={valuationLoading} className="h-11 rounded-full bg-[#F7F7F5] px-5 text-sm font-medium text-[#191816] hover:bg-[#EDEDEA] disabled:opacity-50">Update</button>
          </div>
        </div>

        <button type="button" onClick={onCheckValuation} disabled={valuationLoading} className="mt-4 flex w-full items-center gap-3 rounded-[18px] bg-[#F7F7F5] px-4 py-4 text-left hover:bg-[#EDEDEA]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white"><TrendingUp size={17} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-[#191816]">Vehicle valuation (IDV)</span>
            <span className="block text-[17px] font-semibold text-[#18744B]">{valuationLoading ? 'Calculating…' : valuation}</span>
            <span className="block text-[12px] text-[#696A67]">Tap to check again</span>
          </span>
          <RefreshCw size={15} className={valuationLoading ? 'animate-spin text-[#01BED9]' : 'text-[#696A67]'} />
        </button>
      </aside>

      <section className="rounded-[28px] border border-[#DFE7EF] bg-white p-7">
        <p className="text-sm text-[#696A67]">Vehicle check</p>
        <h2 className="mt-1 text-[27px] leading-tight tracking-[-0.6px] text-[#191816]">Vehicle verification</h2>
        <StepProgress current={2} />

        {children && <div className="mt-6 space-y-4">{children}</div>}
      </section>
    </div>
  );
}

/** The seven Add Lead steps as the Figma progress strips. */
export const StepProgress = ({ current }: { current: number }) => (
  <div className="mt-5 grid grid-cols-7 gap-1" role="img" aria-label={`Step ${current} of 7`}>
    {Array.from({ length: 7 }, (_, i) => (
      <span key={i} className={`h-2 rounded-full ${i < current ? 'bg-[#01BED9]' : 'bg-[#E9E9E6]'}`} />
    ))}
  </div>
);
