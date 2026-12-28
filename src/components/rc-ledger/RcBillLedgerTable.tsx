import { FileText } from 'lucide-react';
import type { RcBillLedgerRow, RcLedgerDocument, RcLedgerSummary } from '../../types/rcLedger';
import {
  formatDayMonth,
  formatInrExact,
  formatShortDate,
  getToneBadgeClasses,
} from './rcLedgerFormatters';

interface RcBillLedgerTableProps {
  rows: RcBillLedgerRow[];
  summary: RcLedgerSummary;
  onViewDocument: (doc: RcLedgerDocument) => void;
}

/** Renders the 7-column Image-1 style Bill Ledger table with locked-request bracketed DR and available summary footer. */
export default function RcBillLedgerTable({
  rows,
  summary,
  onViewDocument,
}: RcBillLedgerTableProps) {
  return (
    <div className="bg-white border border-slate-300 rounded-xl p-3 sm:p-3.5 shadow-2xs">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900">Bill ledger</h2>
            <span className="text-[10px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-300">
              {rows.length} {rows.length === 1 ? 'entry' : 'entries'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Locked amounts stay in brackets until Admin pays them
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 py-6 px-4 text-center">
          <p className="text-sm font-medium text-slate-600">
            No bill credit or ledger transactions yet
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Upload a DM / mapping request above so Accountant can map the bill and credit limit.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table with Crisp Borders */}
          <div className="hidden md:block overflow-x-auto rounded-lg border border-slate-300 bg-white shadow-2xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b-2 border-slate-300 text-[10px] font-bold uppercase tracking-wider text-slate-700">
                  <th className="py-2 px-3 border-r border-slate-300 whitespace-nowrap">Date</th>
                  <th className="py-2 px-3 border-r border-slate-300">Particular</th>
                  <th className="py-2 px-3 border-r border-slate-300">Reference</th>
                  <th className="py-2 px-3 text-right border-r border-slate-300 whitespace-nowrap">Dr</th>
                  <th className="py-2 px-3 text-right border-r border-slate-300 whitespace-nowrap">Cr</th>
                  <th className="py-2 px-3 text-right border-r border-slate-300 whitespace-nowrap">Balance</th>
                  <th className="py-2 px-3 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {rows.map((row) => {
                  const statusMeta = [
                    row.statusActor,
                    row.statusDate ? formatDayMonth(row.statusDate) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <tr
                      key={row.id}
                      className={
                        row.rowType === 'withdrawn_request'
                          ? 'bg-amber-50/25 hover:bg-amber-50/45 transition-colors align-top border-l-4 border-l-amber-500'
                          : 'hover:bg-teal-50/20 even:bg-slate-50/40 transition-colors align-top'
                      }
                    >
                      <td className="py-1.5 px-3 whitespace-nowrap text-slate-900 font-bold border-r border-slate-200">
                        {formatShortDate(row.date)}
                      </td>
                      <td className="py-1.5 px-3 border-r border-slate-200">
                        <div className={`font-bold ${row.rowType === 'withdrawn_request' ? 'text-amber-950 font-semibold' : 'text-slate-900'}`}>
                          {row.particularTitle}
                        </div>
                        {row.particularSubtitle && (
                          <div
                            className={`text-[11px] mt-0.5 leading-snug ${
                              row.rowType === 'withdrawn_request'
                                ? 'text-amber-900 font-medium bg-amber-100/70 p-1.5 rounded border border-amber-200'
                                : 'text-slate-500'
                            }`}
                          >
                            {row.particularSubtitle}
                          </div>
                        )}
                      </td>
                      <td className="py-1.5 px-3 border-r border-slate-200">
                        <div className="font-bold text-slate-900">{row.referenceTitle}</div>
                        {row.referenceSubtitle && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {row.referenceSubtitle}
                          </div>
                        )}
                      </td>
                      <td className="py-1.5 px-3 text-right whitespace-nowrap tabular-nums border-r border-slate-200">
                        {row.rowType === 'withdrawn_request' ? (
                          <div className="flex flex-col items-end">
                            <span className="line-through text-slate-400 font-normal">
                              {formatInrExact(row.dr)}
                            </span>
                            <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1 py-0.2 rounded border border-emerald-200 mt-0.5">
                              RESTORED
                            </span>
                          </div>
                        ) : row.dr && row.dr > 0 ? (
                          row.isLocked ? (
                            <span className="text-slate-900 font-semibold">
                              ({formatInrExact(row.dr)})
                            </span>
                          ) : (
                            <span className="text-rose-700 font-bold">
                              {formatInrExact(row.dr)}
                            </span>
                          )
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-1.5 px-3 text-right whitespace-nowrap tabular-nums border-r border-slate-200">
                        {row.cr && row.cr > 0 ? (
                          <span className="text-slate-900 font-bold">
                            {formatInrExact(row.cr)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-1.5 px-3 text-right whitespace-nowrap tabular-nums font-bold text-slate-900 border-r border-slate-200">
                        {formatInrExact(row.runningBalance)}
                      </td>
                      <td className="py-1.5 px-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold border ${getToneBadgeClasses(
                              row.statusTone
                            )}`}
                          >
                            {row.statusLabel}
                          </span>
                          {statusMeta && (
                            <span className="text-[10px] text-slate-500">{statusMeta}</span>
                          )}
                          {row.documents && row.documents.length > 0 && (
                            <button
                              type="button"
                              onClick={() => onViewDocument(row.documents[0])}
                              className="inline-flex items-center gap-1 text-[10px] font-medium text-teal-700 hover:text-teal-800 hover:underline mt-0.5"
                            >
                              <FileText className="w-3 h-3" />
                              <span>
                                {row.rowType === 'credit'
                                  ? 'View DM'
                                  : `View Proof (${row.documents.length})`}
                              </span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 text-xs font-semibold text-slate-900">
                  <td colSpan={3} className="py-2 px-3 border-r border-slate-300">
                    <div className="text-slate-900 font-bold">Available for new requests</div>
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums align-top border-r border-slate-300">
                    {summary.lockedInRequests > 0 ? (
                      <div>
                        <div className="text-slate-900 font-bold">{formatInrExact(summary.lockedInRequests)}</div>
                        <div className="text-[10px] font-normal text-slate-500">locked</div>
                      </div>
                    ) : null}
                    {summary.paidOut > 0 ? (
                      <div className={summary.lockedInRequests > 0 ? 'mt-1' : ''}>
                        <div className="text-rose-700 font-bold">{formatInrExact(summary.paidOut)}</div>
                        <div className="text-[10px] font-normal text-slate-500">paid</div>
                      </div>
                    ) : null}
                    {summary.lockedInRequests === 0 && summary.paidOut === 0 && (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums align-top font-bold text-slate-900 border-r border-slate-300">
                    {formatInrExact(summary.loanLimit ?? summary.creditsMapped)}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums align-top font-bold text-slate-900 border-r border-slate-300">
                    {formatInrExact(summary.availableForNewRequest)}
                  </td>
                  <td className="py-2 px-3" />
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Mobile Stacked Cards with Crisp Borders */}
          <div className="md:hidden space-y-2.5">
            {rows.map((row) => (
              <div
                key={row.id}
                className={`rounded-xl border p-3 bg-white space-y-2 text-xs shadow-2xs ${
                  row.rowType === 'withdrawn_request'
                    ? 'border-amber-300 bg-amber-50/20 border-l-4 border-l-amber-500'
                    : 'border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2">
                  <div>
                    <div className={`font-semibold ${row.rowType === 'withdrawn_request' ? 'text-amber-950 line-through' : 'text-slate-900'}`}>
                      {row.particularTitle}
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        row.rowType === 'withdrawn_request'
                          ? 'text-amber-900 font-medium bg-amber-100/70 p-1.5 rounded border border-amber-200'
                          : 'text-slate-500'
                      }`}
                    >
                      {row.particularSubtitle}
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getToneBadgeClasses(
                      row.statusTone
                    )}`}
                  >
                    {row.statusLabel}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1 text-[11px]">
                  <span className="text-slate-500">Date:</span>
                  <span className="text-right text-slate-900 font-medium">{formatShortDate(row.date)}</span>
                  <span className="text-slate-500">Reference:</span>
                  <span className="text-right text-slate-900 font-medium">{row.referenceTitle}</span>
                  {row.rowType === 'withdrawn_request' ? (
                    <>
                      <span className="text-slate-500">Debit (Dr):</span>
                      <div className="text-right">
                        <span className="line-through text-slate-400 font-normal mr-1">
                          {formatInrExact(row.dr)}
                        </span>
                        <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1 py-0.2 rounded border border-emerald-200">
                          RESTORED
                        </span>
                      </div>
                    </>
                  ) : row.dr && row.dr > 0 ? (
                    <>
                      <span className="text-slate-500">Debit (Dr):</span>
                      <span className="text-right font-bold text-rose-700">
                        {row.isLocked ? `(${formatInrExact(row.dr)})` : formatInrExact(row.dr)}
                      </span>
                    </>
                  ) : null}
                  {row.cr && row.cr > 0 ? (
                    <>
                      <span className="text-slate-500">Credit (Cr):</span>
                      <span className="text-right font-bold text-slate-900">{formatInrExact(row.cr)}</span>
                    </>
                  ) : null}
                  <span className="text-slate-500 font-semibold">Running Balance:</span>
                  <span className="text-right font-bold text-slate-900">
                    {formatInrExact(row.runningBalance)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
