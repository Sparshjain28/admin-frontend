import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRightLeft,
  CheckCircle2,
  ExternalLink,
  FileUp,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { openProtectedUpload } from '@/lib/protectedUpload';
import { useAuth } from '@/contexts/AuthContext';
import {
  adminVerifyBankFolio,
  fetchBankInflowFolios,
  fetchTallyStatus,
  formatDayMonth,
  formatINR,
  formatShortDate,
  formatShortTime,
  reverseBankFolio,
} from './api';
import type { BankInflowFolio, BankInflowResponse, TallyStatusInfo } from './types';
import NewFolioBankCreditModal from './NewFolioBankCreditModal';
import ImportBankStatementModal from './ImportBankStatementModal';
import { TallyCloudConnectionModal } from '../accountant/TallyCloudConnectionModal';

type FilterTab = 'unmapped' | 'partly_mapped' | 'awaiting_admin' | 'mapped' | 'reversed' | 'all';
type AgingBucket = 'all' | '0_3' | '4_7' | 'over_7';

interface BankInflowFoliosViewProps {
  onGoToMapping?: (billNumber?: string) => void;
  onDataChanged?: () => void;
}

export default function BankInflowFoliosView({
  onGoToMapping,
  onDataChanged,
}: BankInflowFoliosViewProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const userRole = String(user?.role || '').toLowerCase();
  const isAdmin = userRole === 'admin' || userRole === 'super_admin';

  const [data, setData] = useState<BankInflowResponse | null>(null);
  const [tally, setTally] = useState<TallyStatusInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshingTally, setRefreshingTally] = useState(false);
  const [isTallyModalOpen, setIsTallyModalOpen] = useState(false);

  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');
  const [agingBucket, setAgingBucket] = useState<AgingBucket>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [showNewFolioModal, setShowNewFolioModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  // Reverse dialog state
  const [reverseTarget, setReverseTarget] = useState<BankInflowFolio | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reversing, setReversing] = useState(false);

  // Admin verify dialog state
  const [verifyTarget, setVerifyTarget] = useState<{
    folio: BankInflowFolio;
    action: 'approve' | 'reject';
  } | null>(null);
  const [verifyRemarks, setVerifyRemarks] = useState('');
  const [verifying, setVerifying] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const inflow = await fetchBankInflowFolios();
      setData(inflow);
    } catch (err) {
      const msg = (err as Error).message || 'Failed to load Bank Inflow & Bills';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTally = useCallback(async () => {
    setRefreshingTally(true);
    try {
      const st = await fetchTallyStatus();
      setTally(st);
    } catch {
      setTally({ tallyConnected: false, reason: 'Offline' });
    } finally {
      setRefreshingTally(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    void loadTally();
  }, [loadData, loadTally]);

  const handleRefreshAll = async () => {
    await Promise.all([loadData(), loadTally()]);
    onDataChanged?.();
  };

  const filteredFolios = useMemo(() => {
    if (!data?.folios) return [];
    const q = searchQuery.trim().toLowerCase();

    return data.folios.filter((f) => {
      if (activeFilter !== 'all') {
        if (activeFilter === 'unmapped' && !( !f.isReversed && f.unmappedAmount > 0.01 && f.mappedAmount <= 0.01 )) {
          return false;
        }
        if (activeFilter === 'partly_mapped' && f.statusKey !== 'partly_mapped') return false;
        if (activeFilter === 'awaiting_admin' && !f.isAwaitingAdmin) return false;
        if (activeFilter === 'mapped' && f.statusKey !== 'mapped') return false;
        if (activeFilter === 'reversed' && !f.isReversed) return false;
      }

      if (agingBucket !== 'all') {
        if (f.isReversed || f.unmappedAmount <= 0.01 || f.agingDays == null) return false;
        if (agingBucket === '0_3' && f.agingDays > 3) return false;
        if (agingBucket === '4_7' && (f.agingDays < 4 || f.agingDays > 7)) return false;
        if (agingBucket === 'over_7' && f.agingDays <= 7) return false;
      }

      if (!q) return true;
      return (
        String(f.billNumber || '').toLowerCase().includes(q) ||
        String(f.utrReference || '').toLowerCase().includes(q) ||
        String(f.lenderName || '').toLowerCase().includes(q) ||
        String(f.remitterName || '').toLowerCase().includes(q) ||
        String(f.receivingAccount || '').toLowerCase().includes(q) ||
        String(f.mappedCustomerName || '').toLowerCase().includes(q)
      );
    });
  }, [data, activeFilter, agingBucket, searchQuery]);

  const handleReverseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    if (!reverseReason.trim()) {
      toast.error('Please enter a mandatory reversal reason');
      return;
    }
    setReversing(true);
    try {
      const res = await reverseBankFolio(reverseTarget.id, reverseReason.trim());
      toast.success(res.message);
      setReverseTarget(null);
      setReverseReason('');
      await handleRefreshAll();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to reverse bill');
    } finally {
      setReversing(false);
    }
  };

  const handleAdminVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTarget) return;
    if (verifyTarget.action === 'reject' && !verifyRemarks.trim()) {
      toast.error('Please enter a rejection / reversal reason');
      return;
    }
    setVerifying(true);
    try {
      const res = await adminVerifyBankFolio(
        verifyTarget.folio.id,
        verifyTarget.action,
        verifyRemarks.trim()
      );
      toast.success(res.message);
      setVerifyTarget(null);
      setVerifyRemarks('');
      await handleRefreshAll();
    } catch (err) {
      toast.error((err as Error).message || 'Verification action failed');
    } finally {
      setVerifying(false);
    }
  };

  const counts = data?.counts || {
    unmapped: 0,
    partly_mapped: 0,
    awaiting_admin: 0,
    mapped: 0,
    reversed: 0,
    all: 0,
  };

  const kpi = data?.kpi || {
    suspense0to3Amount: 0,
    suspense0to3Count: 0,
    suspense4to7Amount: 0,
    suspense4to7Count: 0,
    suspenseOver7Amount: 0,
    suspenseOver7Count: 0,
    awaitingAdminAmount: 0,
    awaitingAdminCount: 0,
  };

  const lastSyncedTime = formatShortTime(
    tally?.productSyncDetails?.lastSyncedAt || data?.lastSyncedAt
  );

  const filterChips: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: 'unmapped', label: 'Unmapped', count: counts.unmapped },
    { id: 'partly_mapped', label: 'Partly mapped', count: counts.partly_mapped },
    { id: 'awaiting_admin', label: 'Awaiting Admin verify', count: counts.awaiting_admin },
    { id: 'mapped', label: 'Mapped', count: counts.mapped },
    { id: 'all', label: 'All bills', count: counts.all },
    ...(counts.reversed > 0
      ? [{ id: 'reversed' as FilterTab, label: 'Reversed', count: counts.reversed }]
      : []),
  ];

  return (
    <div className="space-y-3">
      {/* Header Row */}
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-base font-bold tracking-tight text-slate-900">
            Bank Inflow &amp; Bills
          </h1>
          <p className="text-[11px] text-slate-500">
            Every bank credit becomes a bill first — even before Ops marks the lead disbursed. No deletes: wrong entries are reversed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsTallyModalOpen(true)}
            title="Configure Remote Tally Connection & Cloudflare Tunnel"
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer hover:shadow-xs ${
              tally?.tallyConnected
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                tally?.tallyConnected ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            {tally?.tallyConnected
              ? `Tally Prime connected${lastSyncedTime ? ` · synced ${lastSyncedTime}` : ''}`
              : `Tally Prime offline (Configure)`}
            {refreshingTally && <Loader2 className="h-3 w-3 animate-spin" />}
          </button>

          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <FileUp className="h-3.5 w-3.5 text-slate-500" />
            Import bank statement
          </button>

          <button
            type="button"
            onClick={() => setShowNewFolioModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d7489] px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#0b6173]"
          >
            <Plus className="h-3.5 w-3.5" />
            New bill
          </button>
        </div>
      </div>

      {/* Filter Pills + Search */}
      <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterChips.map((chip) => {
            const active = activeFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setActiveFilter(chip.id);
                  setAgingBucket('all');
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                  active
                    ? 'border-[#0d7489] bg-[#0d7489] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>{chip.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-full md:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search bill, UTR, lender, remitter…"
              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#0d7489]"
            />
          </div>
          <button
            type="button"
            onClick={handleRefreshAll}
            title="Refresh list"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 4 Aging / Suspense KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setActiveFilter('all');
            setAgingBucket((b) => (b === '0_3' ? 'all' : '0_3'));
          }}
          className={`rounded-xl border bg-white p-4 text-left transition ${
            agingBucket === '0_3'
              ? 'border-slate-500 ring-2 ring-slate-200'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-medium text-slate-600">Suspense · 0–3 days</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            {formatINR(kpi.suspense0to3Amount)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {kpi.suspense0to3Count} {kpi.suspense0to3Count === 1 ? 'bill' : 'bills'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter('all');
            setAgingBucket((b) => (b === '4_7' ? 'all' : '4_7'));
          }}
          className={`rounded-xl border bg-white p-4 text-left transition ${
            agingBucket === '4_7'
              ? 'border-amber-500 ring-2 ring-amber-200'
              : 'border-amber-300 hover:border-amber-400'
          }`}
        >
          <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Suspense · 4–7 days
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-amber-700">
            {formatINR(kpi.suspense4to7Amount)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {kpi.suspense4to7Count} {kpi.suspense4to7Count === 1 ? 'bill' : 'bills'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter('all');
            setAgingBucket((b) => (b === 'over_7' ? 'all' : 'over_7'));
          }}
          className={`rounded-xl border bg-white p-4 text-left transition ${
            agingBucket === 'over_7'
              ? 'border-rose-500 ring-2 ring-rose-200'
              : 'border-rose-300 hover:border-rose-400'
          }`}
        >
          <p className="flex items-center gap-1.5 text-xs font-medium text-rose-700">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
            Suspense · &gt; 7 days
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-rose-700">
            {formatINR(kpi.suspenseOver7Amount)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {kpi.suspenseOver7Count} {kpi.suspenseOver7Count === 1 ? 'bill' : 'bills'} · escalated to Admin daily
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setAgingBucket('all');
            setActiveFilter((t) => (t === 'awaiting_admin' ? 'all' : 'awaiting_admin'));
          }}
          className={`rounded-xl border bg-white p-4 text-left transition ${
            activeFilter === 'awaiting_admin'
              ? 'border-[#0d7489] ring-2 ring-teal-200'
              : 'border-teal-400 hover:border-[#0d7489]'
          }`}
        >
          <p className="flex items-center gap-1.5 text-xs font-medium text-[#0d7489]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0d7489]" />
            Awaiting Admin verify
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            {formatINR(kpi.awaitingAdminAmount)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {kpi.awaitingAdminCount} new {kpi.awaitingAdminCount === 1 ? 'bill' : 'bills'}
          </p>
        </button>
      </div>

      {/* Main Bank Folios Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1020px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[10px] font-semibold tracking-wider uppercase text-slate-500">
                <th className="px-4 py-3">Credit Date</th>
                <th className="px-3 py-3">Bill</th>
                <th className="px-3 py-3">Bank UTR</th>
                <th className="px-3 py-3">Lender · Remitter</th>
                <th className="px-3 py-3">Receiving A/c</th>
                <th className="px-3 py-3 text-right">Credit</th>
                <th className="px-3 py-3 text-right">Mapped</th>
                <th className="px-3 py-3 text-right">Unmapped</th>
                <th className="px-3 py-3 text-center">Aging</th>
                <th className="px-4 py-3">Status / Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-slate-500">
                    <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#0d7489]" />
                    Loading bank inflow bills…
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-rose-600">
                    <p className="font-semibold">{loadError}</p>
                    <button
                      type="button"
                      onClick={() => void handleRefreshAll()}
                      className="mt-2 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : filteredFolios.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-slate-500">
                    No bank bills match the current filter. Click{' '}
                    <button
                      type="button"
                      onClick={() => setShowNewFolioModal(true)}
                      className="font-semibold text-[#0d7489] underline"
                    >
                      + New bill
                    </button>{' '}
                    to log a bank credit.
                  </td>
                </tr>
              ) : (
                filteredFolios.map((f) => {
                  const isMappedRow = f.statusKey === 'mapped';
                  const rowBg = f.isReversed
                    ? 'bg-slate-50/70 opacity-75'
                    : isMappedRow
                      ? 'bg-emerald-50/45'
                      : 'bg-white hover:bg-slate-50/70';

                  const agingClass =
                    f.agingDays == null
                      ? 'text-slate-400'
                      : f.agingDays > 7
                        ? 'font-semibold text-rose-600'
                        : f.agingDays >= 4
                          ? 'font-semibold text-amber-600'
                          : 'font-medium text-slate-600';

                  return (
                    <tr key={f.id} className={`${rowBg} transition-colors`}>
                      <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-800">
                        {formatShortDate(f.creditDate)}
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap font-semibold text-slate-900">
                        {f.billNumber}
                        {f.statementDocPath && (
                          <button
                            type="button"
                            onClick={() => {
                              void openProtectedUpload(f.statementDocPath!).catch(() =>
                                toast.error('Failed to open bank statement proof')
                              );
                            }}
                            title={f.statementDocName || 'View bank statement proof'}
                            className="ml-1.5 inline-flex align-middle text-[#0d7489] hover:text-[#0b6173]"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        )}
                      </td>

                      <td className="px-3 py-3 font-mono text-[11px] text-slate-700">
                        {f.utrReference || <span className="text-slate-400">—</span>}
                      </td>

                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-900">
                          {f.lenderName}
                          {f.isBulk && !f.lenderName.toLowerCase().includes('bulk') && (
                            <span className="ml-1 text-slate-500">· bulk</span>
                          )}
                        </div>
                        {f.remitterName && (
                          <div className="text-[11px] uppercase tracking-wide text-slate-400">
                            {f.remitterName}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 whitespace-nowrap text-slate-700">
                        {f.receivingAccount}
                      </td>

                      <td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-900">
                        {formatINR(f.creditAmount)}
                      </td>

                      <td className="px-3 py-3 text-right font-medium tabular-nums text-slate-700">
                        {formatINR(f.mappedAmount)}
                      </td>

                      <td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-900">
                        {formatINR(f.unmappedAmount)}
                      </td>

                      <td className={`px-3 py-3 text-center whitespace-nowrap ${agingClass}`}>
                        {f.agingDays == null ? '—' : `${f.agingDays} d`}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            {f.isReversed ? (
                              <>
                                <span className="inline-flex rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 line-through">
                                  Reversed
                                </span>
                                {f.reversalReason && (
                                  <div
                                    title={f.reversalReason}
                                    className="mt-0.5 max-w-[160px] truncate text-[11px] text-slate-500"
                                  >
                                    {f.reversalReason}
                                  </div>
                                )}
                              </>
                            ) : f.isAwaitingAdmin ? (
                              <>
                                <span className="inline-flex rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-[#0d7489] ring-1 ring-teal-200">
                                  Admin verify
                                </span>
                                <div className="mt-0.5 text-[11px] text-slate-400">
                                  by{' '}
                                  {f.createdById === user?.id
                                    ? 'you'
                                    : f.createdByName || 'Accountant'}
                                  {f.createdAt ? ` · ${formatShortTime(f.createdAt)}` : ''}
                                </div>
                              </>
                            ) : f.statusKey === 'mapped' ? (
                              <>
                                <span className="inline-flex rounded-full bg-emerald-100/90 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                  Mapped
                                </span>
                                <div className="mt-0.5 text-[11px] text-slate-500">
                                  {f.mappedLoanId ? `#${f.mappedLoanId}` : ''}
                                  {f.mappedAt ? ` · ${formatDayMonth(f.mappedAt)}` : ''}
                                  {f.leadsCount > 1 ? ` (${f.leadsCount} leads)` : ''}
                                </div>
                              </>
                            ) : f.statusKey === 'partly_mapped' ? (
                              <>
                                <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                  Partly mapped
                                </span>
                                <div className="mt-0.5 text-[11px] text-slate-500">
                                  {f.leadsCount} {f.leadsCount === 1 ? 'lead' : 'leads'}
                                </div>
                              </>
                            ) : (
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  (f.agingDays || 0) > 7
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                Unmapped
                              </span>
                            )}
                          </div>

                          {/* Row contextual actions */}
                          {!f.isReversed && (
                            <div className="flex shrink-0 items-center gap-1">
                              {f.isAwaitingAdmin && isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setVerifyTarget({ folio: f, action: 'approve' })
                                    }
                                    title="Verify & activate bill"
                                    className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                  >
                                    <ShieldCheck className="h-3 w-3" />
                                    Verify
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setVerifyTarget({ folio: f, action: 'reject' })
                                    }
                                    title="Reject / Reverse"
                                    className="rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}

                              {f.unmappedAmount > 0.01 &&
                                onGoToMapping && (
                                  <button
                                    type="button"
                                    onClick={() => onGoToMapping(f.billNumber)}
                                    title="Go to Bill Mapping"
                                    className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50/70 px-2 py-1 text-[11px] font-medium text-[#0d7489] hover:bg-teal-100/70"
                                  >
                                    <ArrowRightLeft className="h-3 w-3" />
                                    Map
                                  </button>
                                )}

                              {f.mappedLoanId && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigate(`/loans/${f.mappedLoanId}/payments`)
                                  }
                                  title={`Open Loan #${f.mappedLoanId} RC Ledger`}
                                  className="rounded-md border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-semibold text-[#0d7489] hover:bg-teal-100 transition-colors"
                                >
                                  RC Ledger
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setReverseTarget(f)}
                                title="Reverse entry (keeps audit trail)"
                                className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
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

      {/* Bottom RULES Callout Banner */}
      <div className="flex flex-col gap-1.5 rounded-xl border border-teal-200/80 bg-teal-50/55 px-4 py-3 text-xs text-slate-700 sm:flex-row sm:items-center sm:gap-3">
        <span className="shrink-0 font-bold tracking-wider text-[#0d7489]">RULES</span>
        <p>
          A bank UTR can exist on only one bill. Bulk lender credits (Hero, Tata) are split across leads in Bill Mapping; the remainder stays here. &ldquo;Delete&rdquo; is replaced by &ldquo;Reverse&rdquo;, which posts a journal entry and keeps the original.
        </p>
      </div>

      {/* Modals */}
      <NewFolioBankCreditModal
        open={showNewFolioModal}
        onClose={() => setShowNewFolioModal(false)}
        bankAccounts={data?.bankAccounts || ['Yes Bank']}
        onCreated={handleRefreshAll}
      />

      <ImportBankStatementModal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        bankAccounts={data?.bankAccounts || ['Yes Bank']}
        onImported={handleRefreshAll}
      />

      {/* Reverse Entry Modal (No Deletes) */}
      {reverseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Reverse bill {reverseTarget.billNumber}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  No deletes: wrong entries are reversed with an audit journal entry.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReverseTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleReverseSubmit} className="space-y-4 px-5 py-4">
              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                <div>
                  <span className="font-medium">Lender:</span> {reverseTarget.lenderName}
                </div>
                <div>
                  <span className="font-medium">UTR:</span>{' '}
                  <span className="font-mono">{reverseTarget.utrReference || '—'}</span>
                </div>
                <div>
                  <span className="font-medium">Credit:</span> {formatINR(reverseTarget.creditAmount)}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-800">
                  Reason for reversal <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={reverseReason}
                  onChange={(e) => setReverseReason(e.target.value)}
                  placeholder="e.g. Wrong receiving bank account / wrong amount entered"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-rose-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReverseTarget(null)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reversing}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {reversing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Confirm reverse entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Verify / Reject Modal */}
      {verifyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {verifyTarget.action === 'approve'
                    ? `Verify bill ${verifyTarget.folio.billNumber}`
                    : `Reject & reverse ${verifyTarget.folio.billNumber}`}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {verifyTarget.action === 'approve'
                    ? `Confirms bank receipt (${verifyTarget.folio.receivingAccount}) against statement & activates for mapping.`
                    : 'Rejects unverified bill and reverses it with an audit note.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVerifyTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAdminVerifySubmit} className="space-y-4 px-5 py-4">
              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 space-y-0.5">
                <div>
                  <span className="font-medium">Credit Amount:</span>{' '}
                  {formatINR(verifyTarget.folio.creditAmount)}
                </div>
                <div>
                  <span className="font-medium">UTR:</span>{' '}
                  <span className="font-mono">{verifyTarget.folio.utrReference || '—'}</span>
                </div>
                <div>
                  <span className="font-medium">Lender:</span> {verifyTarget.folio.lenderName}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-800">
                  Admin remarks {verifyTarget.action === 'reject' && <span className="text-rose-500">*</span>}
                </label>
                <textarea
                  rows={2}
                  required={verifyTarget.action === 'reject'}
                  value={verifyRemarks}
                  onChange={(e) => setVerifyRemarks(e.target.value)}
                  placeholder={
                    verifyTarget.action === 'approve'
                      ? 'Matched with bank statement line'
                      : 'Reason for rejection / reversal'
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#0d7489]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setVerifyTarget(null)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={verifying}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                    verifyTarget.action === 'approve'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {verifying ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  {verifyTarget.action === 'approve' ? 'Verify & activate' : 'Confirm reject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Tally Cloud Connection Modal */}
      <TallyCloudConnectionModal
        isOpen={isTallyModalOpen}
        onClose={() => setIsTallyModalOpen(false)}
        onConnectionSuccess={() => {
          loadTally();
          loadData();
        }}
      />
    </div>
  );
}

