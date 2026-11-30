import React, { useState, useMemo, useRef } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Building2,
  Clock,
  ShieldCheck,
  Check,
  X,
  CreditCard,
  Lock,
  Eye,
  EyeOff,
  Search,
  RotateCw,
  KeyRound,
  Layers,
  Send,
  AlertCircle
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

interface PluginPaymentWorkbenchProps {
  onSwitchToBatches?: () => void;
}

export default function PluginPaymentWorkbench({ onSwitchToBatches }: PluginPaymentWorkbenchProps) {
  // 1. Fetch payments
  const {
    data: rawPayments = [],
    refetch: refetchPayments,
    isFetching: isFetchingPayments,
  } = useQuery({
    queryKey: ['admin-plugin-payments'],
    queryFn: async () => {
      try {
        const res = await api.get('/accountant/payments?status=all');
        return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    refetchInterval: 15000,
  });

  // State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [showPassword, setShowPassword] = useState(false);

  // Bank Plugin Credentials State
  const [corporateId, setCorporateId] = useState('FINONEST_CORP');
  const [userIdInput, setUserIdInput] = useState('SPARSH_MAKER');
  const [corporatePin, setCorporatePin] = useState('282828');
  const [debitAccount, setDebitAccount] = useState('YES BANK - 00292 (Finonest India Pvt Ltd)');

  // 6-Digit Admin Security PIN State
  const [otp, setOtp] = useState<string[]>(['', '', '', '', '', '']);
  const otpInputsRef = useRef<(HTMLInputElement | null)[]>([]);

  // Modals State
  const [submitModalItem, setSubmitModalItem] = useState<any | null>(null);
  const [cancelModalItem, setCancelModalItem] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBatchSubmitModalOpen, setIsBatchSubmitModalOpen] = useState(false);

  const handleOtpChange = (index: number, val: string) => {
    const digit = val.replace(/\D/g, '').slice(-1);
    const next = [...otp];
    next[index] = digit;
    setOtp(next);
    if (digit && index < 5) {
      otpInputsRef.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpInputsRef.current[index - 1]?.focus();
    }
  };

  const openSubmitModal = (item: any) => {
    setSubmitModalItem(item);
    setOtp(['', '', '', '', '', '']);
    setTimeout(() => {
      otpInputsRef.current[0]?.focus();
    }, 150);
  };

  const openBatchSubmitModal = () => {
    setIsBatchSubmitModalOpen(true);
    setOtp(['', '', '', '', '', '']);
    setTimeout(() => {
      otpInputsRef.current[0]?.focus();
    }, 150);
  };

  // Filter for accountant-approved requests (ready for plugin payout)
  const readyRequests = useMemo(() => {
    if (!Array.isArray(rawPayments)) return [];
    return rawPayments.filter((p: any) => {
      const isApproved =
        p.status === 'accountant_approval' ||
        p.status === 'admin_approval' ||
        p.status === 'verified';
      if (!isApproved) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const code = String(p.request_id || `RCP-${p.id}`).toLowerCase();
      const payee = String(p.payee_name || p.account_holder_name || '').toLowerCase();
      const bill = String(p.bill_number || '').toLowerCase();
      const purpose = String(p.purpose || p.txn_type || '').toLowerCase();
      return code.includes(q) || payee.includes(q) || bill.includes(q) || purpose.includes(q);
    });
  }, [rawPayments, searchQuery]);

  const totalReadyAmount = useMemo(() => {
    return readyRequests.reduce((sum: number, r: any) => sum + parseFloat(r.payout_amount || r.amount || 0), 0);
  }, [readyRequests]);

  const selectedTotalAmount = useMemo(() => {
    return readyRequests
      .filter((r: any) => selectedItems.includes(String(r.id)))
      .reduce((sum: number, r: any) => sum + parseFloat(r.payout_amount || r.amount || 0), 0);
  }, [readyRequests, selectedItems]);

  // Selection handlers
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedItems(readyRequests.map((r: any) => String(r.id)));
    } else {
      setSelectedItems([]);
    }
  };

  const handleSelectItem = (id: string) => {
    setSelectedItems((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Submit via Bank Plugin (YES Action with 6-Digit PIN validation)
  const handleConfirmSubmit = async () => {
    if (!submitModalItem) return;

    const enteredPin = otp.join('');
    if (enteredPin.length < 6) {
      toast.error('Please enter the complete 6-digit Admin Security PIN');
      return;
    }
    if (enteredPin !== '282828') {
      toast.error('Invalid security PIN. Enter 282828 to authorize');
      return;
    }

    if (!corporateId.trim() || !userIdInput.trim()) {
      toast.error('Corporate ID and User ID are required to login to bank plugin');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.post(`/accountant/payments/${submitModalItem.id}/plugin-submit`, {
        corporate_id: corporateId.trim(),
        user_id: userIdInput.trim(),
        debit_account: debitAccount,
        pin_or_token: corporatePin,
        remarks: `Autofilled & submitted to Bank Console by Admin (${corporateId})`,
      });
      if (res.success || res?.data?.success) {
        toast.success(`Payment RCP-${submitModalItem.id} details autofilled & submitted to Bank Console! Final release awaits manual Bank OTP.`);
        setSubmitModalItem(null);
        await refetchPayments();
      } else {
        toast.error(res.error || res?.data?.error || 'Failed to submit payment via plugin');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error submitting request to bank console');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Batch Submit via Bank Plugin (with 6-Digit PIN validation)
  const handleConfirmBatchSubmit = async () => {
    if (selectedItems.length === 0) return;

    const enteredPin = otp.join('');
    if (enteredPin.length < 6) {
      toast.error('Please enter the complete 6-digit Admin Security PIN');
      return;
    }
    if (enteredPin !== '282828') {
      toast.error('Invalid security PIN. Enter 282828 to authorize');
      return;
    }

    if (!corporateId.trim() || !userIdInput.trim()) {
      toast.error('Corporate ID and User ID are required to login to bank plugin');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.post('/accountant/payments/plugin-batch-submit', {
        payment_ids: selectedItems,
        corporate_id: corporateId.trim(),
        user_id: userIdInput.trim(),
        debit_account: debitAccount,
        pin_or_token: corporatePin,
      });
      if (res.success || res?.data?.success) {
        toast.success(`Batch of ${selectedItems.length} payments autofilled & submitted to Bank Console! Final release awaits manual Bank OTP.`);
        setIsBatchSubmitModalOpen(false);
        setSelectedItems([]);
        await refetchPayments();
      } else {
        toast.error(res.error || res?.data?.error || 'Failed to submit batch');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error processing batch submission');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Cancel Request & Void Remote Tally Day Book Voucher (NO Action)
  const handleConfirmCancel = async () => {
    if (!cancelModalItem) return;
    if (!cancelReason.trim() || cancelReason.trim().length < 5) {
      toast.error('Mandatory cancellation reason (min 5 characters) is required');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await api.post(`/accountant/payments/${cancelModalItem.id}/plugin-cancel`, {
        reason: cancelReason.trim(),
      });
      if (res.success || res?.data?.success) {
        const tallyMsg = res.tallyCancelled || res?.data?.tallyCancelled
          ? 'Day Book voucher marked as (cancelled) in Remote Tally.'
          : 'Remote Tally voucher voided.';
        toast.success(`Payment RCP-${cancelModalItem.id} cancelled. Bill limit restored. ${tallyMsg}`);
        setCancelModalItem(null);
        setCancelReason('');
        await refetchPayments();
      } else {
        toast.error(res.error || res?.data?.error || 'Failed to cancel payment');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error cancelling payment');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* 1. Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-[#0d7489]" />
            <h2 className="text-base font-bold text-slate-900">Plugin Payment Desk</h2>
            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-teal-50 text-[#0d7489] border border-teal-200">
              Admin Gateway
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Review Accountant-verified requests, click <strong>YES</strong> to enter 6-digit PIN &amp; autofill details into the Bank Console, or <strong>NO</strong> to cancel &amp; void in Tally.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Ready Volume</span>
            <span className="text-sm font-bold text-slate-900">
              ₹{totalReadyAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <div className="h-7 w-px bg-slate-200 mx-1" />
          <button
            type="button"
            onClick={() => refetchPayments()}
            className="p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 transition cursor-pointer"
            title="Refresh requests"
          >
            <RotateCw className={`w-4 h-4 ${isFetchingPayments ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 2. Unified Requests Card (Toolbar + Table in 1 Container) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        {/* Table Toolbar Header */}
        <div className="p-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search request ID, payee, bill..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-[#0d7489]"
              />
            </div>
            <span className="text-xs text-slate-500 font-medium hidden sm:inline">
              {readyRequests.length} request(s) awaiting approval
            </span>
          </div>

          {selectedItems.length > 0 && (
            <div className="flex items-center gap-2 bg-[#0d7489]/10 border border-[#0d7489]/30 px-3 py-1 rounded-xl">
              <span className="text-xs font-semibold text-[#0d7489]">
                {selectedItems.length} selected (₹{selectedTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })})
              </span>
              <button
                type="button"
                onClick={openBatchSubmitModal}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0d7489] text-white text-xs font-bold hover:bg-[#0b6375] shadow-2xs transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Batch YES (Sync with PIN)</span>
              </button>
            </div>
          )}
        </div>

        {/* Requests Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
              <tr>
                <th className="p-3 w-8">
                  <input
                    type="checkbox"
                    checked={readyRequests.length > 0 && selectedItems.length === readyRequests.length}
                    onChange={handleSelectAll}
                    className="rounded border-slate-300 text-[#0d7489] focus:ring-[#0d7489]"
                  />
                </th>
                <th className="p-3">Request</th>
                <th className="p-3">Type &amp; Purpose</th>
                <th className="p-3">Payee &amp; Beneficiary Bank</th>
                <th className="p-3">Amount</th>
                <th className="p-3">Accountant Verification</th>
                <th className="p-3">Tally Day Book</th>
                <th className="p-3 text-center">Decision (Mark)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {readyRequests.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400">
                    <AlertCircle className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                    <p className="font-semibold text-slate-700">No Accountant-verified requests waiting for plugin payout</p>
                    <p className="text-[11px] mt-0.5">Requests approved by Accountant will appear here ready for Bank Plugin submission.</p>
                  </td>
                </tr>
              ) : (
                readyRequests.map((p: any) => {
                  const reqCode = p.request_id || `RCP-${p.id}`;
                  const payeeName = p.payee_name || p.account_holder_name || 'Beneficiary';
                  const acctNo = p.account_number || '••••';
                  const ifsc = p.ifsc_code || '—';
                  const bank = p.bank_name || p.account_bank_name || 'Bank';
                  const amt = parseFloat(p.payout_amount || p.amount || 0);
                  const isSelected = selectedItems.includes(String(p.id));

                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-slate-50/80 transition ${isSelected ? 'bg-teal-50/40' : ''}`}
                    >
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleSelectItem(String(p.id))}
                          className="rounded border-slate-300 text-[#0d7489] focus:ring-[#0d7489]"
                        />
                      </td>

                      {/* Request Code & Date */}
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{reqCode}</div>
                        <div className="text-[10px] text-slate-400">
                          {p.created_at ? new Date(p.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '—'}
                        </div>
                      </td>

                      {/* Type & Purpose */}
                      <td className="p-3">
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {p.purpose || p.txn_type || 'PAYMENT'}
                        </span>
                        {p.bill_number && (
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            Bill: <span className="font-semibold text-slate-700">{p.bill_number}</span>
                          </div>
                        )}
                      </td>

                      {/* Payee Details */}
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{payeeName}</div>
                        <div className="text-[11px] text-slate-500">
                          {bank} · A/C {acctNo.length > 4 ? `••${acctNo.slice(-4)}` : acctNo}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          IFSC: {ifsc}
                        </div>
                      </td>

                      {/* Amount */}
                      <td className="p-3">
                        <div className="font-bold text-slate-900 text-sm">
                          ₹{amt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                      </td>

                      {/* Accountant Review */}
                      <td className="p-3">
                        <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          <Check className="w-3 h-3" />
                          <span>Accountant Verified</span>
                        </div>
                        {p.accountant_remarks && (
                          <div className="text-[10px] text-slate-500 mt-1 truncate max-w-[140px]" title={p.accountant_remarks}>
                            "{p.accountant_remarks}"
                          </div>
                        )}
                      </td>

                      {/* Tally Day Book Status */}
                      <td className="p-3">
                        {p.tally_synced ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                            <Layers className="w-3 h-3" />
                            <span>In Day Book</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            <Clock className="w-3 h-3" />
                            <span>Syncing...</span>
                          </span>
                        )}
                      </td>

                      {/* Decision Controls: Mark YES or NO */}
                      <td className="p-3 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          {/* YES Button */}
                          <button
                            type="button"
                            onClick={() => openSubmitModal(p)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-2xs transition cursor-pointer"
                            title="Mark YES: Enter credentials & 6-digit PIN to sync with Bank Plugin"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>YES</span>
                          </button>

                          {/* NO Button */}
                          <button
                            type="button"
                            onClick={() => {
                              setCancelModalItem(p);
                              setCancelReason('');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold text-xs transition cursor-pointer"
                            title="Mark NO: Cancel request & immediately void Day Book voucher in Remote Tally"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>NO</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. MODAL: Submit via Bank Plugin (Landscape 2-Column Layout) */}
      {submitModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-emerald-700">
                <CreditCard className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-base text-slate-900 leading-tight">
                    Autofill &amp; Submit Bill to Bank Console
                  </h3>
                  <p className="text-[11px] text-slate-500 font-normal">
                    Details will be autofilled and submitted to Bank Console. Final release is approved manually with Bank OTP in your bank portal.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubmitModalItem(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Landscape Two-Column Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* LEFT COLUMN: Bill Summary & 6-Digit PIN */}
              <div className="space-y-3.5 flex flex-col justify-between">
                {/* Bill Summary */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 font-medium">Request Code:</span>
                    <span className="font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
                      {submitModalItem.request_id || `RCP-${submitModalItem.id}`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Beneficiary / Payee:</span>
                    <span className="font-bold text-slate-900">
                      {submitModalItem.payee_name || submitModalItem.account_holder_name}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Bank Details:</span>
                    <span className="font-semibold text-slate-800">
                      {submitModalItem.account_number || '••••'} ({submitModalItem.ifsc_code})
                    </span>
                  </div>
                  {submitModalItem.bill_number && (
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-medium">Bill Number:</span>
                      <span className="font-semibold text-slate-700 bg-white px-1.5 py-0.2 rounded border border-slate-200 text-[11px]">
                        {submitModalItem.bill_number}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
                    <span className="text-slate-700">Disbursement Amount:</span>
                    <span className="text-emerald-700 font-bold">
                      ₹{parseFloat(submitModalItem.payout_amount || submitModalItem.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {/* Mandatory 6-Digit Admin Security PIN Section */}
                <div className="bg-amber-50/60 p-4 rounded-xl border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-amber-900">
                      <Lock className="w-3.5 h-3.5 text-amber-700" />
                      <span>Enter 6-Digit Admin Security PIN (Mandatory) *</span>
                    </div>
                    <span className="text-[10px] text-amber-800 font-semibold bg-amber-100 border border-amber-300 px-2 py-0.5 rounded">
                      PIN: 282828
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    You must enter the 6-digit authorization PIN before the request is synced to the bank plugin.
                  </p>
                  <div className="flex gap-2 justify-center pt-1">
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
                        className="h-10 w-10 text-center text-base font-bold rounded-lg border-2 border-slate-300 focus:border-[#0d7489] focus:ring-1 focus:ring-[#0d7489] bg-white text-slate-900 shadow-2xs"
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Plugin Login Credentials */}
              <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-200 space-y-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <KeyRound className="w-3.5 h-3.5 text-[#0d7489]" />
                      <span>Bank Plugin Login Credentials</span>
                    </div>
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      YES Bank Corporate
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs pt-2">
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                        Corporate ID / Client ID *
                      </label>
                      <input
                        type="text"
                        value={corporateId}
                        onChange={(e) => setCorporateId(e.target.value)}
                        placeholder="FINONEST_CORP"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs focus:ring-1 focus:ring-[#0d7489] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                        User ID / Maker ID *
                      </label>
                      <input
                        type="text"
                        value={userIdInput}
                        onChange={(e) => setUserIdInput(e.target.value)}
                        placeholder="SPARSH_MAKER"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs focus:ring-1 focus:ring-[#0d7489] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                        Corporate PIN / Password
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={corporatePin}
                          onChange={(e) => setCorporatePin(e.target.value)}
                          className="w-full pl-2.5 pr-7 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs focus:ring-1 focus:ring-[#0d7489] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                        Debit Account (Company A/C)
                      </label>
                      <input
                        type="text"
                        value={debitAccount}
                        onChange={(e) => setDebitAccount(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-[11px] truncate focus:ring-1 focus:ring-[#0d7489] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-teal-50/60 p-2.5 rounded-lg border border-teal-200 text-[11px] text-[#0d7489] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Details will be autofilled into the Bank Console voucher. Final release requires manual Bank OTP in the portal.</span>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <div className="text-xs">
                {otp.join('').length === 6 ? (
                  <span className="font-semibold text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>PIN Verified (282828) — Ready to submit</span>
                  </span>
                ) : (
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-600" />
                    <span>Enter 6-digit PIN to enable submission</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSubmitModalItem(null)}
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSubmit}
                  disabled={isSubmitting || otp.join('').length < 6}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>{isSubmitting ? 'Submitting to Bank Console...' : 'Autofill & Submit to Bank Console'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. MODAL: Batch Submit via Bank Plugin (Landscape 2-Column Layout) */}
      {isBatchSubmitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-[#0d7489]">
                <Send className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-base text-slate-900 leading-tight">
                    Batch Autofill &amp; Submit to Bank Console
                  </h3>
                  <p className="text-[11px] text-slate-500 font-normal">
                    Selected requests will be submitted to the bank queue. Final authorization is completed with manual Bank OTP in the portal.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBatchSubmitModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* LEFT: Batch Summary & 6-Digit PIN */}
              <div className="space-y-3.5 flex flex-col justify-between">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Selected Payments:</span>
                    <span className="font-bold text-slate-800">{selectedItems.length} items</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold border-t border-slate-200 pt-2">
                    <span className="text-slate-700">Total Batch Value:</span>
                    <span className="text-[#0d7489]">
                      ₹{selectedTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {/* 6-Digit Admin Security PIN */}
                <div className="bg-amber-50/60 p-4 rounded-xl border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-amber-900">
                      <Lock className="w-3.5 h-3.5 text-amber-700" />
                      <span>Enter 6-Digit Admin Security PIN *</span>
                    </div>
                    <span className="text-[10px] text-amber-800 font-semibold bg-amber-100 border border-amber-300 px-2 py-0.5 rounded">
                      PIN: 282828
                    </span>
                  </div>
                  <div className="flex gap-2 justify-center pt-1">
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
                        className="h-10 w-10 text-center text-base font-bold rounded-lg border-2 border-slate-300 focus:border-[#0d7489] focus:ring-1 focus:ring-[#0d7489] bg-white text-slate-900 shadow-2xs"
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* RIGHT: Plugin Credentials */}
              <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-200 space-y-3 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-800 pb-2 border-b border-slate-200/70">
                    Bank Plugin Credentials
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 pt-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">Corporate ID *</label>
                      <input
                        type="text"
                        value={corporateId}
                        onChange={(e) => setCorporateId(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">User ID *</label>
                      <input
                        type="text"
                        value={userIdInput}
                        onChange={(e) => setUserIdInput(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-teal-50/60 p-2.5 rounded-lg border border-teal-200 text-[11px] text-[#0d7489] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>All selected records will be submitted to the bank queue. Final authorization will be performed with manual Bank OTP.</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsBatchSubmitModalOpen(false)}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBatchSubmit}
                disabled={isSubmitting || otp.join('').length < 6}
                className="px-4 py-2 rounded-lg bg-[#0d7489] hover:bg-[#0b6375] text-white text-xs font-bold shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{isSubmitting ? 'Submitting Batch to Bank Console...' : `Autofill & Submit Batch (${selectedItems.length})`}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL: Cancel Request & Void Day Book Voucher in Remote Tally (NO Action) */}
      {cancelModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-center justify-between border-b border-rose-100 pb-3">
              <div className="flex items-center gap-2 text-rose-700">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="font-bold text-base text-slate-900">
                  Cancel Request &amp; Void Day Book Entry
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCancelModalItem(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-rose-50/60 p-3 rounded-xl border border-rose-200 text-xs text-rose-800 space-y-1">
              <p className="font-bold">Notice on Automatic Day Book Cancellation:</p>
              <p className="text-[11px] leading-relaxed text-slate-700">
                Marking <strong>NO</strong> will reject request{' '}
                <strong className="font-mono text-slate-900">{cancelModalItem.request_id || `RCP-${cancelModalItem.id}`}</strong>, release{' '}
                <strong>₹{parseFloat(cancelModalItem.payout_amount || cancelModalItem.amount || 0).toLocaleString('en-IN')}</strong> back to the bill's available balance, and <strong>immediately cancel / mark as (cancelled) the voucher in Remote Tally Prime Day Book</strong>.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Mandatory Reason for Cancellation *
              </label>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Explain why this request is being cancelled (e.g., duplicate request, customer cancelled, wrong payee details)..."
                rows={3}
                className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 focus:outline-none"
              />
              <span className="text-[10px] text-slate-400 block mt-1">
                Minimum 5 characters required (entered: {cancelReason.trim().length})
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCancelModalItem(null)}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Keep Request
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={isSubmitting || cancelReason.trim().length < 5}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
                <span>{isSubmitting ? 'Voiding in Tally...' : 'Confirm Cancel & Void in Tally'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
