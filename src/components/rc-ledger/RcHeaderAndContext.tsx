import { Eye, EyeOff, Lock, Plus, RotateCcw, Upload } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import type { RcContextCards, RcLoanHeader } from '../../types/rcLedger';
import { formatInrExact, formatShortDate } from './rcLedgerFormatters';

interface RcHeaderAndContextProps {
  loanHeader: RcLoanHeader;
  contextCards: RcContextCards;
  onOpenMappingModal: () => void;
  onOpenPaymentModal: () => void;
  /** Code of a bill mapping request that is still waiting for the Accountant (e.g. MAP-1000099). */
  pendingMappingCode?: string | null;
  /** Bill number on that pending request, if one is already known (e.g. YB-123). */
  pendingMappingBill?: string | null;
}

/** Renders the Image-1 style Customer · Loan header bar, DM/Payment action buttons, and 3 context cards. */
export default function RcHeaderAndContext({
  loanHeader,
  contextCards,
  onOpenMappingModal,
  onOpenPaymentModal,
  pendingMappingCode = null,
  pendingMappingBill = null,
}: RcHeaderAndContextProps) {
  const [revealMobile, setRevealMobile] = useState(false);

  const { user } = useAuth();
  const role = (user?.role || '').toLowerCase();
  const isAccountantRole =
    ['accountant', 'accountant_head', 'account_head'].includes(role) ||
    role.includes('account');
  const isAdminRole =
    ['admin', 'super_admin', 'l1_admin', 'admin_head'].includes(role) ||
    role.includes('admin');
  const isFinanceStaff = isAccountantRole || isAdminRole;

  const { customer, vehicleAndLoan, team } = contextCards;
  const hasMappedBill = Boolean(loanHeader.billNumber);

  const parsedRoi =
    vehicleAndLoan.roi !== null && vehicleAndLoan.roi !== undefined && String(vehicleAndLoan.roi) !== ''
      ? parseFloat(String(vehicleAndLoan.roi))
      : NaN;
  const roiLabel = Number.isFinite(parsedRoi) ? `${parsedRoi.toFixed(2)}%` : '-';
  const tenureLabel = vehicleAndLoan.tenure ? `${vehicleAndLoan.tenure} m` : '-';
  const vehicleTitle = [vehicleAndLoan.vehicleNumber, vehicleAndLoan.makerModel]
    .filter((v) => v && v !== '-')
    .join(' · ') || '-';

  return (
    <div className="space-y-2">
      {/* Page Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 sm:px-4 sm:py-2.5 shadow-2xs">
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
            {loanHeader.customerName} <span className="text-slate-400 font-normal">·</span> Loan #{loanHeader.loanId}
          </h1>
          <p className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5">
            <span className="font-semibold text-slate-700">{loanHeader.billNumber ? `Bill ${loanHeader.billNumber}` : 'Bill Pending Mapping'}</span>
            <span>·</span>
            <span>{loanHeader.lenderName}</span>
            <span>·</span>
            <span>{loanHeader.caseType || 'Used car loan'}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!hasMappedBill && pendingMappingCode ? (
            <div
              title={`A bill mapping request${pendingMappingBill ? ` for Bill ${String(pendingMappingBill).toUpperCase()}` : ''} is waiting for the Accountant. A new one can be raised only if it is sent back or withdrawn.`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-medium cursor-not-allowed select-none"
            >
              <Lock className="w-3.5 h-3.5 text-amber-600" />
              <span>
                {pendingMappingBill
                  ? `Mapping requested (Bill ${String(pendingMappingBill).toUpperCase()})`
                  : 'Mapping requested'}
              </span>
            </div>
          ) : !hasMappedBill || loanHeader.billMappingUnlocked ? (
            <button
              type="button"
              onClick={onOpenMappingModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition"
            >
              <Upload className="w-3.5 h-3.5 text-slate-500" />
              <span>{hasMappedBill ? 'Upload Revised DM' : 'Upload DM / mapping request'}</span>
            </button>
          ) : isFinanceStaff ? (
            <button
              type="button"
              onClick={onOpenMappingModal}
              title={`Bill is already mapped (${loanHeader.billNumber}). Click to re-map or update bill mapping details.`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#0d7489]/40 bg-[#0d7489]/5 hover:bg-[#0d7489]/10 text-[#0d7489] text-xs font-semibold shadow-2xs transition"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#0d7489]" />
              <span>Again Map</span>
            </button>
          ) : (
            <div
              title={`Bill is already mapped (${loanHeader.billNumber}). DSA and Sales Manager cannot re-raise bill mapping.`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-500 text-xs font-medium cursor-not-allowed select-none"
            >
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              <span>Bill Mapped ({loanHeader.billNumber})</span>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenPaymentModal}
            disabled={!hasMappedBill}
            title={
              hasMappedBill
                ? 'Raise a new payment request on this bill'
                : 'Bill mapping must be completed before raising payment requests'
            }
            className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[#0d7489] hover:bg-[#0b6173] text-white text-xs font-semibold shadow-2xs transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Raise payment request
          </button>
        </div>
      </div>

      {/* 3 Entity Context Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
        {/* Card 1: Customer */}
        <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 sm:px-3.5 sm:py-2 shadow-2xs">
          <div className="flex items-center justify-between pb-1 mb-1 border-b border-slate-100">
            <h2 className="text-[10px] font-bold text-slate-700 uppercase tracking-wider">Customer</h2>
          </div>
          <dl className="divide-y divide-slate-100 text-[11px]">
            <div className="flex items-center justify-between gap-2 py-0.5 first:pt-0 last:pb-0">
              <dt className="text-slate-500 shrink-0 font-medium">Name</dt>
              <dd className="font-bold text-slate-900 text-right truncate">{customer.name}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-0.5 first:pt-0 last:pb-0">
              <dt className="text-slate-500 shrink-0 font-medium">Mobile</dt>
              <dd className="font-bold text-slate-900 text-right inline-flex items-center gap-1.5 tabular-nums">
                <span>{revealMobile && customer.mobileRaw ? customer.mobileRaw : customer.maskedMobile}</span>
                {customer.mobileRaw && customer.maskedMobile !== customer.mobileRaw && (
                  <button
                    type="button"
                    onClick={() => setRevealMobile((prev) => !prev)}
                    className="text-slate-400 hover:text-slate-600 transition-colors"
                    title={revealMobile ? 'Mask mobile number' : 'Show full mobile number'}
                  >
                    {revealMobile ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  </button>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-0.5 first:pt-0 last:pb-0">
              <dt className="text-slate-500 shrink-0 font-medium">PDD</dt>
              <dd>
                <span
                  className={`inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                    customer.pddCompleted
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {customer.pddStatus}
                </span>
              </dd>
            </div>
          </dl>
        </div>

        {/* Card 2: Vehicle & loan */}
        <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 sm:px-3.5 sm:py-2 shadow-2xs">
          <div className="flex items-center justify-between pb-1 mb-1 border-b border-slate-100">
            <h2 className="text-[10px] font-bold text-slate-700 uppercase tracking-wider">Vehicle &amp; loan</h2>
          </div>
          <dl className="divide-y divide-slate-100 text-[11px]">
            <div className="flex items-center justify-between gap-2 py-0.5 first:pt-0 last:pb-0">
              <dt className="text-slate-500 shrink-0 font-medium">Vehicle</dt>
              <dd className="font-bold text-slate-900 text-right truncate" title={vehicleTitle}>
                {vehicleTitle}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-0.5 first:pt-0 last:pb-0">
              <dt className="text-slate-500 shrink-0 font-medium">Lender</dt>
              <dd className="font-bold text-slate-900 text-right truncate">
                {vehicleAndLoan.lenderName} ·{' '}
                <span className="tabular-nums">{formatInrExact(vehicleAndLoan.loanAmount)}</span>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-0.5 first:pt-0 last:pb-0">
              <dt className="text-slate-500 shrink-0 font-medium">ROI / tenure</dt>
              <dd className="font-bold text-slate-900 text-right tabular-nums">
                {roiLabel} · {tenureLabel}
              </dd>
            </div>
          </dl>
        </div>

        {/* Card 3: Team */}
        <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 sm:px-3.5 sm:py-2 shadow-2xs">
          <div className="flex items-center justify-between pb-1 mb-1 border-b border-slate-100">
            <h2 className="text-[10px] font-bold text-slate-700 uppercase tracking-wider">Team</h2>
          </div>
          <dl className="divide-y divide-slate-100 text-[11px]">
            <div className="flex items-center justify-between gap-2 py-0.5 first:pt-0 last:pb-0">
              <dt className="text-slate-500 shrink-0 font-medium">DSA</dt>
              <dd className="font-bold text-slate-900 text-right truncate">{team.dsaName}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-0.5 first:pt-0 last:pb-0">
              <dt className="text-slate-500 shrink-0 font-medium">Sales Manager</dt>
              <dd className="font-bold text-slate-900 text-right truncate">{team.salesManagerName}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 py-0.5 first:pt-0 last:pb-0">
              <dt className="text-slate-500 shrink-0 font-medium">Disbursed</dt>
              <dd className="font-bold text-slate-900 text-right">{formatShortDate(team.disbursedDate)}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}

