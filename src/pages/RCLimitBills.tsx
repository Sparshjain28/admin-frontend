import { useCallback, useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, GitCompareArrows, Receipt, CheckSquare, Layers, Power, CreditCard } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import AccountPayments from '@/pages/AccountPayments';
import PaymentsHub from '@/components/accountant/PaymentsHub';
import { TallyCloudConnectionModal } from '@/components/accountant/TallyCloudConnectionModal';
import BankInflowFoliosView from '@/components/rc-bills/BankInflowFoliosView';
import BillMappingWorkbench from '@/components/rc-bills/BillMappingWorkbench';
import TallyBillsWorkbench from '@/components/rc-bills/TallyBillsWorkbench';
import SmApprovalsInbox from '@/pages/sm/SmApprovalsInbox';
import AdminReleaseDesk from '@/components/admin/AdminReleaseDesk';
import PaymentBatchesWorkbench from '@/components/admin/PaymentBatchesWorkbench';
import PluginPaymentWorkbench from '@/components/admin/PluginPaymentWorkbench';
import {
  fetchBankInflowFolios,
  fetchBillMappingWorkbench,
  toggleTallyConnection,
} from '@/components/rc-bills/api';

type BillsSectionTab = 'payments' | 'release_desk' | 'batches' | 'inflow' | 'mapping' | 'tally_bills' | 'plugin_payment';

export default function RCLimitBills() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const role = String(user?.role || '').toLowerCase();
  const isSalesManager =
    role === 'sales_manager' ||
    role === 'senior_sales_manager' ||
    role.includes('sales_manager');
  const isAdmin = role === 'admin' || role === 'super_admin' || role.includes('admin');
  const isAccountant = role === 'accountant' || role.includes('accountant');
  const isFinanceDeskRole = isAccountant || isAdmin;

  const paramTab = searchParams.get('tab') as BillsSectionTab | null;
  const initialTab: BillsSectionTab =
    paramTab === 'tally_bills'
      ? 'tally_bills'
      : paramTab === 'plugin_payment'
      ? 'plugin_payment'
      : isAdmin
      ? (paramTab === 'batches' ? paramTab : 'release_desk')
      : (paramTab === 'inflow' || paramTab === 'mapping' ? paramTab : 'payments');

  const [activeTab, setActiveTab] = useState<BillsSectionTab>(initialTab);
  const [mappingBillFilter, setMappingBillFilter] = useState('');
  const [badges, setBadges] = useState({ inflowSuspense: 0, mappingPending: 0 });
  const [isTallyModalOpen, setIsTallyModalOpen] = useState(false);
  const [isTogglingTally, setIsTogglingTally] = useState(false);

  // Live Tally connection status query
  const { data: tallyStatus, refetch: refetchTallyStatus } = useQuery({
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

  const handleToggleTallyConnection = async () => {
    if (!isAdmin || isTogglingTally) return;
    const currentStopped = Boolean(tallyStatus?.isStopped);
    const willStop = !currentStopped;
    setIsTogglingTally(true);
    try {
      const res = await toggleTallyConnection(willStop);
      if (res.success) {
        await refetchTallyStatus();
        if (res.isStopped) {
          toast.warning('Tally connection stopped by Admin');
        } else {
          toast.success('Tally connection resumed successfully');
        }
      } else {
        toast.error(res.message || 'Failed to update Tally connection');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error toggling Tally connection');
    } finally {
      setIsTogglingTally(false);
    }
  };

  // Admin release ready count query
  const { data: rawAdminPayments = [] } = useQuery({
    queryKey: ['admin-release-ready-count'],
    queryFn: async () => {
      if (!isAdmin) return [];
      try {
        const res = await api.get('/accountant/payments?status=all');
        return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    enabled: isAdmin,
    refetchInterval: 15000,
  });

  const adminReadyCount = useMemo(() => {
    if (!Array.isArray(rawAdminPayments)) return 0;
    return rawAdminPayments.filter(
      (p: any) => p.status === 'accountant_approval' || p.status === 'admin_approval'
    ).length;
  }, [rawAdminPayments]);

  const adminBatchesCount = useMemo(() => {
    if (!Array.isArray(rawAdminPayments)) return 0;
    return rawAdminPayments.filter((p: any) => p.status === 'completed').length;
  }, [rawAdminPayments]);

  const lastSyncTimeFormatted = useMemo(() => {
    const rawDate = tallyStatus?.lastSyncedAt || tallyStatus?.syncOverview?.lastSyncedAt;
    if (!rawDate) return '';
    try {
      const d = new Date(rawDate);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }, [tallyStatus?.lastSyncedAt, tallyStatus?.syncOverview?.lastSyncedAt]);

  const refreshBadges = useCallback(async () => {
    if (!isAccountant) return;
    try {
      const [inflowRes, mappingRes] = await Promise.all([
        fetchBankInflowFolios(),
        fetchBillMappingWorkbench(),
      ]);
      setBadges({
        inflowSuspense:
          (inflowRes.counts?.unmapped || 0) +
          (inflowRes.counts?.partly_mapped || 0),
        mappingPending: mappingRes.counts?.pending || 0,
      });
    } catch {
      // Badge count is non-blocking
    }
  }, [isAccountant]);

  useEffect(() => {
    void refreshBadges();
  }, [refreshBadges]);

  useEffect(() => {
    if (paramTab) {
      if (paramTab === 'tally_bills') {
        setActiveTab('tally_bills');
      } else if (paramTab === 'plugin_payment' && isAdmin) {
        setActiveTab('plugin_payment');
      } else if (isAdmin && (paramTab === 'release_desk' || paramTab === 'batches')) {
        setActiveTab(paramTab);
      } else if (!isAdmin && (paramTab === 'payments' || paramTab === 'inflow' || paramTab === 'mapping')) {
        setActiveTab(paramTab);
      }
    }
  }, [paramTab, isAdmin]);

  // Exclusive for Sales Manager dashboard: Show Approvals Inbox under RC Limits -> Bills
  if (isSalesManager) {
    return <SmApprovalsInbox />;
  }

  // For non-finance desk roles (e.g. DSA, Executive), show AccountPayments
  if (!isFinanceDeskRole) {
    return <AccountPayments />;
  }

  const switchTab = (next: BillsSectionTab, billSearch = '') => {
    setActiveTab(next);
    setMappingBillFilter(billSearch);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    setSearchParams(nextParams, { replace: true });
  };

  return (
    <div className="-mt-2 sm:-mt-4 space-y-3">
      {/* Top Sub-Navigation inside RC Limits -> Bills */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/75 p-1">
          {/* Admin Specific Tabs (Release Desk & Payment Batches) */}
          {isAdmin ? (
            <>
              <button
                type="button"
                onClick={() => switchTab('release_desk')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'release_desk' || activeTab === 'payments'
                    ? 'bg-[#0d7489] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <Receipt className="h-3.5 w-3.5" />
                <span>Release Desk</span>
                {adminReadyCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      activeTab === 'release_desk' || activeTab === 'payments'
                        ? 'bg-white/20 text-white'
                        : 'bg-teal-100 text-[#0d7489]'
                    }`}
                  >
                    {adminReadyCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => switchTab('batches')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'batches'
                    ? 'bg-[#0d7489] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <CheckSquare className="h-3.5 w-3.5" />
                <span>Payment Batches &amp; UTR</span>
                {adminBatchesCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      activeTab === 'batches' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {adminBatchesCount}
                  </span>
                )}
              </button>
            </>
          ) : (
            /* Accountant Tabs (Payments Hub, Bank Inflow & Bills, Bill Mapping) */
            <>
              <button
                type="button"
                onClick={() => switchTab('payments')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'payments'
                    ? 'bg-[#0d7489] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <Receipt className="h-3.5 w-3.5" />
                <span>Payments Hub</span>
              </button>

              <button
                type="button"
                onClick={() => switchTab('inflow')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'inflow'
                    ? 'bg-[#0d7489] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Bank Inflow &amp; Bills</span>
                {badges.inflowSuspense > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      activeTab === 'inflow'
                        ? 'bg-white/20 text-white'
                        : 'bg-teal-100 text-[#0d7489]'
                    }`}
                  >
                    {badges.inflowSuspense}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => switchTab('mapping')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'mapping'
                    ? 'bg-[#0d7489] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <GitCompareArrows className="h-3.5 w-3.5" />
                <span>Bill Mapping</span>
                {badges.mappingPending > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      activeTab === 'mapping'
                        ? 'bg-white/20 text-white'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {badges.mappingPending}
                  </span>
                )}
              </button>
            </>
          )}

          {/* Tally Bills Tab (Available for both Admin and Accountant) */}
          <button
            type="button"
            onClick={() => switchTab('tally_bills')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === 'tally_bills'
                ? 'bg-[#0d7489] text-white shadow-xs'
                : 'text-slate-600 hover:bg-white hover:text-slate-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Tally Bills</span>
          </button>

          {/* Plugin Payment Tab (Admin Only - Added right next to Tally Bills) */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => switchTab('plugin_payment')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'plugin_payment'
                  ? 'bg-[#0d7489] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span>Plugin Payment</span>
              {adminReadyCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    activeTab === 'plugin_payment'
                      ? 'bg-white/20 text-white'
                      : 'bg-teal-100 text-[#0d7489]'
                  }`}
                >
                  {adminReadyCount}
                </span>
              )}
            </button>
          )}
        </div>

        {/* Top-Right Tally Connection Status Indicator & Admin Controls */}
        <div className="flex items-center gap-2">
          {activeTab !== 'payments' && (
            <button
              type="button"
              onClick={() => setIsTallyModalOpen(true)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition shadow-2xs cursor-pointer ${
                tallyStatus?.isStopped
                  ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
                  : tallyStatus?.connected
                  ? 'bg-emerald-50 border-emerald-200/90 text-emerald-900 hover:bg-emerald-100/90'
                  : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
              }`}
              title="Click to view Tally Prime status & connection settings"
            >
              <span className="relative flex h-2 w-2">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    tallyStatus?.isStopped
                      ? 'bg-rose-400'
                      : tallyStatus?.connected
                      ? 'bg-emerald-400'
                      : 'bg-amber-400'
                  }`}
                />
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    tallyStatus?.isStopped
                      ? 'bg-rose-500'
                      : tallyStatus?.connected
                      ? 'bg-emerald-500'
                      : 'bg-amber-500'
                  }`}
                />
              </span>
              <span>
                {tallyStatus?.isStopped
                  ? 'Tally Prime stopped'
                  : tallyStatus?.connected
                  ? `Tally Prime connected · synced ${lastSyncTimeFormatted}`
                  : 'Tally Prime offline'}
              </span>
            </button>
          )}

          {/* Admin Only: Stop/Resume Tally Connection Button (hidden when Tally Prime is offline) */}
          {isAdmin && (tallyStatus?.connected || tallyStatus?.isStopped) && (
            <button
              type="button"
              onClick={handleToggleTallyConnection}
              disabled={isTogglingTally}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition shadow-2xs cursor-pointer ${
                tallyStatus?.isStopped
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
              }`}
              title={
                tallyStatus?.isStopped
                  ? 'Tally connection is stopped. Click to resume connection.'
                  : 'Click to stop Tally connection'
              }
            >
              <Power className={`h-3.5 w-3.5 ${tallyStatus?.isStopped ? 'text-emerald-600' : 'text-rose-600'}`} />
              <span>
                {isTogglingTally
                  ? 'Updating...'
                  : tallyStatus?.isStopped
                  ? 'Resume Tally Connection'
                  : 'Stop Tally Connection'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Admin Views */}
      {isAdmin && (activeTab === 'release_desk' || activeTab === 'payments') && (
        <AdminReleaseDesk
          onSwitchToBatches={() => switchTab('batches')}
        />
      )}

      {isAdmin && activeTab === 'batches' && (
        <PaymentBatchesWorkbench />
      )}

      {/* Admin Plugin Payment View */}
      {isAdmin && activeTab === 'plugin_payment' && (
        <PluginPaymentWorkbench
          onSwitchToBatches={() => switchTab('batches')}
        />
      )}

      {/* Accountant Views */}
      {!isAdmin && activeTab === 'payments' && <PaymentsHub />}

      {!isAdmin && activeTab === 'inflow' && (
        <BankInflowFoliosView
          onGoToMapping={(billNo) => switchTab('mapping', billNo || '')}
          onDataChanged={refreshBadges}
        />
      )}

      {!isAdmin && activeTab === 'mapping' && (
        <BillMappingWorkbench
          initialBillSearch={mappingBillFilter}
          onDataChanged={refreshBadges}
        />
      )}

      {/* Tally Bills View (Both Admin & Accountant) */}
      {activeTab === 'tally_bills' && <TallyBillsWorkbench />}

      {/* Tally Cloud Connection & Tunnel Modal */}
      <TallyCloudConnectionModal
        isOpen={isTallyModalOpen}
        onClose={() => setIsTallyModalOpen(false)}
        onConnectionSuccess={() => {
          void refetchTallyStatus();
        }}
      />
    </div>
  );
}
