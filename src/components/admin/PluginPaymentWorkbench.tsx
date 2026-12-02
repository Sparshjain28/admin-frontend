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
  Search,
  RotateCw,
  KeyRound,
  Layers,
  Send,
  AlertCircle,
  Power
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { toggleTallyConnection } from '@/components/rc-bills/api';

interface PluginPaymentWorkbenchProps {
  onSwitchToBatches?: () => void;
}

export default function PluginPaymentWorkbench({ onSwitchToBatches }: PluginPaymentWorkbenchProps) {
  const queryClient = useQueryClient();
  const [isTogglingAgent, setIsTogglingAgent] = useState(false);

  const { data: tallyStatus } = useQuery({
    queryKey: ['accountant-tally-status'],
    queryFn: async () => {
      try {
        const res = await api.get('/accountant/tally/config');
        return res?.data || res || { connected: false };
      } catch {
        return { connected: false };
      }
    },
    refetchInterval: 15000,
  });

  const isAgentStopped = Boolean(tallyStatus?.isStopped);

  const handleToggleAgentWorkflow = async () => {
    if (isTogglingAgent) return;
    setIsTogglingAgent(true);
    try {
      const res = await toggleTallyConnection(!isAgentStopped);
      if (res.success) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['accountant-tally-status'] }),
          queryClient.invalidateQueries({ queryKey: ['admin-plugin-payments'] }),
        ]);
        if (res.isStopped) {
          toast.warning('VM Agent workflow stopped by Admin');
        } else {
          toast.success('VM Agent workflow resumed');
        }
      } else {
        toast.error(res.message || 'Failed to update VM Agent state');
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to toggle VM Agent');
    } finally {
      setIsTogglingAgent(false);
    }
  };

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
    refetchInterval: 5000,
  });

  // State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [viewFilter, setViewFilter] = useState<'pending' | 'submitted'>('pending');

  // YES Tally Plugin Config State (Option A)
  const [transferMode, setTransferMode] = useState<'IMPS' | 'NEFT' | 'RTGS'>('IMPS');
  const [debitAccount, setDebitAccount] = useState('Yes Bank');
  const [debitAccountNo, setDebitAccountNo] = useState('048363700002651');
  const [approvalRemarks, setApprovalRemarks] = useState('');

  // 4-Digit YES Tally Plugin MPIN State (not hardcoded)
  const [otp, setOtp] = useState<string[]>(['', '', '', '']);
  const otpInputsRef = useRef<(HTMLInputElement | null)[]>([]);

  // 6-Digit Admin Security PIN State (282828)
  const [adminPin, setAdminPin] = useState<string[]>(['', '', '', '', '', '']);
  const adminPinInputsRef = useRef<(HTMLInputElement | null)[]>([]);

  // Modals State
  const [submitModalItem, setSubmitModalItem] = useState<any | null>(null);
  const [cancelModalItem, setCancelModalItem] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBatchSubmitModalOpen, setIsBatchSubmitModalOpen] = useState(false);

  const handleDigitInputChange = (
    values: string[],
    setValues: React.Dispatch<React.SetStateAction<string[]>>,
    refs: React.MutableRefObject<(HTMLInputElement | null)[]>,
    index: number,
    val: string
  ) => {
    const digit = val.replace(/\D/g, '').slice(-1);
    const next = [...values];
    next[index] = digit;
    setValues(next);
    if (digit && index < values.length - 1) {
      refs.current[index + 1]?.focus();
    }
  };

  const handleDigitInputKeyDown = (
    values: string[],
    refs: React.MutableRefObject<(HTMLInputElement | null)[]>,
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === 'Backspace' && !values[index] && index > 0) {
      refs.current[index - 1]?.focus();
    }
  };

  const resetModalInputs = () => {
    setOtp(['', '', '', '']);
    setAdminPin(['', '', '', '', '', '']);
    setTransferMode('IMPS');
    setApprovalRemarks('');
    setTimeout(() => {
      otpInputsRef.current[0]?.focus();
    }, 150);
  };

  const openSubmitModal = (item: any) => {
    setSubmitModalItem(item);
    resetModalInputs();
  };

  const openBatchSubmitModal = () => {
    setIsBatchSubmitModalOpen(true);
    resetModalInputs();
  };

  // Filter for accountant-approved requests (ready/queued/failed) or submitted items
  const readyRequests = useMemo(() => {
    if (!Array.isArray(rawPayments)) return [];
    return rawPayments.filter((p: any) => {
      const jobStatus = String(p.plugin_job_status || '').toUpperCase();
      if (viewFilter === 'submitted') {
        if (jobStatus !== 'SUBMITTED') return false;
      } else {
        const isApproved =
          p.status === 'accountant_approval' ||
          p.status === 'admin_approval' ||
          p.status === 'verified';
        if (!isApproved) return false;
        if (jobStatus === 'SUBMITTED') return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const code = String(p.request_id || `RCP-${p.id}`).toLowerCase();
      const payee = String(p.payee_name || p.account_holder_name || '').toLowerCase();
      const bill = String(p.bill_number || '').toLowerCase();
      const purpose = String(p.purpose || p.txn_type || '').toLowerCase();
      return code.includes(q) || payee.includes(q) || bill.includes(q) || purpose.includes(q);
    });
  }, [rawPayments, searchQuery, viewFilter]);

  const submittedCount = useMemo(() => {
    if (!Array.isArray(rawPayments)) return 0;
    return rawPayments.filter((p: any) => String(p.plugin_job_status || '').toUpperCase() === 'SUBMITTED').length;
  }, [rawPayments]);

  const totalReadyAmount = useMemo(() => {
    return readyRequests.reduce((sum: number, r: any) => sum + parseFloat(r.payout_amount || r.amount || 0), 0);
  }, [readyRequests]);

  const selectedTotalAmount = useMemo(() => {
    return readyRequests
      .filter((r: any) => selectedItems.includes(String(r.id)))
      .reduce((sum: number, r: any) => sum + parseFloat(r.payout_amount || r.amount || 0), 0);
  }, [readyRequests, selectedItems]);

  // Selection handlers
  const selectableRequests = useMemo(
    () =>
      readyRequests.filter((r: any) => {
        const st = String(r.plugin_job_status || '').toUpperCase();
        return st !== 'QUEUED' && st !== 'PROCESSING' && st !== 'SUBMITTED';
      }),
    [readyRequests]
  );

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedItems(selectableRequests.map((r: any) => String(r.id)));
    } else {
      setSelectedItems([]);
    }
  };

  const handleSelectItem = (id: string) => {
    setSelectedItems((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const validateApprovalPins = () => {
    const enteredMpin = otp.join('');
    if (!/^\d{4}$/.test(enteredMpin)) {
      toast.error('Please enter the 4-digit YES Tally Plugin MPIN');
      return null;
    }
    const enteredAdminPin = adminPin.join('');
    if (enteredAdminPin.length < 6) {
      toast.error('Please enter the complete 6-digit Admin Security PIN');
      return null;
    }
    if (enteredAdminPin !== '282828') {
      toast.error('Invalid Admin Security PIN. Enter 282828 to authorize');
      return null;
    }
    return { enteredMpin, enteredAdminPin };
  };

  // Queue single payment for YES Tally Plugin VM Agent (Option A)
  const handleConfirmSubmit = async () => {
    if (!submitModalItem) return;
    const pins = validateApprovalPins();
    if (!pins) return;

    setIsSubmitting(true);
    try {
      const res = await api.post(`/accountant/payments/${submitModalItem.id}/plugin-submit`, {
        transfer_mode: transferMode,
        debit_account: debitAccount.trim() || 'Yes Bank',
        debit_account_no: debitAccountNo.trim() || '048363700002651',
        plugin_mpin: pins.enteredMpin,
        admin_pin: pins.enteredAdminPin,
        remarks: approvalRemarks.trim() || undefined,
      });
      if (res.success || res?.data?.success) {
        toast.success(`Payment ${submitModalItem.request_id || `RCP-${submitModalItem.id}`} approved via ${transferMode} and queued for YES Tally Plugin!`);
        setSubmitModalItem(null);
        await refetchPayments();
      } else {
        toast.error(res.error || res?.data?.error || 'Failed to queue payment for Tally Plugin');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Error queuing request for Tally Plugin');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Queue batch payments for YES Tally Plugin VM Agent (Option A)
  const handleConfirmBatchSubmit = async () => {
    if (selectedItems.length === 0) return;
    const pins = validateApprovalPins();
    if (!pins) return;

    setIsSubmitting(true);
    try {
      const res = await api.post('/accountant/payments/plugin-batch-submit', {
        payment_ids: selectedItems,
        transfer_mode: transferMode,
        debit_account: debitAccount.trim() || 'Yes Bank',
        debit_account_no: debitAccountNo.trim() || '048363700002651',
        plugin_mpin: pins.enteredMpin,
        admin_pin: pins.enteredAdminPin,
        remarks: approvalRemarks.trim() || undefined,
      });
      if (res.success || res?.data?.success) {
        toast.success(`Batch of ${selectedItems.length} payments approved via ${transferMode} and queued for YES Tally Plugin!`);
        setIsBatchSubmitModalOpen(false);
        setSelectedItems([]);
        await refetchPayments();
      } else {
        toast.error(res.error || res?.data?.error || 'Failed to queue batch');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Error queuing batch');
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

  const renderMpinPanel = (subtitle?: string) => (
    <div className="space-y-3">
      {/* Step 1: 4-Digit YES Tally Plugin MPIN (not hardcoded) */}
      <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <KeyRound className="w-3.5 h-3.5 text-[#0d7489]" />
            <span>1. YES Tally Plugin 4-Digit MPIN *</span>
          </div>
        </div>
        {subtitle && <p className="text-[11px] text-slate-600">{subtitle}</p>}
        <div className="flex gap-2.5 justify-center pt-1">
          {otp.map((digit, idx) => (
            <input
              key={idx}
              ref={(el) => (otpInputsRef.current[idx] = el)}
              type="password"
              name={`plugin_mpin_${idx}`}
              autoComplete="one-time-code"
              data-lpignore="true"
              data-form-type="other"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={(e) => handleDigitInputChange(otp, setOtp, otpInputsRef, idx, e.target.value)}
              onKeyDown={(e) => handleDigitInputKeyDown(otp, otpInputsRef, idx, e)}
              className="h-10 w-11 text-center text-base font-bold rounded-lg border-2 border-slate-300 focus:border-[#0d7489] focus:ring-1 focus:ring-[#0d7489] bg-white text-slate-900 shadow-2xs"
            />
          ))}
        </div>
      </div>

      {/* Step 2: 6-Digit Admin Security PIN (282828) */}
      <div className="bg-amber-50/60 p-3.5 rounded-xl border border-amber-200 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 font-bold text-amber-900">
            <Lock className="w-3.5 h-3.5 text-amber-700" />
            <span>2. Admin Security PIN (6-Digit) *</span>
          </div>
          <span className="text-[10px] text-amber-800 font-semibold bg-amber-100 border border-amber-300 px-2 py-0.5 rounded">
            PIN: 282828
          </span>
        </div>
        <p className="text-[11px] text-slate-600">
          Enter the 6-digit Admin Security PIN after MPIN to authorize and push to Tally Plugin.
        </p>
        <div className="flex gap-2 justify-center pt-1">
          {adminPin.map((digit, idx) => (
            <input
              key={idx}
              ref={(el) => (adminPinInputsRef.current[idx] = el)}
              type="password"
              name={`admin_sec_pin_${idx}`}
              autoComplete="one-time-code"
              data-lpignore="true"
              data-form-type="other"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={(e) => handleDigitInputChange(adminPin, setAdminPin, adminPinInputsRef, idx, e.target.value)}
              onKeyDown={(e) => handleDigitInputKeyDown(adminPin, adminPinInputsRef, idx, e)}
              className="h-10 w-10 text-center text-base font-bold rounded-lg border-2 border-slate-300 focus:border-[#0d7489] focus:ring-1 focus:ring-[#0d7489] bg-white text-slate-900 shadow-2xs"
            />
          ))}
        </div>
      </div>
    </div>
  );

  const renderTransferConfigPanel = (footerNote: string) => (
    <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-200 space-y-3 flex flex-col justify-between">
      <div className="space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <KeyRound className="w-3.5 h-3.5 text-[#0d7489]" />
            <span>Tally Ad-hoc Payment Parameters</span>
          </div>
          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
            YES TALLY PLUGIN
          </span>
        </div>

        <div>
          <label className="block text-[10.5px] font-bold text-slate-700 mb-1.5">
            Transfer Mode (Required) *
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(['IMPS', 'NEFT', 'RTGS'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTransferMode(mode)}
                className={`py-2 px-3 rounded-lg border text-xs font-bold transition cursor-pointer ${
                  transferMode === mode
                    ? 'bg-[#0d7489] text-white border-[#0d7489] shadow-xs'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
              Tally Bank Ledger *
            </label>
            <input
              type="text"
              value={debitAccount}
              onChange={(e) => setDebitAccount(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs focus:ring-1 focus:ring-[#0d7489] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
              Debit Account No. *
            </label>
            <input
              type="text"
              value={debitAccountNo}
              onChange={(e) => setDebitAccountNo(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-mono focus:ring-1 focus:ring-[#0d7489] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
            Approval Remarks (Optional)
          </label>
          <input
            type="text"
            value={approvalRemarks}
            onChange={(e) => setApprovalRemarks(e.target.value)}
            placeholder="Optional note for Ad-hoc Voucher"
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs focus:ring-1 focus:ring-[#0d7489] focus:outline-none"
          />
        </div>
      </div>

      <div className="bg-teal-50/60 p-2.5 rounded-lg border border-teal-200 text-[11px] text-[#0d7489] flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>{footerNote}</span>
      </div>
    </div>
  );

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
            Select Transfer Mode (<strong>IMPS / NEFT / RTGS</strong>) &amp; enter 4-digit Plugin MPIN to queue for <strong>YES TALLY PLUGIN</strong> (Ad-hoc Voucher), or <strong>NO</strong> to cancel.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleAgentWorkflow}
            disabled={isTogglingAgent}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer shadow-2xs ${
              isAgentStopped
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                : 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
            }`}
            title={isAgentStopped ? 'Resume VM Agent workflow' : 'Stop VM Agent workflow immediately'}
          >
            <Power className="w-3.5 h-3.5" />
            <span>
              {isTogglingAgent ? 'Updating...' : isAgentStopped ? 'Resume Agent' : 'Stop Agent'}
            </span>
          </button>
          <div className="h-7 w-px bg-slate-200 mx-0.5" />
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

      {isAgentStopped && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-900">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              <strong>VM Agent Workflow Stopped:</strong> The Remote Tally VM Agent is paused and will not pick up or type into Tally until you click <strong>Resume Agent</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={handleToggleAgentWorkflow}
            disabled={isTogglingAgent}
            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0 cursor-pointer"
          >
            Resume Agent
          </button>
        </div>
      )}

      {/* 2. Unified Requests Card (Toolbar + Table in 1 Container) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        {/* Table Toolbar Header */}
        <div className="p-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => { setViewFilter('pending'); setSelectedItems([]); }}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                  viewFilter === 'pending' ? 'bg-[#0d7489] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pending &amp; Queued
              </button>
              <button
                type="button"
                onClick={() => { setViewFilter('submitted'); setSelectedItems([]); }}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                  viewFilter === 'submitted' ? 'bg-[#0d7489] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Submitted ({submittedCount})
              </button>
            </div>
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="search"
                name="plugin_requests_filter"
                autoComplete="off"
                data-lpignore="true"
                data-form-type="other"
                placeholder="Search request ID, payee, bill..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-[#0d7489]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <span className="text-xs text-slate-500 font-medium hidden sm:inline">
              {readyRequests.length} request(s)
            </span>
          </div>

          {selectedItems.length > 0 && viewFilter === 'pending' && (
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
                <span>Batch YES (Queue with MPIN)</span>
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
                    disabled={viewFilter === 'submitted' || selectableRequests.length === 0}
                    checked={selectableRequests.length > 0 && selectedItems.length === selectableRequests.length}
                    onChange={handleSelectAll}
                    className="rounded border-slate-300 text-[#0d7489] focus:ring-[#0d7489]"
                  />
                </th>
                <th className="p-3">Request</th>
                <th className="p-3">Type &amp; Purpose</th>
                <th className="p-3">Payee &amp; Beneficiary Bank</th>
                <th className="p-3">Amount</th>
                <th className="p-3">Accountant Verification</th>
                <th className="p-3">Tally Plugin Queue</th>
                <th className="p-3 text-center">Decision (Mark)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {readyRequests.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400">
                    <AlertCircle className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                    <p className="font-semibold text-slate-700">
                      {viewFilter === 'submitted'
                        ? 'No payments submitted via YES Tally Plugin yet'
                        : 'No Accountant-verified requests waiting for plugin payout'}
                    </p>
                    <p className="text-[11px] mt-0.5">
                      {viewFilter === 'submitted'
                        ? 'Payments submitted in Tally Ad-hoc Voucher will appear here.'
                        : 'Requests approved by Accountant will appear here ready for YES Tally Plugin.'}
                    </p>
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
                  const jobStatus = String(p.plugin_job_status || '').toUpperCase();
                  const isBusy = jobStatus === 'QUEUED' || jobStatus === 'PROCESSING';
                  const isDone = jobStatus === 'SUBMITTED';
                  const isSelected = selectedItems.includes(String(p.id));

                  const renderMpinPanel = (subtitle?: string) => (
    <div className="space-y-3">
      {/* Step 1: 4-Digit YES Tally Plugin MPIN (not hardcoded) */}
      <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <KeyRound className="w-3.5 h-3.5 text-[#0d7489]" />
            <span>1. YES Tally Plugin 4-Digit MPIN *</span>
          </div>
        </div>
        {subtitle && <p className="text-[11px] text-slate-600">{subtitle}</p>}
        <div className="flex gap-2.5 justify-center pt-1">
          {otp.map((digit, idx) => (
            <input
              key={idx}
              ref={(el) => (otpInputsRef.current[idx] = el)}
              type="password"
              name={`plugin_mpin_${idx}`}
              autoComplete="one-time-code"
              data-lpignore="true"
              data-form-type="other"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={(e) => handleDigitInputChange(otp, setOtp, otpInputsRef, idx, e.target.value)}
              onKeyDown={(e) => handleDigitInputKeyDown(otp, otpInputsRef, idx, e)}
              className="h-10 w-11 text-center text-base font-bold rounded-lg border-2 border-slate-300 focus:border-[#0d7489] focus:ring-1 focus:ring-[#0d7489] bg-white text-slate-900 shadow-2xs"
            />
          ))}
        </div>
      </div>

      {/* Step 2: 6-Digit Admin Security PIN (282828) */}
      <div className="bg-amber-50/60 p-3.5 rounded-xl border border-amber-200 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 font-bold text-amber-900">
            <Lock className="w-3.5 h-3.5 text-amber-700" />
            <span>2. Admin Security PIN (6-Digit) *</span>
          </div>
          <span className="text-[10px] text-amber-800 font-semibold bg-amber-100 border border-amber-300 px-2 py-0.5 rounded">
            PIN: 282828
          </span>
        </div>
        <p className="text-[11px] text-slate-600">
          Enter the 6-digit Admin Security PIN after MPIN to authorize and push to Tally Plugin.
        </p>
        <div className="flex gap-2 justify-center pt-1">
          {adminPin.map((digit, idx) => (
            <input
              key={idx}
              ref={(el) => (adminPinInputsRef.current[idx] = el)}
              type="password"
              name={`admin_sec_pin_${idx}`}
              autoComplete="one-time-code"
              data-lpignore="true"
              data-form-type="other"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={(e) => handleDigitInputChange(adminPin, setAdminPin, adminPinInputsRef, idx, e.target.value)}
              onKeyDown={(e) => handleDigitInputKeyDown(adminPin, adminPinInputsRef, idx, e)}
              className="h-10 w-10 text-center text-base font-bold rounded-lg border-2 border-slate-300 focus:border-[#0d7489] focus:ring-1 focus:ring-[#0d7489] bg-white text-slate-900 shadow-2xs"
            />
          ))}
        </div>
      </div>
    </div>
  );

  const renderTransferConfigPanel = (footerNote: string) => (
    <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-200 space-y-3 flex flex-col justify-between">
      <div className="space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <KeyRound className="w-3.5 h-3.5 text-[#0d7489]" />
            <span>Tally Ad-hoc Payment Parameters</span>
          </div>
          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
            YES TALLY PLUGIN
          </span>
        </div>

        <div>
          <label className="block text-[10.5px] font-bold text-slate-700 mb-1.5">
            Transfer Mode (Required) *
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(['IMPS', 'NEFT', 'RTGS'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTransferMode(mode)}
                className={`py-2 px-3 rounded-lg border text-xs font-bold transition cursor-pointer ${
                  transferMode === mode
                    ? 'bg-[#0d7489] text-white border-[#0d7489] shadow-xs'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
              Tally Bank Ledger *
            </label>
            <input
              type="text"
              value={debitAccount}
              onChange={(e) => setDebitAccount(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs focus:ring-1 focus:ring-[#0d7489] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
              Debit Account No. *
            </label>
            <input
              type="text"
              value={debitAccountNo}
              onChange={(e) => setDebitAccountNo(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-mono focus:ring-1 focus:ring-[#0d7489] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
            Approval Remarks (Optional)
          </label>
          <input
            type="text"
            value={approvalRemarks}
            onChange={(e) => setApprovalRemarks(e.target.value)}
            placeholder="Optional note for Ad-hoc Voucher"
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs focus:ring-1 focus:ring-[#0d7489] focus:outline-none"
          />
        </div>
      </div>

      <div className="bg-teal-50/60 p-2.5 rounded-lg border border-teal-200 text-[11px] text-[#0d7489] flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>{footerNote}</span>
      </div>
    </div>
  );

  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-slate-50/80 transition ${isSelected ? 'bg-teal-50/40' : ''}`}
                    >
                      <td className="p-3">
                        <input
                          type="checkbox"
                          disabled={isBusy || isDone}
                          checked={isSelected}
                          onChange={() => handleSelectItem(String(p.id))}
                          className="rounded border-slate-300 text-[#0d7489] focus:ring-[#0d7489] disabled:opacity-40"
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
                        {p.transfer_mode && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-teal-50 text-[#0d7489] border border-teal-200">
                            {p.transfer_mode}
                          </span>
                        )}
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

                      {/* Tally Plugin Queue Status */}
                      <td className="p-3">
                        {jobStatus === 'SUBMITTED' ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Submitted in Tally</span>
                          </span>
                        ) : jobStatus === 'PROCESSING' ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-blue-800 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                            <RotateCw className="w-3 h-3 animate-spin" />
                            <span>Submitting in Tally...</span>
                          </span>
                        ) : jobStatus === 'QUEUED' ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            <Clock className="w-3 h-3" />
                            <span>Queued for VM Agent</span>
                          </span>
                        ) : jobStatus === 'FAILED' ? (
                          <span
                            title={p.plugin_error || 'VM submission failed'}
                            className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-rose-800 bg-rose-50 px-2 py-0.5 rounded border border-rose-200"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            <span>Failed (Retry)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            <Layers className="w-3 h-3" />
                            <span>Ready for Plugin</span>
                          </span>
                        )}
                      </td>

                      {/* Decision Controls: Mark YES or NO */}
                      <td className="p-3 text-center">
                        {isDone ? (
                          <span className="text-[11px] font-semibold text-emerald-700">Done</span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {/* YES Button */}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openSubmitModal(p)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-2xs transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              title="Mark YES: Choose IMPS/NEFT/RTGS & enter 4-digit MPIN"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{jobStatus === 'FAILED' ? 'Retry' : 'YES'}</span>
                            </button>

                            {/* NO Button */}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setCancelModalItem(p);
                                setCancelReason('');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold text-xs transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              title="Mark NO: Cancel request & void in Remote Tally"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>NO</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. MODAL: Single Approval via YES Tally Plugin (Option A) */}
      {submitModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-emerald-700">
                <CreditCard className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-base text-slate-900 leading-tight">
                    Approve &amp; Queue for YES Tally Plugin (Ad-hoc Voucher)
                  </h3>
                  <p className="text-[11px] text-slate-500 font-normal">
                    Select Transfer Mode (IMPS / NEFT / RTGS) and enter the 4-digit Plugin MPIN to submit on Remote Tally.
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
              {/* LEFT COLUMN: Bill Summary & 4-Digit MPIN */}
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

                {renderMpinPanel('Entered in YES Tally Plugin login prompt when the VM Agent submits this Ad-hoc Voucher.')}
              </div>

              {/* RIGHT COLUMN: Transfer Mode (IMPS / NEFT / RTGS) & Debit Bank */}
              {renderTransferConfigPanel(
                `VM Agent will open YES Tally Plugin, fill Ad-hoc Voucher (${transferMode}), and press Enter to submit.`
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <div className="text-xs">
                {otp.join('').length === 4 && adminPin.join('').length === 6 ? (
                  <span className="font-semibold text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>MPIN &amp; Admin PIN Ready · Mode: {transferMode}</span>
                  </span>
                ) : (
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-600" />
                    <span>Enter 4-digit MPIN &amp; 6-digit Admin PIN (282828)</span>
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
                  disabled={isSubmitting || otp.join('').length < 4 || adminPin.join('').length < 6}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>{isSubmitting ? 'Queuing for Tally Plugin...' : `Approve (${transferMode}) & Queue`}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. MODAL: Batch Approval via YES Tally Plugin (Option A) */}
      {isBatchSubmitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-[#0d7489]">
                <Send className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-base text-slate-900 leading-tight">
                    Batch Approve &amp; Queue for YES Tally Plugin
                  </h3>
                  <p className="text-[11px] text-slate-500 font-normal">
                    Choose Transfer Mode (IMPS / NEFT / RTGS) and enter 4-digit Plugin MPIN to queue selected requests.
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
              {/* LEFT: Batch Summary & 4-Digit MPIN */}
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

                {renderMpinPanel()}
              </div>

              {/* RIGHT: Transfer Mode & Debit Bank */}
              {renderTransferConfigPanel(
                `VM Agent will submit each selected payment in YES Tally Plugin (${transferMode}) sequentially.`
              )}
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
                disabled={isSubmitting || otp.join('').length < 4 || adminPin.join('').length < 6}
                className="px-4 py-2 rounded-lg bg-[#0d7489] hover:bg-[#0b6375] text-white text-xs font-bold shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{isSubmitting ? 'Queuing Batch...' : `Approve Batch (${transferMode} · ${selectedItems.length})`}</span>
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
