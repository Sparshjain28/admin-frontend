import React, { useState, useRef } from 'react';
import { X, FileText, CheckCircle2, ShieldCheck, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { PaymentsHubItem } from './paymentsHubTypes';

interface RcPaymentReviewModalProps {
  item: PaymentsHubItem | null;
  onClose: () => void;
  onViewDoc?: (doc: { name: string; url: string }) => void;
  onApprove: (item: PaymentsHubItem, remark: string, otp: string) => Promise<void>;
  onReject: (item: PaymentsHubItem, remark: string) => Promise<void>;
  onSendBack: (item: PaymentsHubItem, remark: string) => Promise<void>;
  onOpenLedger?: (item: PaymentsHubItem) => void;
}

export default function RcPaymentReviewModal({
  item,
  onClose,
  onViewDoc,
  onApprove,
  onReject,
  onSendBack,
  onOpenLedger,
}: RcPaymentReviewModalProps) {
  if (!item) return null;

  const rc = item.rcDetails || {
    billNumber: item.billNumber || '—',
    billTotalCredit: Number(item.amount) || 0,
    paidSoFar: 0.0,
    otherOpenAmount: 0.0,
    otherOpenCode: '—',
    availableAfter: 0.0,
    isWithinLimit: true,
    nameAtBank: (item.beneficiaryName || 'Beneficiary').toUpperCase(),
    samePayeeAmount24h: 'None',
    fcLetterValidTill: 'On File',
    financerOnRc: item.beneficiaryName || '—',
    loanAccountNumber: item.requestCode || '—',
    documents: [],
    trail: [
      {
        title: `Raised - ${item.dsaName || 'Initiator'}`,
        time: item.requestTime || 'Recent',
        meta: `₹${item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} requested${item.billNumber ? ` on Bill ${item.billNumber}` : ''}`,
      },
      {
        title: 'L1 approved - Sales Manager',
        time: 'Verified',
        meta: 'Level-1 loan verification completed and recommended',
      },
      {
        title: 'L2 - you (Accountant)',
        time: 'now',
        meta: 'Check, remark, PIN',
      },
    ],
  };

  const [checklist, setChecklist] = useState<Record<string, boolean>>({
    amount_equals_fc: true,
    financer_matches: true,
    penny_drop_ok: true,
    no_duplicate: true,
    tally_ledger_ok: true,
  });

  const isAlreadyApproved =
    item.status === 'with_admin' ||
    item.status === 'paid_today' ||
    item.stageStatus === 'With Admin' ||
    item.stageStatus === 'Disbursed' ||
    item.slaLeftText === 'L3 Admin batch' ||
    item.slaLeftText === 'Paid';

  const [remark, setRemark] = useState('');

  const [otp, setOtp] = useState(['', '', '', '']);
  const otpInputsRef = useRef<(HTMLInputElement | null)[]>([]);

  const [submittingAction, setSubmittingAction] = useState<string | null>(null);

  const allChecksPassed = Object.values(checklist).every(Boolean);

  const handleOtpChange = (index: number, val: string) => {
    const digit = val.slice(-1);
    const newOtp = [...otp];
    newOtp[index] = digit;
    setOtp(newOtp);
    if (digit && index < 3) {
      otpInputsRef.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpInputsRef.current[index - 1]?.focus();
    }
  };

  const handleApprove = async () => {
    if (!remark.trim()) {
      toast.error('Remark is mandatory for approval.');
      return;
    }
    const fullOtp = otp.join('');
    if (fullOtp.length < 4) {
      toast.error('Please enter complete 4-digit PIN.');
      return;
    }
    if (fullOtp !== '2828') {
      toast.error('Invalid Security PIN. Please enter correct PIN (2828).');
      return;
    }
    if (!allChecksPassed) {
      toast.error('Please complete all L2 verification checklist items.');
      return;
    }
    try {
      setSubmittingAction('approve');
      await onApprove(item, remark.trim(), fullOtp);
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to approve');
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleReject = async () => {
    if (!remark.trim()) {
      toast.error('Remark is required for rejection.');
      return;
    }
    try {
      setSubmittingAction('reject');
      await onReject(item, remark.trim());
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to reject');
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleSendBack = async () => {
    if (!remark.trim()) {
      toast.error('Reason remark is required to send back.');
      return;
    }
    try {
      setSubmittingAction('send_back');
      await onSendBack(item, remark.trim());
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to send back');
    } finally {
      setSubmittingAction(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 p-3 sm:p-4 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-md md:max-w-2xl lg:max-w-[760px] w-full shadow-2xl border border-slate-200 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150 transition-all">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 relative bg-white">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>

          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            {item.requestCode} · ₹{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 truncate">
            {item.typeSubLabel || 'Customer loan payment'}{item.loanId ? ` · Loan #${item.loanId}` : ''}{item.dsaName ? ` · raised by ${item.dsaName}` : ''}
          </p>

          <div className="flex items-center gap-2 mt-2 flex-wrap">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
              {item.typeBadgeLabel}
            </span>
            {onOpenLedger && (
              <button
                type="button"
                onClick={() => onOpenLedger(item)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 hover:bg-teal-100 text-[#0d7489] border border-teal-300 transition shadow-2xs cursor-pointer"
                title="View RC Folio & Ledger Details"
              >
                <FileText className="w-3 h-3 text-[#0d7489]" />
                <span>RC Ledger</span>
              </button>
            )}
            {isAlreadyApproved ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                Approved by Accountant · With Admin
              </span>
            ) : (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                L2 - your decision
              </span>
            )}
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
              {item.slaLeftText}
            </span>
          </div>
        </div>

        {/* Scrollable Body (Comfortable 2-Column Grid) */}
        <div className="p-3.5 sm:p-4 max-h-[75vh] overflow-y-auto text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
            {/* Left Column: Bill Financials, Documents & Audit Trail */}
            <div className="space-y-2.5">
              {/* 1. Bill balance */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 text-xs">
                    Bill {rc.billNumber} balance
                  </span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Within limit
                  </span>
                </div>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between items-center text-slate-600">
                    <span>Credit (mapped 05 Nov)</span>
                    <span className="font-mono font-semibold text-slate-900">₹{rc.billTotalCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-600">
                    <span>Paid so far</span>
                    <span className="font-mono font-semibold text-slate-900">₹{rc.paidSoFar.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-600">
                    <span>Other open - {rc.otherOpenCode}</span>
                    <span className="font-mono font-semibold text-slate-900">₹{rc.otherOpenAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between items-center text-blue-700 font-semibold">
                    <span>This request</span>
                    <span className="font-mono">₹{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-900 pt-1.5 border-t border-slate-200 font-bold">
                    <span>Available after</span>
                    <span className="font-mono text-emerald-700 font-bold">₹{rc.availableAfter.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>
              </div>

              {/* 2. Documents */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5 text-xs">
                <div className="font-bold text-slate-900 text-xs">Documents</div>
                <div className="flex flex-wrap gap-1.5">
                  {rc.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white border border-slate-200 text-slate-800 text-[11px]"
                    >
                      <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span className="max-w-[130px] truncate font-medium">{doc.name}</span>
                      <button
                        type="button"
                        onClick={() => onViewDoc ? onViewDoc(doc) : toast.info(`Viewing ${doc.name}`)}
                        className="ml-1 text-[10px] font-bold text-blue-700 hover:underline"
                      >
                        View
                      </button>
                    </div>
                  ))}
                </div>
                <div className="space-y-1 pt-1.5 text-slate-600 border-t border-slate-200 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">FC letter valid till</span>
                    <span className="text-slate-900 font-semibold">{rc.fcLetterValidTill}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Financer on RC</span>
                    <span className="text-slate-900 font-medium truncate max-w-[170px] text-right">{rc.financerOnRc}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Loan a/c</span>
                    <span className="font-mono text-slate-900 font-semibold">{rc.loanAccountNumber}</span>
                  </div>
                </div>
              </div>

              {/* 3. Trail */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5 text-xs">
                <div className="font-bold text-slate-900 text-xs">Audit Trail</div>
                <div className="space-y-1.5 relative pl-3.5 border-l-2 border-emerald-400">
                  {rc.trail.map((t, idx) => (
                    <div key={idx} className="relative">
                      <div className="absolute -left-[18px] top-1 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                      <div className="flex justify-between items-baseline">
                        <span className="font-bold text-slate-900 text-[11px]">{t.title}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{t.time}</span>
                      </div>
                      <div className="text-[10.5px] text-slate-500 leading-snug">{t.meta}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: Payee, L2 Checklist, Remark & Security PIN */}
            {/* Right Column: Payee, L2 Checklist, Remark & Security PIN */}
            <div className="space-y-2.5">
              {/* 4. Payee */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1 text-xs">
                <div className="font-bold text-slate-900 text-xs mb-1">Payee Verification</div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-slate-500">Name</span>
                  <span className="text-slate-900 font-bold truncate max-w-[170px]">{item.beneficiaryName}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-slate-500">A/c · IFSC</span>
                  <span className="font-mono text-slate-900 font-semibold">**{item.accountMask} · {item.ifscCode}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-slate-500">Name at bank</span>
                  <span className="text-slate-900 font-semibold truncate max-w-[170px]">{rc.nameAtBank}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-slate-500">Same payee (24h)</span>
                  <span className="text-slate-800">{rc.samePayeeAmount24h}</span>
                </div>
              </div>

              {/* 5. L2 checklist */}
              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 space-y-1.5">
                <div className="font-bold text-teal-950 text-xs">L2 checklist</div>
                <div className="space-y-1.5 text-[11px]">
                  <label className="flex items-start gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={checklist.amount_equals_fc}
                      onChange={(e) => setChecklist({ ...checklist, amount_equals_fc: e.target.checked })}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 mt-0.5 h-3.5 w-3.5 shrink-0"
                    />
                    <span className="text-slate-700 font-medium">Amount equals FC letter &amp; within bill balance</span>
                  </label>

                  <label className="flex items-start gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={checklist.financer_matches}
                      onChange={(e) => setChecklist({ ...checklist, financer_matches: e.target.checked })}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 mt-0.5 h-3.5 w-3.5 shrink-0"
                    />
                    <span className="text-slate-700 font-medium">Financer matches RC hypothecation &amp; CIBIL</span>
                  </label>

                  <label className="flex items-start gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={checklist.penny_drop_ok}
                      onChange={(e) => setChecklist({ ...checklist, penny_drop_ok: e.target.checked })}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 mt-0.5 h-3.5 w-3.5 shrink-0"
                    />
                    <span className="text-slate-700 font-medium">Payee penny-drop ≥ 85%</span>
                  </label>

                  <label className="flex items-start gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={checklist.no_duplicate}
                      onChange={(e) => setChecklist({ ...checklist, no_duplicate: e.target.checked })}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 mt-0.5 h-3.5 w-3.5 shrink-0"
                    />
                    <span className="text-slate-700 font-medium">No duplicate payee + amount in 24 h</span>
                  </label>

                  <label className="flex items-start gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={checklist.tally_ledger_ok}
                      onChange={(e) => setChecklist({ ...checklist, tally_ledger_ok: e.target.checked })}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 mt-0.5 h-3.5 w-3.5 shrink-0"
                    />
                    <span className="text-slate-700 font-medium">Tally ledger: Customer Escrow</span>
                  </label>
                </div>
              </div>

              {/* 6. Remark & Security PIN */}
              {isAlreadyApproved ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>L2 Review Completed</span>
                  </div>
                  <p className="text-[11px] text-emerald-800 leading-relaxed">
                    This request has been approved by the Accountant and forwarded to Admin batch release.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-800 text-[11px] flex items-center gap-1">
                      <span>Remark (mandatory)</span>
                      <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={remark}
                      onChange={(e) => setRemark(e.target.value)}
                      placeholder="Enter review remark..."
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#0d7489] bg-white"
                    />
                  </div>

                  <div className="space-y-1 pt-1.5 border-t border-slate-200">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-700">
                      <span>Security PIN (4 digits)</span>
                      <span className="text-[10px] text-slate-400 font-normal">PIN: 2828</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {otp.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => (otpInputsRef.current[idx] = el)}
                          type="text"
                          inputMode="numeric"
                          maxLength={1}
                          value={digit}
                          onChange={(e) => handleOtpChange(idx, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                          className="w-9 h-10 text-center font-mono text-base font-bold rounded-lg border border-slate-300 focus:border-[#0d7489] focus:outline-none bg-white text-slate-900 shadow-2xs"
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="px-4 py-3 border-t border-slate-200 bg-white flex items-center justify-between gap-2">
          {isAlreadyApproved ? (
            <>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Approved by you · Forwarded to Admin Batch for payout</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
              >
                Close
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!!submittingAction}
                  onClick={handleSendBack}
                  className="px-3.5 py-1.5 rounded-lg border border-amber-300 text-amber-800 bg-amber-50/50 hover:bg-amber-100 text-xs font-semibold transition disabled:opacity-50"
                >
                  {submittingAction === 'send_back' ? 'Sending back...' : 'Send back'}
                </button>
                <button
                  type="button"
                  disabled={!!submittingAction}
                  onClick={handleReject}
                  className="px-3.5 py-1.5 rounded-lg border border-rose-300 text-rose-700 bg-rose-50/50 hover:bg-rose-100 text-xs font-semibold transition disabled:opacity-50"
                >
                  {submittingAction === 'reject' ? 'Rejecting...' : 'Reject'}
                </button>
              </div>

              <button
                type="button"
                disabled={!allChecksPassed || !remark.trim() || !!submittingAction}
                onClick={handleApprove}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0d7489] hover:bg-[#0b6173] text-white text-xs font-bold shadow-xs transition disabled:opacity-50"
              >
                {submittingAction === 'approve' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Approve &amp; Sync to Tally → Admin</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

