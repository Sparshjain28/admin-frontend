import type { RcLedgerSummary } from '../../types/rcLedger';
import { formatInrExact } from './rcLedgerFormatters';

interface RcKpiStripProps {
  summary: RcLedgerSummary;
}

/** Renders the 4 financial summary KPI cards with Credits, Paid, Locked, and Available limit. */
export default function RcKpiStrip({ summary }: RcKpiStripProps) {
  const creditSubtext = summary.billNumber
    ? summary.primaryUtr
      ? `Bill ${summary.billNumber} · UTR ${summary.primaryUtr}`
      : `Bill ${summary.billNumber} mapped`
    : 'Awaiting bill mapping';

  const paidSubtext =
    summary.paidCount > 0
      ? `${summary.paidCount} settled payment${summary.paidCount === 1 ? '' : 's'}`
      : 'No payment released yet';

  const lockedSubtext = `${summary.openRequestsCount} open request${summary.openRequestsCount === 1 ? '' : 's'}`;

  const availablePositive = summary.availableForNewRequest > 0;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
      {/* 1. Loan amount (payment limit) */}
      <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-2xs hover:border-slate-300 transition-colors">
        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Loan amount (limit)</p>
        <p className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums mt-0.5 tracking-tight">
          {formatInrExact(summary.loanLimit ?? summary.creditsMapped)}
        </p>
        <p className="text-[10px] text-slate-400 mt-0.5 truncate" title={creditSubtext}>
          {creditSubtext}
        </p>
      </div>

      {/* 2. Paid out (Dr) */}
      <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-2xs hover:border-slate-300 transition-colors">
        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Paid out (Dr)</p>
        <p className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums mt-0.5 tracking-tight">
          {formatInrExact(summary.paidOut)}
        </p>
        <p className="text-[10px] text-slate-400 mt-0.5 truncate">{paidSubtext}</p>
      </div>

      {/* 3. Locked in requests */}
      <div className="bg-teal-50/25 border border-teal-400/90 rounded-xl px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-2xs">
        <p className="text-[10px] font-bold text-teal-800 uppercase tracking-wider inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-teal-500 inline-block" />
          <span>Locked in requests</span>
        </p>
        <p className="text-lg sm:text-xl font-bold text-teal-950 tabular-nums mt-0.5 tracking-tight">
          {formatInrExact(summary.lockedInRequests)}
        </p>
        <p className="text-[10px] text-teal-700/80 mt-0.5 truncate font-medium">{lockedSubtext}</p>
      </div>

      {/* 4. Available for new request */}
      <div
        className={`rounded-xl px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-2xs border ${
          availablePositive
            ? 'border-emerald-500 bg-emerald-50/25'
            : 'border-slate-300 bg-slate-50'
        }`}
      >
        <p
          className={`text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 ${
            availablePositive ? 'text-emerald-800' : 'text-slate-600'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full inline-block ${
              availablePositive ? 'bg-emerald-500' : 'bg-slate-400'
            }`}
          />
          <span>Available for new request</span>
        </p>
        <p
          className={`text-lg sm:text-xl font-bold tabular-nums mt-0.5 tracking-tight ${
            availablePositive ? 'text-emerald-950' : 'text-slate-700'
          }`}
        >
          {formatInrExact(summary.availableForNewRequest)}
        </p>
        <p className="text-[10px] text-emerald-700/80 mt-0.5 truncate font-medium">
          Credits − Paid − Locked
        </p>
      </div>
    </div>
  );
}

