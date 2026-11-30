import { useState } from 'react';
import { TrendingUp, ChevronDown } from 'lucide-react';
import { formatCurrency } from '@/lib/mock-data';
import { getPriceLevels, PriceLevel } from './priceLevels';

const COLUMNS = 'grid grid-cols-[88px_1fr_56px_52px_16px] gap-x-2';

const formatDate = (value?: string | null) => {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const diffOf = (value: number | null | undefined, base: number | null | undefined) =>
  value === null || value === undefined || base === null || base === undefined ? null : value - base;

// Change from the prediction. More loan is good news; a higher rate is not.
const Delta = ({ diff, kind }: { diff: number | null; kind: 'amount' | 'roi' }) => {
  if (diff === null || Math.abs(diff) < (kind === 'amount' ? 1 : 0.005)) return null;
  const good = kind === 'amount' ? diff > 0 : diff < 0;
  const text = kind === 'amount' ? formatCurrency(Math.abs(diff)) : `${Math.abs(diff).toFixed(2)}%`;
  return (
    <span className={`block text-[10px] font-semibold leading-tight ${good ? 'text-emerald-600' : 'text-amber-600'}`}>
      {diff > 0 ? '+' : '-'}{text}
    </span>
  );
};

const Detail = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0">
    <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-widest">{label}</p>
    <p className="text-xs font-semibold text-foreground break-words">{value}</p>
  </div>
);

const changeText = (diff: number | null, format: (n: number) => string) => {
  if (diff === null) return 'NA';
  if (diff === 0) return 'Same';
  return `${diff > 0 ? '+' : '-'}${format(Math.abs(diff))}`;
};

const Row = ({ title, level, emptyText, predicted, note }: {
  title: string; level: PriceLevel | null; emptyText: string; predicted?: PriceLevel | null; note?: string;
}) => {
  const [open, setOpen] = useState(false);
  const amountDiff = predicted ? diffOf(level?.amount, predicted.amount) : null;
  const roiDiff = predicted ? diffOf(level?.roi, predicted.roi) : null;
  const tenureDiff = predicted ? diffOf(level?.tenure, predicted.tenure) : null;

  return (
    <div className="border-t border-border/50 first:border-t-0">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className={`${COLUMNS} w-full items-start py-2 text-left rounded-md hover:bg-muted/40 transition-colors`}
      >
        <span className="text-[10px] font-bold text-primary uppercase tracking-wide leading-5">{title}</span>
        {level ? (
          <>
            <span className="text-sm font-bold text-foreground leading-5">
              {level.amount !== null ? formatCurrency(level.amount) : 'NA'}
              <Delta diff={amountDiff} kind="amount" />
            </span>
            <span className="text-xs font-semibold text-foreground leading-5">
              {level.roi !== null ? `${level.roi}%` : 'NA'}
              <Delta diff={roiDiff} kind="roi" />
            </span>
            <span className="text-xs font-semibold text-foreground leading-5">{level.tenure !== null ? `${level.tenure}m` : 'NA'}</span>
          </>
        ) : (
          <span className="col-span-3 text-xs text-muted-foreground leading-5">{emptyText}</span>
        )}
        <ChevronDown size={14} className={`mt-0.5 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="mb-2 p-3 rounded-lg bg-muted/30 border border-border/50 grid grid-cols-2 gap-x-4 gap-y-2">
          {level ? (
            <>
              <Detail label="Amount" value={level.amount !== null ? formatCurrency(level.amount) : 'NA'} />
              <Detail label="ROI" value={level.roi !== null ? `${level.roi}%` : 'NA'} />
              <Detail label="Tenure" value={level.tenure !== null ? `${level.tenure} months` : 'NA'} />
              <Detail label="EMI" value={level.emi ? formatCurrency(level.emi) : 'NA'} />
              {predicted && (
                <>
                  <Detail label="Amount vs prediction" value={changeText(amountDiff, formatCurrency)} />
                  <Detail label="ROI vs prediction" value={changeText(roiDiff, n => `${n.toFixed(2)}%`)} />
                  <Detail label="Tenure vs prediction" value={changeText(tenureDiff, n => `${n} months`)} />
                </>
              )}
              <Detail label="Date" value={formatDate(level.at) || 'NA'} />
              <Detail label="Updated by" value={level.by || 'NA'} />
            </>
          ) : (
            <p className="col-span-2 text-xs text-muted-foreground">{emptyText}</p>
          )}
          {note && <p className="col-span-2 text-[11px] text-muted-foreground">{note}</p>}
        </div>
      )}
    </div>
  );
};

// Same look as the other cards, but closed until the header is clicked.
export default function PriceJourneyCard({ loan }: { loan: any }) {
  const [open, setOpen] = useState(false);
  const { predicted, approved, disbursed } = getPriceLevels(loan);
  return (
    <div className="bg-card border border-blue-200/50 shadow-sm rounded-2xl overflow-hidden self-start">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        data-testid="price-journey-toggle"
        className={`w-full flex items-center justify-between px-4 py-3 bg-muted/30 hover:bg-muted/50 transition-colors text-left ${open ? 'border-b border-border' : ''}`}
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-[#0024A2]/10 text-[#0024A2] flex items-center justify-center shrink-0">
            <TrendingUp size={16} />
          </div>
          <h3 className="text-sm font-bold text-foreground tracking-tight">Price Journey</h3>
        </div>
        <ChevronDown size={16} className={`text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
      <div className="p-4" data-testid="price-journey">
        <div className={`${COLUMNS} pb-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-widest`}>
          <span>Level</span><span>Amount</span><span>ROI</span><span>Tenure</span><span />
        </div>
        <Row title="Prediction" level={predicted} emptyText="Not saved at bank selection"
          note="Finonest's prediction saved when the bank was selected." />
        <Row title="Approved" level={approved} predicted={predicted}
          emptyText={disbursed ? 'Skipped (went straight to disbursal)' : 'Not approved yet'} />
        <Row title="Disbursed" level={disbursed} predicted={predicted} emptyText="Not disbursed yet" />
      </div>
      )}
    </div>
  );
}
