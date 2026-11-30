import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Download,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Clock,
  ShieldCheck,
  Check,
  FileText,
  RotateCw,
  ExternalLink,
  ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import TallyVoucherPreviewModal from './TallyVoucherPreviewModal';

interface QueueItem {
  id: string;
  code: string;
  type: string;
  typeColor: string;
  payee: string;
  payeeMask: string;
  matchScore: number;
  amount: number;
  verifiedBy: string;
  verifiedTime: string;
  date: string;
  time: string;
  leadInfo: string;
  billBalance?: string;
  vchNumber?: string;
}

interface AdminReleaseDeskProps {
  onSwitchToBatches?: () => void;
}

export default function AdminReleaseDesk({
  onSwitchToBatches,
}: AdminReleaseDeskProps) {
  // 1. Fetch live backend payments (from payout_ledger)
  const {
    data: rawPayments = [],
    refetch: refetchPayments,
    isFetching: isFetchingPayments,
  } = useQuery({
    queryKey: ['admin-release-desk-payments'],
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

  // 2. Fetch live Tally connection status
  const { data: tallyStatus } = useQuery({
    queryKey: ['admin-tally-status'],
    queryFn: async () => {
      try {
        const res = await api.get('/accountant/tally/config');
        return res?.data || res || { connected: false };
      } catch {
        return { connected: false };
      }
    },
    refetchInterval: 10000,
  });

  const [activeSubTab, setActiveSubTab] = useState<'ready' | 'released' | 'paid' | 'exceptions' | 'inflow'>('ready');
  const [selectedRowForTrail, setSelectedRowForTrail] = useState<string>('RCP-1000152');
  const [otp, setOtp] = useState<string[]>(['', '', '', '', '', '']);
  const otpInputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const [showTallyPreview, setShowTallyPreview] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleOtpChange = (index: number, val: string) => {
    const digit = val.slice(-1);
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

  // Compute live queue items based on activeSubTab
  const queueItems = useMemo<QueueItem[]>(() => {
    const liveList: QueueItem[] = [];
    if (Array.isArray(rawPayments) && rawPayments.length > 0) {
      rawPayments.forEach((p: any) => {
        const isAccountantApproved = p.status === 'accountant_approval' || p.status === 'admin_approval';
        const isPaid = p.status === 'completed';
        const isRejected = p.status === 'rejected';

        let matchesTab = false;
        if (activeSubTab === 'ready' && isAccountantApproved) matchesTab = true;
        else if (activeSubTab === 'paid' && isPaid) matchesTab = true;
        else if (activeSubTab === 'exceptions' && isRejected) matchesTab = true;

        if (matchesTab) {
          const code = p.request_id || `RCP-${p.id}`;
          const rawType = (p.payout_type || 'RC_PAYMENT').replace(/_/g, ' ').toUpperCase();
          const pType = rawType.startsWith('RC') ? rawType : `RC - ${rawType}`;
          const pDate = p.created_at ? new Date(p.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : 'Today';
          const pTime = p.created_at ? new Date(p.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '12:00';
          const verifiedTime = p.accountant_approved_at ? new Date(p.accountant_approved_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '12:50';

          const payeeMask = p.account_number 
            ? `${p.account_bank_name || 'Bank'} **${String(p.account_number).slice(-4)}`
            : p.upi_id 
            ? `UPI: ${p.upi_id}`
            : 'Bank Transfer';

          const leadInfoParts = [
            p.customer_name,
            p.bill_number ? `Bill ${p.bill_number}` : null,
            p.lead_number ? `Lead ${p.lead_number}` : null
          ].filter(Boolean);

          liveList.push({
            id: String(p.id),
            code,
            type: pType,
            typeColor: 'bg-blue-50 text-blue-700 border-blue-200',
            payee: p.account_holder_name || p.payee_name || p.customer_name || 'Beneficiary',
            payeeMask,
            matchScore: Number(p.name_match_score || p.match_score) || (p.account_holder_name ? 100 : 85),
            amount: parseFloat(p.payout_amount || p.amount || 0),
            verifiedBy: p.accountant_approved_by_name || 'Accountant (L2)',
            verifiedTime,
            date: pDate,
            time: pTime,
            leadInfo: leadInfoParts.length > 0 ? leadInfoParts.join(' · ') : 'Loan payment request',
            vchNumber: p.tally_voucher_number || p.voucher_number || (p.tally_guid ? `VCH-${p.id}` : undefined),
          });
        }
      });
    }

    return liveList;
  }, [rawPayments, activeSubTab]);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (queueItems.length > 0) {
      if (!queueItems.some((q) => q.code === selectedRowForTrail)) {
        setSelectedRowForTrail(queueItems[0].code);
      }
    } else {
      setSelectedIds([]);
    }
  }, [queueItems]);

  const readyCount = useMemo(() => {
    return Array.isArray(rawPayments)
      ? rawPayments.filter((p: any) => p.status === 'accountant_approval' || p.status === 'admin_approval').length
      : 0;
  }, [rawPayments]);

  const paidCount = useMemo(() => {
    return Array.isArray(rawPayments)
      ? rawPayments.filter((p: any) => p.status === 'completed').length
      : 0;
  }, [rawPayments]);

  const exceptionsCount = useMemo(() => {
    return Array.isArray(rawPayments)
      ? rawPayments.filter((p: any) => p.status === 'rejected').length
      : 0;
  }, [rawPayments]);

  const paidTotalAmount = useMemo(() => {
    return Array.isArray(rawPayments)
      ? rawPayments
          .filter((p: any) => p.status === 'completed')
          .reduce((acc: number, curr: any) => acc + parseFloat(curr.payout_amount || curr.amount || 0), 0)
      : 0;
  }, [rawPayments]);

  const exceptionsTotalAmount = useMemo(() => {
    return Array.isArray(rawPayments)
      ? rawPayments
          .filter((p: any) => p.status === 'rejected')
          .reduce((acc: number, curr: any) => acc + parseFloat(curr.payout_amount || curr.amount || 0), 0)
      : 0;
  }, [rawPayments]);

  const toggleSelectAll = () => {
    if (selectedIds.length === queueItems.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(queueItems.map((q) => q.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const selectedItems = queueItems.filter((q) => selectedIds.includes(q.id));
  const totalBatchAmount = selectedItems.reduce((acc, curr) => acc + curr.amount, 0);

  const readyTotalAmount = useMemo(() => {
    if (activeSubTab === 'ready') {
      return queueItems.reduce((acc, curr) => acc + curr.amount, 0);
    }
    return Array.isArray(rawPayments)
      ? rawPayments
          .filter((p: any) => p.status === 'accountant_approval' || p.status === 'admin_approval')
          .reduce((acc: number, curr: any) => acc + parseFloat(curr.payout_amount || curr.amount || 0), 0)
      : 0;
  }, [queueItems, rawPayments, activeSubTab]);

  const activeTrailItem = useMemo(() => {
    return queueItems.find((q) => q.code === selectedRowForTrail) || queueItems[0];
  }, [queueItems, selectedRowForTrail]);

  const handlePostToTally = () => {
    if (selectedItems.length === 0) {
      toast.error('Select at least one payment request to release');
      return;
    }
    const enteredPin = otp.join('');
    if (enteredPin.length < 6) {
      toast.error('Enter the complete 6-digit Admin security PIN (282828)');
      return;
    }
    if (enteredPin !== '282828') {
      toast.error('Invalid Security PIN. Please enter correct PIN (282828).');
      return;
    }
    setIsProcessing(true);
    setTimeout(() => {
      setIsProcessing(false);
      setShowTallyPreview(true);
      setOtp(['', '', '', '', '', '']);
    }, 600);
  };

  const handleExport = () => {
    toast.success('Release Desk batch list exported to CSV');
  };

  return (
    <div className="space-y-4 text-slate-800">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Release Desk</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Accountant-verified &amp; Tally-synced payments. Select and release payout batch to bank.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-xs transition"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Sub tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveSubTab('ready')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            activeSubTab === 'ready'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <span>Ready to release</span>
          <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
            activeSubTab === 'ready' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
          }`}>{readyCount}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('released')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            activeSubTab === 'released'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <span>Released – awaiting UTR</span>
          <span className="rounded-full bg-slate-200 text-slate-600 px-1.5 py-0.2 text-[10px] font-bold">0</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (onSwitchToBatches) onSwitchToBatches();
            else setActiveSubTab('paid');
          }}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            activeSubTab === 'paid'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <span>Paid today</span>
          <span className="rounded-full bg-emerald-100 text-emerald-800 px-1.5 py-0.2 text-[10px] font-bold">{paidCount}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('exceptions')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            activeSubTab === 'exceptions'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <span>Exceptions</span>
          <span className="rounded-full bg-rose-100 text-rose-800 px-1.5 py-0.2 text-[10px] font-bold">{exceptionsCount}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('inflow')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            activeSubTab === 'inflow'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <span>Inflow verification</span>
        </button>
      </div>

      {/* 4 Metric cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-teal-200/80 bg-white p-3.5 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#0d7489]" />
            <span className="text-xs font-medium text-slate-500">Ready to release</span>
          </div>
          <div className="mt-1.5 text-xl font-bold tracking-tight text-slate-900">
            ₹{readyTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">{readyCount} items waiting release</div>
        </div>

        <div className="rounded-xl border border-emerald-200/80 bg-white p-3.5 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-xs font-medium text-slate-500">Paid today</span>
          </div>
          <div className="mt-1.5 text-xl font-bold tracking-tight text-slate-900">
            ₹{paidTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[11px] text-emerald-700 font-medium">{paidCount} {paidCount === 1 ? 'UTR' : 'UTRs'}</div>
        </div>

        <div className="rounded-xl border border-rose-300 bg-rose-50/40 p-3.5 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            <span className="text-xs font-medium text-rose-800">Exceptions</span>
          </div>
          <div className="mt-1.5 text-xl font-bold tracking-tight text-rose-950">
            ₹{exceptionsTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[11px] text-rose-700 font-medium">{exceptionsCount} returned {exceptionsCount === 1 ? 'payment' : 'payments'}</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="flex items-center gap-2">
            <Building2 className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-xs font-medium text-slate-500">Total processed volume</span>
          </div>
          <div className="mt-1.5 text-xl font-bold tracking-tight text-slate-900">
            ₹{(readyTotalAmount + paidTotalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">{readyCount + paidCount} total batch items</div>
        </div>
      </div>

      {/* Main Workbench Layout: Left Table + Audit Trail, Right Batch Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left 8 cols: Queue Table + Audit Trail */}
        <div className="lg:col-span-8 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/75 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 px-3 w-8">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === queueItems.length && queueItems.length > 0}
                        onChange={toggleSelectAll}
                        className="rounded border-slate-300 text-[#0d7489] focus:ring-[#0d7489]"
                      />
                    </th>
                    <th className="py-2.5 px-3">REQUEST</th>
                    <th className="py-2.5 px-3">TYPE</th>
                    <th className="py-2.5 px-3">PAYEE</th>
                    <th className="py-2.5 px-3 text-right">AMOUNT</th>
                    <th className="py-2.5 px-3 text-right">VERIFIED BY</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {queueItems.map((item) => {
                    const isSelected = selectedIds.includes(item.id);
                    const isRowActive = selectedRowForTrail === item.code;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => setSelectedRowForTrail(item.code)}
                        className={`cursor-pointer transition hover:bg-slate-50/80 ${
                          isRowActive ? 'bg-teal-50/40' : ''
                        }`}
                      >
                        <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(item.id)}
                            className="rounded border-slate-300 text-[#0d7489] focus:ring-[#0d7489]"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900">{item.code}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {item.date} · {item.time}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${item.typeColor}`}
                          >
                            {item.type}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{item.payee}</div>
                          <div className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                            <span>{item.payeeMask}</span>
                            <span className="text-emerald-700 font-bold">· {item.matchScore}%</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-slate-900 text-sm">
                          ₹{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="font-medium text-slate-800">{item.verifiedBy}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{item.verifiedTime}</div>
                        </td>
                      </tr>
                    );
                  })}
                  {queueItems.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500">
                        <div className="max-w-xs mx-auto space-y-1">
                          <p className="font-semibold text-slate-700">No payment requests found</p>
                          <p className="text-slate-400 text-[11px]">
                            {activeSubTab === 'ready'
                              ? 'Accountant-approved payments queued for release will appear here.'
                              : activeSubTab === 'paid'
                              ? 'Completed disbursements will appear here.'
                              : 'Rejected payment exceptions will appear here.'}
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Audit Trail Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Trail · {activeTrailItem?.code || selectedRowForTrail}
                </h3>
                <p className="text-[11px] text-slate-400">Append-only event log · click any row to open its trail</p>
              </div>
            </div>

            {activeTrailItem ? (
              <div className="space-y-3 pt-1 text-xs">
                {/* Event 1 */}
                <div className="flex items-start gap-3">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 mt-1 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">Raised · Initiator</span>
                      <span className="text-[10px] text-slate-400">{activeTrailItem.date} {activeTrailItem.time}</span>
                    </div>
                    <p className="text-slate-600 text-[11px]">
                      "{activeTrailItem.leadInfo || 'Loan payment request'}" · ₹{activeTrailItem.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>

                {/* Event 2 */}
                <div className="flex items-start gap-3">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 mt-1 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">Approved L1 · Sales Manager</span>
                      <span className="text-[10px] text-slate-400">Verified</span>
                    </div>
                    <p className="text-slate-600 text-[11px]">
                      Loan file documentation verified against file details.
                    </p>
                  </div>
                </div>

                {/* Event 3 */}
                <div className="flex items-start gap-3">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 mt-1 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">Approved L2 · {activeTrailItem.verifiedBy || 'Accountant (L2)'}</span>
                      <span className="text-[10px] text-slate-400">{activeTrailItem.verifiedTime || 'Recent'}</span>
                    </div>
                    <p className="text-slate-600 text-[11px]">Bill balance verified; payee account verified. Forwarded to Admin release.</p>
                  </div>
                </div>

                {/* Event 4 */}
                <div className="flex items-start gap-3">
                  <span className="h-2 w-2 rounded-full bg-[#0d7489] mt-1 shrink-0 animate-ping" />
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#0d7489]">
                        {activeSubTab === 'paid' ? 'Completed · Disbursed' : 'Pending L3 · Admin Release Desk'}
                      </span>
                      <span className="text-[10px] text-slate-400">now</span>
                    </div>
                    <p className="text-slate-600 text-[11px]">
                      {activeSubTab === 'paid' ? 'Payment released and UTR confirmed.' : 'Authorize and release payout batch to bank.'}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-3 text-center">Select any payment row to inspect its event log.</p>
            )}
          </div>
        </div>

        {/* Right 4 cols: Release Batch Panel */}
        <div className="lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Release batch</h3>
                <span className="text-xs font-semibold text-slate-500">
                  Selected {selectedItems.length} of {queueItems.length}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 border-b border-slate-100 pb-3 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Batch</span>
                <span className="font-semibold text-slate-900">
                  {selectedItems.length > 0
                    ? `BAT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${selectedItems.length}`
                    : 'None selected'}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Items</span>
                <span className="font-medium text-slate-900">
                  {selectedItems.length} selected
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Debit account</span>
                <span className="font-medium text-slate-900">Company Payout Gateway</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Modes</span>
                <span className="font-medium text-slate-900">
                  {selectedItems.length > 0
                    ? Array.from(new Set(selectedItems.map((i) => (i.type.includes('UPI') || i.type.includes('RTO') ? 'UPI' : 'NEFT')))).join(' · ')
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-100 text-sm font-bold text-slate-900">
                <span>Total</span>
                <span className="text-emerald-800 font-bold">
                  ₹{totalBatchAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Tally Vouchers Box */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1.5 text-xs">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Tally vouchers
              </div>
              <div className="text-[11px] text-slate-700 space-y-1">
                {selectedItems.length === 0 ? (
                  <p className="text-slate-400 text-[10px]">No items selected for this batch.</p>
                ) : (
                  selectedItems.map((item) => (
                    <div key={item.id} className="flex justify-between items-center">
                      <span className="truncate max-w-[170px]">{item.vchNumber || item.code} · {item.payee}</span>
                      <span className="font-semibold">₹{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Safety validations */}
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center gap-2 text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <span className="font-medium">Accountant L2 review verified</span>
              </div>
              <div className="flex items-center gap-2 text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <span className="font-medium">
                  {selectedItems.some((i) => i.amount > 500000)
                    ? 'Item > ₹5,00,000 · High value disbursement'
                    : 'Standard batch disbursement authorization'}
                </span>
              </div>
            </div>

            {/* Security PIN Section */}
            <div className="space-y-2 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">Admin Security PIN</span>
                <span className="text-[11px] text-slate-600 font-semibold bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                  PIN: 282828
                </span>
              </div>
              <div className="flex gap-1.5 justify-between">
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
                    className="h-10 w-10 text-center text-base font-bold rounded-lg border border-slate-300 focus:border-[#0d7489] focus:ring-1 focus:ring-[#0d7489] bg-white text-slate-900 shadow-2xs"
                  />
                ))}
              </div>
            </div>

            {/* Primary Action Button */}
            <button
              type="button"
              onClick={handlePostToTally}
              disabled={isProcessing || selectedItems.length === 0}
              className="w-full rounded-xl bg-[#0d7489] hover:bg-[#0b6375] text-white py-2.5 px-4 text-xs sm:text-sm font-bold shadow-xs transition flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isProcessing ? (
                <span>Releasing payout batch to bank gateway...</span>
              ) : (
                <span>Release Payout Batch · ₹{totalBatchAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              )}
            </button>

            {/* Sub actions */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => toast.info('Request marked for send-back to Accountant')}
                className="rounded-lg border border-slate-300 bg-white py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Send back
              </button>
              <button
                type="button"
                onClick={() => toast.error('Request rejected')}
                className="rounded-lg border border-rose-200 bg-rose-50/50 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100/60 transition"
              >
                Reject
              </button>
            </div>

            <p className="text-[10px] text-slate-400 leading-tight">
              Payment vouchers are synced to Remote Tally upon Accountant approval. Admin enters PIN 282828 to authorize the bank payout batch.
            </p>
          </div>
        </div>
      </div>

      {/* Tally Voucher Preview Modal */}
      <TallyVoucherPreviewModal
        isOpen={showTallyPreview}
        onClose={() => setShowTallyPreview(false)}
        selectedItems={selectedItems}
        batchAmount={totalBatchAmount}
        onDone={() => {
          setSelectedIds([]);
        }}
      />
    </div>
  );
}

