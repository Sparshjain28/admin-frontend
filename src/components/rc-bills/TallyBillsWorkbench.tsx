import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Check,
  X,
  AlertCircle,
  Layers,
  CreditCard,
  Copy,
  Building2,
  BookOpen,
} from 'lucide-react';
import LedgerDetailModal from '@/components/LedgerDetailModal';
import { toast } from 'sonner';
import { API_URL } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchTallyApprovedBills,
  syncTallyBill,
  syncAllPendingTally,
  deleteTallyBill,
  formatINR,
  formatShortDate,
  formatShortTime,
} from './api';
import type { TallyBillItem } from './types';

const formatTallyError = (rawMsg?: string): string => {
  if (!rawMsg) return 'Tally is offline on the remote server';
  const str = String(rawMsg);
  if (/html|502|offline|blocked|unreachable|econnrefused|etimedout/i.test(str)) {
    return 'Tally is offline on the remote server';
  }
  return str;
};

export default function TallyBillsWorkbench() {
  const { user } = useAuth();
  const role = String(user?.role || '').toLowerCase();
  const canDelete = role === 'admin' || role === 'super_admin' || role === 'accountant';

  // Sub-Tab Switcher State: 'day_book' | 'plugin_payments'
  const [activeSubTab, setActiveSubTab] = useState<'day_book' | 'plugin_payments'>('day_book');

  const [bills, setBills] = useState<TallyBillItem[]>([]);
  const [stats, setStats] = useState({ total: 0, synced: 0, pending: 0, totalAmount: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [syncingId, setSyncingId] = useState<number | null>(null);

  // In-place delete states for Day Book
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteRemark, setDeleteRemark] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [isSubmittingDelete, setIsSubmittingDelete] = useState(false);

  const [activeFilter, setActiveFilter] = useState<'all' | 'synced' | 'pending'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // RC Ledger Modal State (Accessible by Accountant & Admin)
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [selectedLedgerBill, setSelectedLedgerBill] = useState<TallyBillItem | null>(null);
  const [selectedLoanDetails, setSelectedLoanDetails] = useState<any>(null);

  const handleOpenLedger = async (bill: TallyBillItem) => {
    setSelectedLedgerBill(bill);
    setShowLedgerModal(true);
    if (bill.loanId) {
      try {
        const res = await fetch(
          `${API_URL}/accountant/payments/case-details/${bill.loanId}`,
          {
            headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` },
          }
        );
        if (res.ok) {
          const data = await res.json();
          setSelectedLoanDetails(data);
        }
      } catch (err) {
        console.error('Error fetching loan details for RC ledger:', err);
      }
    }
  };

  const loadData = async () => {
    try {
      setIsLoading(true);
      const res = await fetchTallyApprovedBills();
      if (res && res.success) {
        setBills(res.bills || []);
        setStats(res.stats || { total: 0, synced: 0, pending: 0, totalAmount: 0 });
      }
    } catch (err: any) {
      toast.error(formatTallyError(err.message || 'Failed to load Tally approved bills'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleConfirmDelete = async (bill: TallyBillItem) => {
    if (!deleteRemark.trim()) {
      setDeleteError('Remark is mandatory to delete this bill');
      return;
    }

    try {
      setIsSubmittingDelete(true);
      const res = await deleteTallyBill(bill.id, deleteRemark.trim());
      if (res && res.success) {
        toast.success(res.message || `Bill ${bill.billNumber || bill.requestId} cancelled in Remote Tally!`);
        setDeletingId(null);
        setDeleteRemark('');
        setDeleteError('');
        void loadData();
      } else {
        toast.error(res.message || 'Failed to delete bill');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error deleting bill');
    } finally {
      setIsSubmittingDelete(false);
    }
  };

  const handleSyncSingle = async (bill: TallyBillItem) => {
    try {
      setSyncingId(bill.id);
      const res = await syncTallyBill(bill.id);
      if (res.success) {
        toast.success(`Bill ${bill.billNumber || bill.requestId} synced to Tally!`);
        void loadData();
      } else {
        toast.error(formatTallyError(res.message || 'Failed to sync to Tally'));
      }
    } catch (err: any) {
      toast.error(formatTallyError(err.message || 'Error syncing bill to Tally'));
    } finally {
      setSyncingId(null);
    }
  };

  const handleSyncAllPending = async () => {
    try {
      setIsSyncingAll(true);
      const res = await syncAllPendingTally();
      if (res.success) {
        toast.success(res.message || 'Pending bills synced to Tally!');
        void loadData();
      } else {
        toast.error(formatTallyError(res.message || 'Failed to sync pending bills'));
      }
    } catch (err: any) {
      toast.error(formatTallyError(err.message || 'Error during batch Tally sync'));
    } finally {
      setIsSyncingAll(false);
    }
  };

  // 1. Day Book Bills Filter
  const dayBookBills = useMemo(() => {
    return bills.filter((b) => {
      const isCancelled = b.tallyStatus === 'CANCELLED' || b.status === 'cancelled';
      if (activeFilter === 'synced' && (!b.tallySynced && b.tallyStatus !== 'SYNCED' && !isCancelled)) {
        return false;
      }
      if (activeFilter === 'pending' && (b.tallySynced || b.tallyStatus === 'SYNCED' || isCancelled)) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchBill = b.billNumber?.toLowerCase().includes(q);
        const matchReq = b.requestId?.toLowerCase().includes(q);
        const matchCust = b.customerName?.toLowerCase().includes(q);
        const matchLoan = b.loanNumber?.toLowerCase().includes(q);
        const matchLender = b.lenderName?.toLowerCase().includes(q);
        const matchPayee = b.payeeName?.toLowerCase().includes(q);
        const matchUtr = b.utrReference?.toLowerCase().includes(q);
        return matchBill || matchReq || matchCust || matchLoan || matchLender || matchPayee || matchUtr;
      }

      return true;
    });
  }, [bills, activeFilter, searchQuery]);

  // 2. Plugin Payment Requests Filter
  const pluginBills = useMemo(() => {
    return bills.filter((b) => {
      const isPlugin =
        b.paymentMode === 'BANK_PLUGIN' ||
        b.status === 'completed' ||
        Boolean(b.utrReference) ||
        b.status === 'admin_approval' ||
        b.status === 'accountant_approval';

      if (!isPlugin) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchBill = b.billNumber?.toLowerCase().includes(q);
        const matchReq = b.requestId?.toLowerCase().includes(q);
        const matchCust = b.customerName?.toLowerCase().includes(q);
        const matchLoan = b.loanNumber?.toLowerCase().includes(q);
        const matchLender = b.lenderName?.toLowerCase().includes(q);
        const matchPayee = b.payeeName?.toLowerCase().includes(q);
        const matchUtr = b.utrReference?.toLowerCase().includes(q);
        return matchBill || matchReq || matchCust || matchLoan || matchLender || matchPayee || matchUtr;
      }

      return true;
    });
  }, [bills, searchQuery]);

  const pluginStats = useMemo(() => {
    const totalCount = pluginBills.length;
    const disbursedCount = pluginBills.filter((b) => b.status === 'completed' || Boolean(b.utrReference)).length;
    const totalAmount = pluginBills.reduce((acc, b) => acc + (b.amount || 0), 0);
    return { totalCount, disbursedCount, totalAmount };
  }, [pluginBills]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`Copied "${text}" to clipboard`);
  };

  return (
    <div className="space-y-3">
      {/* 1. Sleek Navigation Header: Inline Pill Tabs (No Outer Box) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
        <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100/90 p-1 border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveSubTab('day_book')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeSubTab === 'day_book'
                ? 'bg-[#0d7489] text-white shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Remote Tally Day Book</span>
            <span
              className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                activeSubTab === 'day_book' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {stats.synced}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('plugin_payments')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeSubTab === 'plugin_payments'
                ? 'bg-[#0d7489] text-white shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>Plugin Payment Requests</span>
            <span
              className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                activeSubTab === 'plugin_payments' ? 'bg-white/20 text-white' : 'bg-teal-100 text-[#0d7489]'
              }`}
            >
              {pluginBills.length}
            </span>
          </button>
        </div>

        {/* Live Context Label on Right */}
        <div className="hidden sm:flex items-center gap-2">
          {activeSubTab === 'day_book' ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-xs">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>{stats.synced} of {stats.total} Vouchers Verified in Day Book</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 text-[#0d7489] border border-teal-200 font-semibold text-xs">
              <Building2 className="w-3.5 h-3.5 text-[#0d7489]" />
              <span>YES Bank Corporate Gateway Active</span>
            </span>
          )}
        </div>
      </div>

      {/* 2. Unified Single Summary Strip (Replaces 3 Separate Boxes) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-3">
        {activeSubTab === 'day_book' ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 gap-2 sm:gap-0">
            {/* Metric 1 */}
            <div className="flex items-center gap-3 px-2">
              <div className="h-9 w-9 rounded-lg bg-teal-50 border border-teal-200 text-[#0d7489] flex items-center justify-center shrink-0">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  Accountant Approved
                </p>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xl font-bold text-slate-900 leading-none">{stats.total}</span>
                  <span className="text-[11px] text-slate-500">bills tracked</span>
                </div>
              </div>
            </div>

            {/* Metric 2 */}
            <div className="flex items-center gap-3 px-4 pt-2 sm:pt-0">
              <div className="h-9 w-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-medium text-emerald-700">
                    Synced into Tally
                  </p>
                  <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-100 px-1.5 py-0.2 rounded-full">
                    {stats.total > 0 ? Math.round((stats.synced / stats.total) * 100) : 0}% Done
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-xl font-bold text-emerald-600 leading-none">{stats.synced}</span>
                  <span className="text-[11px] text-slate-500">Day Book verified</span>
                </div>
              </div>
            </div>

            {/* Metric 3 */}
            <div className="flex items-center gap-3 px-4 pt-2 sm:pt-0">
              <div className="h-9 w-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-amber-700">
                  Pending to Tally
                </p>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xl font-bold text-amber-600 leading-none">{stats.pending}</span>
                  <span className="text-[11px] text-slate-500">awaiting dispatch</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Plugin Payments Summary Strip */
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 gap-2 sm:gap-0">
            {/* Metric 1 */}
            <div className="flex items-center gap-3 px-2">
              <div className="h-9 w-9 rounded-lg bg-teal-50 border border-teal-200 text-[#0d7489] flex items-center justify-center shrink-0">
                <CreditCard className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  Accepted for Plugin
                </p>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl font-bold text-slate-900 leading-none">{pluginStats.totalCount}</span>
                  <span className="text-xs font-semibold text-teal-800">
                    ₹{pluginStats.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 0 })}
                  </span>
                </div>
              </div>
            </div>

            {/* Metric 2 */}
            <div className="flex items-center gap-3 px-4 pt-2 sm:pt-0">
              <div className="h-9 w-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-emerald-700">
                  Submitted to Bank
                </p>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xl font-bold text-emerald-600 leading-none">{pluginStats.disbursedCount}</span>
                  <span className="text-[11px] text-slate-500">awaiting Bank OTP</span>
                </div>
              </div>
            </div>

            {/* Metric 3 */}
            <div className="flex items-center gap-3 px-4 pt-2 sm:pt-0">
              <div className="h-9 w-9 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                  Bank Plugin Gateway
                </p>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-sm font-bold text-slate-900">YES Bank Corporate</span>
                  <span className="text-[9.5px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                    Active
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Unified Table Container (Toolbar is Integrated as Table Header - No Multiple Boxes) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        {/* Integrated Header Toolbar */}
        <div className="px-3.5 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          {activeSubTab === 'day_book' ? (
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center bg-slate-200/70 p-0.5 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setActiveFilter('all')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                    activeFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All ({stats.total})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter('synced')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                    activeFilter === 'synced'
                      ? 'bg-white text-emerald-800 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                  <span>Synced ({stats.synced})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter('pending')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                    activeFilter === 'pending'
                      ? 'bg-white text-slate-800 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>Pending ({stats.pending})</span>
                </button>
              </div>

              <span className="text-[11px] text-slate-400 font-medium hidden md:inline ml-1">
                {dayBookBills.length} records
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-700">
                Plugin Payments Queue:
              </span>
              <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-teal-50 text-[#0d7489] border border-teal-200">
                {pluginBills.length} record(s)
              </span>
            </div>
          )}

          {/* Search & Actions */}
          <div className="flex items-center gap-2 flex-1 sm:flex-none justify-end">
            <div className="relative w-full sm:w-60">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search Bill, Request, Payee..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0d7489] transition font-medium"
              />
            </div>

            <button
              type="button"
              onClick={loadData}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition shrink-0 cursor-pointer"
              title="Refresh list"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {activeSubTab === 'day_book' && stats.pending > 0 && (
              <button
                type="button"
                onClick={handleSyncAllPending}
                disabled={isSyncingAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d7489] hover:bg-[#0b6375] text-white text-xs font-bold shadow-2xs transition shrink-0 disabled:opacity-50 cursor-pointer"
              >
                {isSyncingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Sync Pending ({stats.pending})</span>
              </button>
            )}
          </div>
        </div>

        {/* Table Content */}
        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-[#0d7489]" />
            <p className="text-xs font-semibold text-slate-600">Loading records...</p>
          </div>
        ) : activeSubTab === 'day_book' ? (
          /* TAB 1: REMOTE TALLY DAY BOOK TABLE */
          dayBookBills.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <FileText className="h-8 w-8 text-slate-300 mx-auto mb-1.5" />
              <p className="text-xs font-bold text-slate-700">No Day Book vouchers found</p>
              <p className="text-[11px] text-slate-400 mt-0.5 max-w-sm mx-auto">
                {searchQuery ? 'No vouchers match your current search query.' : 'Vouchers pushed to Remote Tally Prime will appear here.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-800">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3.5">Bill &amp; Request</th>
                    <th className="py-2.5 px-3.5">Customer &amp; Loan</th>
                    <th className="py-2.5 px-3.5 text-center">RC Ledger</th>
                    <th className="py-2.5 px-3.5">Payee / Purpose</th>
                    <th className="py-2.5 px-3.5 text-right">Amount</th>
                    <th className="py-2.5 px-3.5">Accountant Approval</th>
                    <th className="py-2.5 px-3.5 text-center">Tally Status</th>
                    <th className="py-2.5 px-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dayBookBills.map((b) => {
                    const isCancelled = b.tallyStatus === 'CANCELLED' || b.status === 'cancelled';
                    const isSynced = !isCancelled && (b.tallySynced || b.tallyStatus === 'SYNCED');
                    const isSyncing = syncingId === b.id;

                    return (
                      <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* Bill & Request */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {b.billNumber ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#0d7489] text-white font-bold text-[11px] shadow-2xs">
                                {b.billNumber}
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-medium">
                                Pending Bill
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-medium text-slate-600 mt-0.5">
                            {b.requestId}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {formatShortDate(b.createdAt)}
                          </p>
                        </td>

                        {/* Customer & Loan */}
                        <td className="py-2.5 px-3.5">
                          <p className="font-bold text-slate-900 text-xs">{b.customerName}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {b.loanNumber && (
                              <span className="text-[10.5px] font-medium text-slate-600">
                                {b.loanNumber}
                              </span>
                            )}
                            {b.lenderName && (
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9.5px] font-semibold bg-slate-100 text-slate-700">
                                {b.lenderName}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* RC Ledger Column */}
                        <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenLedger(b)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 hover:border-teal-300 text-slate-700 hover:text-[#0d7489] text-xs font-medium transition cursor-pointer shadow-2xs"
                            title="View Full RC Folio Ledger"
                          >
                            <BookOpen className="w-3.5 h-3.5 text-[#0d7489]" />
                            <span>RC Ledger</span>
                          </button>
                        </td>

                        {/* Payee / Purpose */}
                        <td className="py-2.5 px-3.5 max-w-[220px]">
                          <p className="font-semibold text-slate-900 text-xs truncate" title={b.payeeName || ''}>
                            {b.payeeName || b.customerName}
                          </p>
                          <div className="mt-0.5">
                            <span className="inline-flex items-center px-2 py-0.2 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              {b.purpose || b.txnType || 'Disbursement'}
                            </span>
                          </div>
                        </td>

                        {/* Amount */}
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <p className="font-bold text-slate-900 text-xs sm:text-sm">
                            {formatINR(b.amount)}
                          </p>
                        </td>

                        {/* Accountant Approval */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <p className="font-semibold text-slate-800 text-xs">
                            {b.accountantApprovedByName || 'Accountant User'}
                          </p>
                          {b.accountantApprovedAt && (
                            <p className="text-[10px] text-slate-500 mt-0.5 font-medium">
                              {formatShortDate(b.accountantApprovedAt)} {formatShortTime(b.accountantApprovedAt)}
                            </p>
                          )}
                          {b.accountantRemarks && (
                            <p className="text-[10px] text-teal-800 font-medium italic max-w-[140px] truncate mt-0.5" title={b.accountantRemarks}>
                              &ldquo;{b.accountantRemarks}&rdquo;
                            </p>
                          )}
                        </td>

                        {/* Tally Status */}
                        <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                          {isCancelled ? (
                            <div className="inline-flex flex-col items-center">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-[10.5px] font-bold">
                                <span>(cancelled)</span>
                              </span>
                              {b.vchNumber && (
                                <span className="text-[9.5px] font-medium text-slate-500 mt-0.5">
                                  VCH: {b.vchNumber}
                                </span>
                              )}
                            </div>
                          ) : isSynced ? (
                            <div className="inline-flex flex-col items-center">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10.5px] font-bold">
                                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                <span>Synced</span>
                              </span>
                              {b.vchNumber && (
                                <span className="text-[9.5px] font-medium text-slate-500 mt-0.5">
                                  VCH: {b.vchNumber}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="inline-flex flex-col items-center">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-[10.5px] font-bold">
                                <Clock className="h-3 w-3 text-slate-500" />
                                <span>Pending Sync</span>
                              </span>
                              <span className="text-[9.5px] text-slate-400 font-medium mt-0.5">
                                Ready for Tally
                              </span>
                            </div>
                          )}
                        </td>

                        {/* Action */}
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          {isCancelled ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200">
                              Cancelled in Tally
                            </span>
                          ) : deletingId === b.id ? (
                            <div className="flex flex-col items-end gap-1 min-w-[270px] animate-in fade-in duration-150">
                              <div className="flex items-center gap-1.5 w-full">
                                <input
                                  type="text"
                                  autoFocus
                                  value={deleteRemark}
                                  onChange={(e) => {
                                    setDeleteRemark(e.target.value);
                                    if (deleteError) setDeleteError('');
                                  }}
                                  placeholder="Enter remark (mandatory)..."
                                  className={`w-full text-xs px-2.5 py-1 rounded-md border ${
                                    deleteError
                                      ? 'border-rose-500 ring-1 ring-rose-500'
                                      : 'border-slate-300 focus:border-rose-500 focus:ring-1 focus:ring-rose-500'
                                  } bg-white text-slate-900 shadow-2xs`}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') void handleConfirmDelete(b);
                                    if (e.key === 'Escape') {
                                      setDeletingId(null);
                                      setDeleteRemark('');
                                      setDeleteError('');
                                    }
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDelete(b)}
                                  disabled={isSubmittingDelete}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer shrink-0"
                                >
                                  {isSubmittingDelete ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Check className="h-3 w-3" />
                                  )}
                                  <span>Confirm</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeletingId(null);
                                    setDeleteRemark('');
                                    setDeleteError('');
                                  }}
                                  disabled={isSubmittingDelete}
                                  className="inline-flex items-center p-1 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer shrink-0"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              {deleteError && (
                                <span className="text-[10px] text-rose-600 font-bold">{deleteError}</span>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSyncSingle(b)}
                                disabled={isSyncing}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition disabled:opacity-50 cursor-pointer"
                                title="Re-sync voucher to Remote Tally"
                              >
                                {isSyncing ? (
                                  <Loader2 className="h-3 w-3 animate-spin text-[#0d7489]" />
                                ) : (
                                  <RefreshCw className="h-3 w-3 text-slate-500" />
                                )}
                                <span>Re-sync</span>
                              </button>

                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeletingId(b.id);
                                    setDeleteRemark('');
                                    setDeleteError('');
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-200 bg-rose-50/50 hover:bg-rose-100/70 text-rose-700 text-xs font-semibold shadow-2xs transition cursor-pointer"
                                  title="Delete and cancel voucher in Remote Tally"
                                >
                                  <Trash2 className="h-3 w-3 text-rose-600" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : (
          /* TAB 2: PLUGIN PAYMENT REQUESTS TABLE */
          pluginBills.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <CreditCard className="h-8 w-8 text-slate-300 mx-auto mb-1.5" />
              <p className="text-xs font-bold text-slate-700">No Plugin Payment requests found</p>
              <p className="text-[11px] text-slate-400 mt-0.5 max-w-sm mx-auto">
                {searchQuery ? 'No plugin requests match your query.' : 'Requests accepted or disbursed via the Bank Plugin will appear here.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-800">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3.5">Request &amp; Bill</th>
                    <th className="py-2.5 px-3.5">Customer &amp; Loan</th>
                    <th className="py-2.5 px-3.5 text-center">RC Ledger</th>
                    <th className="py-2.5 px-3.5">Payee &amp; Beneficiary Bank</th>
                    <th className="py-2.5 px-3.5 text-right">Amount</th>
                    <th className="py-2.5 px-3.5">Accountant Verification</th>
                    <th className="py-2.5 px-3.5 text-center">Plugin Status</th>
                    <th className="py-2.5 px-3.5">UTR / Bank Ref</th>
                    <th className="py-2.5 px-3.5 text-right">Authorized By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pluginBills.map((b) => {
                    const isDisbursed = b.status === 'completed' || Boolean(b.utrReference);
                    const acctNo = b.accountNumber || '••••';

                    return (
                      <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* Request & Bill */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {b.billNumber ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#0d7489] text-white font-bold text-[11px] shadow-2xs">
                                {b.billNumber}
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-medium">
                                Direct
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-medium text-slate-700 mt-0.5">
                            {b.requestId}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {formatShortDate(b.createdAt)}
                          </p>
                        </td>

                        {/* Customer & Loan */}
                        <td className="py-2.5 px-3.5">
                          <p className="font-bold text-slate-900 text-xs">{b.customerName}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {b.loanNumber && (
                              <span className="text-[10.5px] font-medium text-slate-600">
                                {b.loanNumber}
                              </span>
                            )}
                            <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9.5px] font-semibold bg-indigo-50 border border-indigo-200 text-indigo-700">
                              {b.purpose || b.txnType || 'RC PAYMENT'}
                            </span>
                          </div>
                        </td>

                        {/* RC Ledger Column */}
                        <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenLedger(b)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 hover:border-teal-300 text-slate-700 hover:text-[#0d7489] text-xs font-medium transition cursor-pointer shadow-2xs"
                            title="View Full RC Folio Ledger"
                          >
                            <BookOpen className="w-3.5 h-3.5 text-[#0d7489]" />
                            <span>RC Ledger</span>
                          </button>
                        </td>

                        {/* Payee Details */}
                        <td className="py-2.5 px-3.5">
                          <p className="font-bold text-slate-900 text-xs">{b.payeeName || b.customerName}</p>
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            {b.bankName || 'Bank'} · A/C {acctNo.length > 4 ? `••${acctNo.slice(-4)}` : acctNo}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            IFSC: {b.ifscCode || '—'}
                          </div>
                        </td>

                        {/* Amount */}
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <p className="font-bold text-slate-900 text-xs sm:text-sm">
                            {formatINR(b.amount)}
                          </p>
                        </td>

                        {/* Accountant Verification */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <p className="font-semibold text-slate-800 text-xs">
                            {b.accountantApprovedByName || 'Accountant'}
                          </p>
                          {b.accountantApprovedAt && (
                            <p className="text-[10px] text-slate-500 mt-0.5 font-medium">
                              {formatShortDate(b.accountantApprovedAt)}
                            </p>
                          )}
                          {b.accountantRemarks && (
                            <p className="text-[10px] text-teal-800 italic max-w-[130px] truncate mt-0.5" title={b.accountantRemarks}>
                              &ldquo;{b.accountantRemarks}&rdquo;
                            </p>
                          )}
                        </td>

                        {/* Plugin Status */}
                        <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                          {b.utrReference ? (
                            <div className="inline-flex flex-col items-center">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10.5px] font-bold shadow-2xs">
                                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                <span>Disbursed via Plugin</span>
                              </span>
                              <span className="text-[9.5px] text-slate-400 font-medium mt-0.5">
                                UTR Confirmed
                              </span>
                            </div>
                          ) : b.status === 'completed' ? (
                            <div className="inline-flex flex-col items-center">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-300 text-teal-800 text-[10.5px] font-bold shadow-2xs">
                                <Send className="h-3 w-3 text-[#0d7489]" />
                                <span>Submitted to Bank</span>
                              </span>
                              <span className="text-[9.5px] text-amber-700 font-medium mt-0.5">
                                Awaiting Bank OTP
                              </span>
                            </div>
                          ) : (
                            <div className="inline-flex flex-col items-center">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-50 border border-slate-300 text-slate-700 text-[10.5px] font-bold shadow-2xs">
                                <Clock className="h-3 w-3 text-slate-500" />
                                <span>Accepted for Plugin</span>
                              </span>
                              <span className="text-[9.5px] text-slate-400 font-medium mt-0.5">
                                Ready for Handshake
                              </span>
                            </div>
                          )}
                        </td>

                        {/* UTR / Bank Reference */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          {b.utrReference ? (
                            <div className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md text-[11px] font-semibold text-slate-800">
                              <span>{b.utrReference}</span>
                              <button
                                type="button"
                                onClick={() => copyToClipboard(b.utrReference!)}
                                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                                title="Copy UTR"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-medium text-slate-400 italic">
                              — (Awaiting Bank OTP)
                            </span>
                          )}
                        </td>

                        {/* Authorized By */}
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <p className="font-semibold text-slate-800 text-xs">
                            {b.adminApprovedByName || b.accountantApprovedByName || 'Admin'}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            {b.adminApprovedAt ? formatShortDate(b.adminApprovedAt) : formatShortDate(b.accountantApprovedAt)}
                          </p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {/* RC Folio Ledger Detail Modal */}
      {showLedgerModal && selectedLedgerBill && (
        <LedgerDetailModal
          isOpen={showLedgerModal}
          onClose={() => {
            setShowLedgerModal(false);
            setSelectedLedgerBill(null);
            setSelectedLoanDetails(null);
          }}
          loanDetails={selectedLoanDetails}
          viewingLedger={{
            id: selectedLedgerBill.id,
            bill_number: selectedLedgerBill.billNumber,
            loan_id: selectedLedgerBill.loanId,
            loan_number: selectedLedgerBill.loanNumber,
            customer_name: selectedLedgerBill.customerName,
            payee_name: selectedLedgerBill.payeeName,
            amount: selectedLedgerBill.amount,
            payout_amount: selectedLedgerBill.amount,
            purpose: selectedLedgerBill.purpose,
            txn_type: selectedLedgerBill.txnType,
            account_number: selectedLedgerBill.accountNumber,
            ifsc_code: selectedLedgerBill.ifscCode,
            utr_reference: selectedLedgerBill.utrReference,
            status: selectedLedgerBill.status,
            created_at: selectedLedgerBill.createdAt,
            accountant_remarks: selectedLedgerBill.accountantRemarks,
            tally_synced: selectedLedgerBill.tallySynced,
            vch_number: selectedLedgerBill.vchNumber,
          }}
          userRole="accountant"
        />
      )}
    </div>
  );
}
