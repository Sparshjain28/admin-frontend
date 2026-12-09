import React, { useState, useRef } from 'react';
import { X, Loader2, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import type { PaymentsHubItem } from './paymentsHubTypes';

interface WalletPayoutReviewModalProps {
  item: PaymentsHubItem | null;
  onClose: () => void;
  onApprove: (item: PaymentsHubItem, remark: string, otp: string) => Promise<void>;
  onReject: (item: PaymentsHubItem, remark: string) => Promise<void>;
  onSendBack: (item: PaymentsHubItem, remark: string) => Promise<void>;
}

export default function WalletPayoutReviewModal({
  item,
  onClose,
  onApprove,
  onReject,
  onSendBack,
}: WalletPayoutReviewModalProps) {
  if (!item) return null;

  const w = item.walletDetails || {
    earningRef: item.sourceTitle || 'Commission Payout',
    grossEarning: Number(item.amount) || 0,
    tdsRate: 0,
    tdsAmount: 0,
    tdsJv: '—',
    netCredited: Number(item.amount) || 0,
    netCreditedDate: item.requestDate ? `${item.requestDate} ${item.requestTime || ''}`.trim() : 'Recent',
    verifiedBy: item.sourceSubtitle || 'Verified by SM',
    availableBefore: Number(item.amount) || 0,
    lockedAmount: Number(item.amount) || 0,
    availableAfter: 0,
    pan: 'On file',
    panStatus: 'verified',
    gst: 'On file',
    tallyPartyLedger: `${item.beneficiaryName || 'Beneficiary'} (DSA)`,
    voucherAccount: item.bankName ? `${item.bankName} **${item.accountMask}` : 'Company Disbursement Account',
  };

  const [checklist, setChecklist] = useState<Record<string, boolean>>({
    sm_verified: false,
    ledger_reconciles: false,
    beneficiary_verified: false,
    tds_posted: false,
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
            {item.beneficiaryName} · {item.dsaCode || 'DSA-JPR-0412'} · requested {item.requestDate} {item.requestTime}
          </p>

          <div className="flex items-center gap-2 mt-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
              WALLET PAYOUT
            </span>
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

        {/* Scrollable Body with Responsive Landscape 2-Column Grid */}
        <div className="p-3.5 sm:p-4 max-h-[75vh] overflow-y-auto text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
            {/* Left Column: Earnings & Wallet Ledger Check */}
            <div className="space-y-2.5">
              {/* 1. Earnings in this withdrawal */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
                <div className="font-bold text-slate-900 text-xs">Earnings in this withdrawal</div>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between items-center text-slate-700">
                    <span className="truncate max-w-[160px]">{w.earningRef}</span>
                    <span className="font-mono font-semibold">₹{w.grossEarning.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between items-center text-rose-600">
                    <span>TDS {w.tdsRate}% at credit - {w.tdsJv}</span>
                    <span className="font-mono font-semibold">- ₹{w.tdsAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-900 pt-1.5 border-t border-slate-200 font-bold">
                    <span>Net credited {w.netCreditedDate}</span>
                    <span className="font-mono">₹{w.netCredited.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between items-center text-[10.5px] text-slate-500 pt-0.5">
                    <span>Verified by</span>
                    <span className="font-medium text-slate-700 truncate max-w-[150px]">{w.verifiedBy}</span>
                  </div>
                </div>
              </div>

              {/* 2. Wallet ledger check */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
                <div className="font-bold text-slate-900 text-xs">Wallet ledger check</div>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between items-center text-slate-600">
                    <span>Available before</span>
                    <span className="font-mono font-semibold text-slate-900">₹{w.availableBefore.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-600">
                    <span>Locked for {item.requestCode}</span>
                    <span className="font-mono font-semibold text-slate-900">₹{w.lockedAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-900 pt-1.5 border-t border-slate-200 font-bold">
                    <span>Available after</span>
                    <span className="font-mono text-emerald-700 font-bold">₹{w.availableAfter.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between items-center text-[10.5px] pt-0.5">
                    <span className="text-slate-500">Ledger vs request</span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Reconciles
                    </span>
                  </div>
                </div>
              </div>

              {/* 3. Beneficiary */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1 text-xs">
                <div className="font-bold text-slate-900 text-xs mb-1">Beneficiary</div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-slate-500">Bank</span>
                  <span className="font-mono text-slate-900 font-semibold">{item.bankName} **{item.accountMask}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-slate-500">Name at bank</span>
                  <span className="text-slate-900 font-bold truncate max-w-[160px]">{item.beneficiaryName} · 100%</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-slate-500">Penny-drop</span>
                  <span className="text-slate-800">{item.pennyDropDate || '05 Oct 2026'}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-slate-500">Details changed</span>
                  <span className="text-slate-800">No (33d ago)</span>
                </div>
              </div>
            </div>

            {/* Right Column: Tax & Tally, L2 Checklist, Remark & PIN */}
            <div className="space-y-2.5">
              {/* 4. Tax & Tally */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1 text-xs">
                <div className="font-bold text-slate-900 text-xs mb-1">Tax &amp; Tally</div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-slate-500">PAN</span>
                  <span className="font-mono text-slate-900 font-semibold">{w.pan}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-slate-500">GST</span>
                  <span className="text-slate-800">Not registered</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-slate-500">Tally ledger</span>
                  <span className="text-slate-800 font-medium truncate max-w-[160px]">{w.tallyPartyLedger}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="text-slate-500">Voucher</span>
                  <span className="text-slate-900 font-semibold truncate max-w-[160px]">{w.voucherAccount}</span>
                </div>
              </div>

              {/* 5. L2 checklist */}
              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 space-y-1.5">
                <div className="font-bold text-teal-950 text-xs">L2 checklist</div>
                <div className="space-y-1.5 text-[11px]">
                  <label className="flex items-start gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={checklist.sm_verified}
                      onChange={(e) => setChecklist({ ...checklist, sm_verified: e.target.checked })}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 mt-0.5 h-3.5 w-3.5 shrink-0"
                    />
                    <span className="text-slate-700 font-medium">Earning linked and verified by SM</span>
                  </label>

                  <label className="flex items-start gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={checklist.ledger_reconciles}
                      onChange={(e) => setChecklist({ ...checklist, ledger_reconciles: e.target.checked })}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 mt-0.5 h-3.5 w-3.5 shrink-0"
                    />
                    <span className="text-slate-700 font-medium">Wallet ledger reconciles to request</span>
                  </label>

                  <label className="flex items-start gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={checklist.beneficiary_verified}
                      onChange={(e) => setChecklist({ ...checklist, beneficiary_verified: e.target.checked })}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 mt-0.5 h-3.5 w-3.5 shrink-0"
                    />
                    <span className="text-slate-700 font-medium">Beneficiary verified, no bank change</span>
                  </label>

                  <label className="flex items-start gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={checklist.tds_posted}
                      onChange={(e) => setChecklist({ ...checklist, tds_posted: e.target.checked })}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 mt-0.5 h-3.5 w-3.5 shrink-0"
                    />
                    <span className="text-slate-700 font-medium">TDS posted · GST not applicable</span>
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

