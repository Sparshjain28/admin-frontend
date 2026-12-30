import React from 'react';
import { Percent, CalendarDays, FileText, Car, Stamp, ClipboardCheck, Receipt, Lock, Wallet } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { isLightColor, LenderLogo, useLenderColor } from '@/components/PartnerLenderCard';

interface LenderOffer {
  roi_concessions?: { reason: string; percent: number; applied?: number }[];
  roi_floor?: number;
  min_tenure?: number | null;
  max_tenure?: number | null;
  tenure?: number | null;
  processing_fee?: number | null;
  stamp_duty?: number | null;
  stamp_duty_percent?: number | null;
  prepayment_charges?: number | null;
  foreclosure_charges?: number | null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bank: { bank_name?: string; logo_url?: string | null; bre?: { offer?: LenderOffer | null } | null };
  isNewCar: boolean;
  loanAmountText: string;
  emiText: string;
  roiText: string;
  tenureText: string;
  onApply: () => void;
}

const POLICY = 'As per lender policy';
const GOVT = 'As per State Govt. Norms';
const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

const CONCESSION_LABELS: Record<string, string> = { EV: 'EV', BOB_HOME_LOAN_ACTIVE: 'BOB Home Loan' };

function ChargeTile({ icon: Icon, label, value, note, wide, color }: { icon: React.ElementType; label: string; value: string; note?: string; wide?: boolean; color: string }) {
  return (
    <div className={`rounded-xl border bg-white px-3 py-2.5 ${wide ? 'col-span-2' : ''}`} style={{ borderColor: `${color}33` }}>
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500"><Icon size={13} className="text-slate-400 shrink-0" />{label}</p>
      <p className="mt-0.5 text-[13px] font-bold text-slate-800 leading-snug">{value}</p>
      {note && <p className="mt-0.5 text-[10px] leading-snug text-slate-400">{note}</p>}
    </div>
  );
}

// "7.9% p.a." / "7.9" -> "7.90%"; anything without a number is shown as given.
const formatRoi = (text: string) => {
  const n = parseFloat(String(text).replace(/[^0-9.]/g, ''));
  if (Number.isNaN(n)) return text;
  return `${n.toFixed(2)}%${/onwards/i.test(text) ? ' onwards' : ''}`;
};

// "Charges View" popup for a lender card: the summary of charges. Figures the
// lender's policy computed (BRE offer) are shown as amounts; anything the
// policy does not define falls back to "As per lender policy".
export default function LenderChargesDialog({ open, onOpenChange, bank, isNewCar, loanAmountText, emiText, roiText, tenureText, onApply }: Props) {
  const offer: LenderOffer = bank?.bre?.offer || {};
  // The popup takes the lender's colour (from its logo), like its card.
  const color = useLenderColor(bank?.bank_name, bank?.logo_url) || '#2563EB';
  const lightColor = isLightColor(color);

  const concessions = offer.roi_concessions || [];
  const roiNote = concessions.length
    ? concessions.map(c => {
        const label = CONCESSION_LABELS[c.reason] || c.reason;
        const applied = c.applied ?? c.percent;
        return applied > 0 ? `Includes ${label} concession −${applied}%` : `${label} concession not applied (lowest rate already)`;
      }).join(' · ')
    : undefined;

  const tenureMonths = offer.tenure ?? offer.max_tenure;
  const tenureValue = tenureMonths ? `${tenureMonths} months` : tenureText;
  const processingFee = offer.processing_fee === 0 ? 'Nil'
    : offer.processing_fee != null ? `${rupees(offer.processing_fee)} (incl. GST)` : POLICY;
  const stampDuty = offer.stamp_duty != null ? rupees(offer.stamp_duty) : GOVT;
  const stampNote = offer.stamp_duty != null && offer.stamp_duty_percent != null ? `${offer.stamp_duty_percent}% of loan amount` : undefined;
  const foreclosure = offer.foreclosure_charges === 0 ? 'No foreclosure charges' : POLICY;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-32px)] max-w-[420px] p-0 gap-0 overflow-hidden rounded-2xl" style={{ background: `linear-gradient(180deg, ${color}10, #FFFFFF 55%), #FFFFFF`, borderColor: `${color}40` }}>
        {/* Clicks inside the portal still bubble to the lender card in React's tree. */}
        <div onClick={(e) => e.stopPropagation()} className="flex max-h-[90vh] flex-col">
          <DialogTitle className="shrink-0 border-b text-center text-base font-bold text-slate-800 py-3.5" style={{ background: `linear-gradient(135deg, ${color}2E, ${color}12)`, borderColor: `${color}33` }}>Charges View</DialogTitle>
          <DialogDescription className="sr-only">Loan amount, EMI and summary of charges for {bank?.bank_name}</DialogDescription>

          <div className="overflow-y-auto">
            <div className="grid grid-cols-3 border-b text-center" style={{ background: `${color}0F`, borderColor: `${color}26` }}>
              <div className="flex flex-col items-center justify-center gap-1 p-2.5 border-r border-slate-200">
                <p className="text-[11px] text-slate-400">Lender</p>
                <div className="flex items-center gap-1.5">
                  <LenderLogo name={bank?.bank_name || ''} logoUrl={bank?.logo_url} className="h-5 w-8 object-contain" fallbackClassName="flex h-5 min-w-[28px] items-center justify-center rounded bg-slate-200 px-1 text-[9px] font-extrabold text-slate-600" />
                  <p className="text-[12px] font-bold text-slate-800 leading-tight">{bank?.bank_name}</p>
                </div>
              </div>
              <div className="flex flex-col items-center justify-center gap-1 p-2.5 border-r border-slate-200">
                <p className="text-[11px] text-slate-400">Loan Amount</p>
                <p className="text-[14px] font-bold text-slate-800">{loanAmountText}</p>
              </div>
              <div className="flex flex-col items-center justify-center gap-1 p-2.5">
                <p className="text-[11px] text-slate-400">EMI</p>
                <p className="text-[14px] font-bold" style={{ color: lightColor ? '#0B1E36' : color }}>{emiText}</p>
              </div>
            </div>

            <div className="p-3.5 space-y-2.5">
              <p className="flex items-center justify-center gap-1.5 text-[13px] font-bold text-slate-800"><Receipt size={14} />Summary of Charges</p>
              <div className="grid grid-cols-2 gap-2">
                <ChargeTile color={color} icon={Percent} label="Interest Rate (p.a.)" value={formatRoi(roiText)} note={roiNote} />
                <ChargeTile color={color} icon={CalendarDays} label="Tenure" value={tenureValue} />
                <ChargeTile color={color} icon={FileText} label="Processing Fees" value={processingFee} />
                <ChargeTile color={color} icon={Stamp} label="Stamp Duty" value={stampDuty} note={stampNote} />
                <ChargeTile color={color} icon={Car} label="RTO Charges" value={GOVT} />
                <ChargeTile color={color} icon={ClipboardCheck} label="Valuation Charges" value={isNewCar ? 'Not applicable' : POLICY} />
                <ChargeTile color={color} icon={Wallet} label="Prepayment Charges" value={offer.prepayment_charges === 0 ? 'Nil' : POLICY} />
                <ChargeTile color={color} icon={FileText} label="Other / Documentation" value={POLICY} />
                <ChargeTile color={color} icon={Lock} label="Foreclosure Charges" value={foreclosure} wide />
              </div>
              {bank?.bre && (
                <p className="text-center text-[10px] text-slate-400">*Figures are calculated according to our lender policy.</p>
              )}
            </div>
          </div>

          <div className="shrink-0 bg-white p-3 border-t" style={{ borderColor: `${color}26` }}>
            <button
              type="button"
              onClick={() => { onOpenChange(false); onApply(); }}
              style={{ background: color, color: lightColor ? '#0B1E36' : '#FFFFFF' }}
              className="w-full py-3 rounded-xl font-bold text-[14px] transition-opacity hover:opacity-90"
            >
              Apply Now
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
