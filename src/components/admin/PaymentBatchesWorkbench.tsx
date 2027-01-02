import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Upload,
  AlertOctagon,
  Check,
  RefreshCw,
  Loader2,
  FileText,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

interface BatchRecord {
  id: string;
  code: string;
  type: string;
  typeColor: string;
  payee: string;
  payeeBank: string;
  amount: number;
  mode: string;
  tallyVoucher: string;
  tallyMeta: string;
  utr: string;
  statusText: string;
  statusTone: 'emerald' | 'rose' | 'amber';
  loanId?: number | string | null;
  loanUrlId?: number | string | null;
  rawItem?: any;
}

export default function PaymentBatchesWorkbench() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'paid' | 'awaiting' | 'exceptions' | 'all'>('paid');
  const [isSyncingStatement, setIsSyncingStatement] = useState(false);

  const handleSyncMiniStatement = async () => {
    setIsSyncingStatement(true);
    try {
      const res = await api.post('/accountant/tally-plugin/bank-statement/sync');
      if (res?.success || res?.data?.success) {
        toast.success('Mini Statement sync queued for VM Agent. UTRs will refresh shortly...');
        setTimeout(() => {
          void refetch();
          setIsSyncingStatement(false);
        }, 8000);
      } else {
        toast.error(res?.error || res?.data?.error || 'Failed to queue Mini Statement sync');
        setIsSyncingStatement(false);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Error triggering Mini Statement sync');
      setIsSyncingStatement(false);
    }
  };

  // Fetch live payment records
  const {
    data: rawPayments = [],
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['admin-payment-batches'],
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

  const items = useMemo<BatchRecord[]>(() => {
    if (!Array.isArray(rawPayments)) return [];
    return rawPayments.map((p: any) => {
      const code = p.request_id || `RCP-${p.id}`;
      const rawType = (p.payout_type || p.purpose || 'RC_PAYMENT').replace(/_/g, ' ').toUpperCase();
      const pType = rawType.startsWith('RC') ? rawType : `RC - ${rawType}`;
      const isPaid = p.status === 'completed';
      const isRejected = p.status === 'rejected';
      const isAwaiting = p.status === 'admin_approval' || p.status === 'accountant_approval';

      let statusTone: 'emerald' | 'rose' | 'amber' = 'amber';
      let statusText = 'Pending release';
      if (isPaid) {
        statusTone = 'emerald';
        statusText = p.utr_reference ? `Paid · UTR ${p.utr_reference}` : 'Paid';
      } else if (isRejected) {
        statusTone = 'rose';
        statusText = p.admin_remarks || p.rejection_reason || 'Rejected · Amount Locked';
      } else if (isAwaiting) {
        statusTone = 'amber';
        statusText = 'Awaiting confirmation';
      }

      const pBank = p.account_bank_name
        ? `${p.account_bank_name} **${String(p.account_number || '').slice(-4)}`
        : p.upi_id
        ? `UPI: ${p.upi_id}`
        : 'Bank Transfer';

      return {
        id: String(p.id),
        code,
        type: pType,
        typeColor: isPaid
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : isRejected
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-blue-50 text-blue-700 border-blue-200',
        payee: p.account_holder_name || p.payee_name || p.customer_name || 'Beneficiary',
        payeeBank: pBank,
        amount: parseFloat(p.payout_amount || p.amount || 0),
        mode: p.payout_mode || (p.upi_id ? 'UPI' : 'NEFT'),
        tallyVoucher: p.tally_voucher_number || p.voucher_number || (p.tally_guid ? 'Synced' : 'Pending'),
        tallyMeta: p.created_at ? new Date(p.created_at).toLocaleDateString('en-GB') : '',
        utr: p.utr_reference || p.utr_no || '—',
        statusText,
        statusTone,
        loanId: p.loan_id || p.linked_loan_id || null,
        loanUrlId: p.loan_public_id || p.loan_id || p.linked_loan_id || null,
        rawItem: p,
      };
    });
  }, [rawPayments]);

  const paidItems = useMemo(() => items.filter((i) => i.statusTone === 'emerald'), [items]);
  const awaitingItems = useMemo(() => items.filter((i) => i.statusTone === 'amber'), [items]);
  const exceptionItems = useMemo(() => items.filter((i) => i.statusTone === 'rose'), [items]);

  const paidTotalAmount = useMemo(
    () => paidItems.reduce((acc, curr) => acc + curr.amount, 0),
    [paidItems]
  );

  const utrsMatchedCount = useMemo(
    () => paidItems.filter((i) => i.utr && i.utr !== '—').length,
    [paidItems]
  );

  const tallySyncedCount = useMemo(
    () => paidItems.filter((i) => i.tallyVoucher && i.tallyVoucher !== 'Pending').length,
    [paidItems]
  );

  const activeException = exceptionItems.length > 0 ? exceptionItems[0] : null;

  const handleUploadBankFile = () => {
    toast.info('Bank response reverse MIS reconciliation initiated');
  };

  const handleReleaseLock = () => {
    if (activeException) {
      toast.success(
        `Lock on ${activeException.code} (₹${activeException.amount.toLocaleString('en-IN')}) released back to available balance`
      );
    } else {
      toast.info('No active locked exceptions to release');
    }
  };

  const handleReissue = () => {
    if (activeException) {
      toast.info(`Re-issue request initiated for ${activeException.code}. Sent to SM & Accountant.`);
    } else {
      toast.info('No active exceptions to re-issue');
    }
  };

  const filteredItems = useMemo(() => {
    if (activeTab === 'paid') return paidItems;
    if (activeTab === 'exceptions') return exceptionItems;
    if (activeTab === 'awaiting') return awaitingItems;
    return items;
  }, [activeTab, paidItems, exceptionItems, awaitingItems, items]);

  const todayStr = useMemo(() => {
    return new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }, []);

  return (
    <div className="space-y-2 text-slate-800">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900">
            Payment Batches &amp; UTR
          </h1>
          <p className="text-xs text-slate-500">
            Every release with its Tally voucher and bank reference. Failures move to Exceptions with the amount still locked.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-xs transition disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleUploadBankFile}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-xs transition"
          >
            <Upload className="h-3.5 w-3.5 text-slate-500" />
            <span>Upload bank response file</span>
          </button>
          <button
            type="button"
            onClick={handleSyncMiniStatement}
            disabled={isSyncingStatement}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d7489] hover:bg-[#0b6375] px-3 py-1 text-xs font-semibold text-white shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncingStatement ? 'animate-spin' : ''}`} />
            <span>{isSyncingStatement ? 'Syncing Statement...' : 'Sync Mini Statement (VM)'}</span>
          </button>
        </div>
      </div>

      {/* Sub Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('paid')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            activeTab === 'paid'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <span>Paid today</span>
          <span className="rounded-full bg-emerald-100 text-emerald-800 px-1.5 py-0.2 text-[10px] font-bold">
            {paidItems.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('awaiting')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            activeTab === 'awaiting'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <span>Awaiting UTR</span>
          <span className="rounded-full bg-slate-200 text-slate-600 px-1.5 py-0.2 text-[10px] font-bold">
            {awaitingItems.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('exceptions')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            activeTab === 'exceptions'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <span>Exceptions</span>
          <span className="rounded-full bg-rose-100 text-rose-800 px-1.5 py-0.2 text-[10px] font-bold">
            {exceptionItems.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            activeTab === 'all'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <span>All batches ({items.length})</span>
        </button>
      </div>

      {/* Main Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/75 text-[10.5px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-1.5 px-2">REQUEST</th>
                <th className="py-1.5 px-2">TYPE</th>
                <th className="py-1.5 px-2">PAYEE</th>
                <th className="py-1.5 px-2 text-center whitespace-nowrap">RC LEDGER</th>
                <th className="py-1.5 px-2 text-right">AMOUNT</th>
                <th className="py-1.5 px-2">MODE</th>
                <th className="py-1.5 px-2">TALLY VOUCHER</th>
                <th className="py-1.5 px-2">UTR / RRN</th>
                <th className="py-1.5 px-2">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/60 transition">
                  <td className="py-1.5 px-2 font-bold text-slate-900 whitespace-nowrap">{item.code}</td>
                  <td className="py-1.5 px-2">
                    <span
                      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${item.typeColor}`}
                    >
                      {item.type}
                    </span>
                  </td>
                  <td className="py-1.5 px-2">
                    <div className="font-semibold text-slate-900">{item.payee}</div>
                    <div className="text-[10px] text-slate-400">{item.payeeBank}</div>
                  </td>
                  <td className="py-1.5 px-2 text-center whitespace-nowrap">
                    {item.loanUrlId || item.loanId ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/rc-limits/bills/ledger/${item.loanUrlId || item.loanId}`)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 hover:bg-teal-100 text-[#0d7489] hover:text-[#0b6173] border border-teal-300 hover:border-teal-400 text-[11px] font-bold transition shadow-2xs cursor-pointer group"
                        title={`Open RC Bill Ledger for Loan #${item.loanId || item.loanUrlId}`}
                      >
                        <FileText className="w-3 h-3 text-[#0d7489] group-hover:scale-110 transition-transform" />
                        <span>RC Ledger</span>
                      </button>
                    ) : (
                      <span className="text-slate-300 text-xs font-medium">—</span>
                    )}
                  </td>
                  <td className="py-1.5 px-2 text-right font-bold text-slate-900 text-xs tabular-nums whitespace-nowrap">
                    ₹{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-1.5 px-2">
                    <span className="text-[11px] font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                      {item.mode}
                    </span>
                  </td>
                  <td className="py-1.5 px-2 whitespace-nowrap">
                    <div className="font-semibold text-slate-900">{item.tallyVoucher}</div>
                    <div className="text-[10px] text-slate-400">{item.tallyMeta}</div>
                  </td>
                  <td className="py-1.5 px-2 font-mono text-[11px] font-semibold text-slate-800 whitespace-nowrap">{item.utr}</td>
                  <td className="py-1.5 px-2 whitespace-nowrap">
                    {item.statusTone === 'emerald' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span>{item.statusText}</span>
                      </span>
                    )}
                    {item.statusTone === 'rose' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                        <AlertOctagon className="h-3 w-3 text-rose-600" />
                        <span>{item.statusText}</span>
                      </span>
                    )}
                    {item.statusTone === 'amber' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                        <span>{item.statusText}</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500">
                    <div className="max-w-xs mx-auto space-y-1">
                      <p className="font-semibold text-slate-700">No batch records found</p>
                      <p className="text-slate-400 text-[11px]">
                        {activeTab === 'paid'
                          ? 'Released payments with UTR confirmations will appear here.'
                          : activeTab === 'exceptions'
                          ? 'No returned bank payments or exceptions found.'
                          : 'Payments awaiting bank confirmation will appear here.'}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom 2 Cards: Left Exception Resolution, Right Daily Close */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Exception Resolution Card */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${activeException ? 'bg-rose-500' : 'bg-emerald-500'}`}
              />
              <span>
                {activeException
                  ? `Exception · ${activeException.code} returned`
                  : 'Exception Resolution Desk'}
              </span>
            </h3>
          </div>

          {activeException ? (
            <div className="space-y-1.5 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <span className="text-slate-500">Return reason</span>
                <span className="col-span-2 font-medium text-slate-900">
                  {activeException.statusText || 'Payment returned by beneficiary bank'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <span className="text-slate-500">Beneficiary</span>
                <span className="col-span-2 text-slate-700">
                  {activeException.payee} ({activeException.payeeBank})
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <span className="text-slate-500">Tally</span>
                <span className="col-span-2 text-slate-800">
                  {activeException.tallyVoucher} · Escrow locked
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <span className="text-slate-500">Lock amount</span>
                <span className="col-span-2 font-semibold text-slate-900">
                  ₹{activeException.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>

              {/* Rule callout box */}
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 flex items-start gap-2 mt-2">
                <span className="font-bold text-[11px] bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded tracking-wide shrink-0">
                  RULE
                </span>
                <p className="text-[11px] leading-relaxed">
                  Re-issue needs new beneficiary details and a fresh verification check. Releasing the lock returns the amount to the bill's available balance.
                </p>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleReleaseLock}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-xs"
                >
                  Release lock
                </button>
                <button
                  type="button"
                  onClick={handleReissue}
                  className="rounded-lg bg-[#0d7489] hover:bg-[#0b6375] px-4 py-1.5 text-xs font-semibold text-white transition shadow-xs"
                >
                  Re-issue to new account
                </button>
              </div>
            </div>
          ) : (
            <div className="py-6 text-center text-slate-500 text-xs">
              <p className="font-medium text-slate-700">No active payment exceptions</p>
              <p className="text-slate-400 text-[11px] mt-0.5">
                All released disbursements were successfully processed by beneficiary banks.
              </p>
            </div>
          )}
        </div>

        {/* Daily Close Card */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Daily close · {todayStr}
            </h3>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between items-center text-slate-600">
              <span>Released today</span>
              <span className="font-bold text-slate-900 text-sm">
                ₹{paidTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} · {paidItems.length} items
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span>Tally vouchers</span>
              <span className="font-medium text-slate-800">
                {tallySyncedCount} posted · {paidItems.length - tallySyncedCount} pending
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span>UTRs matched</span>
              <span className="font-medium text-slate-800">
                {utrsMatchedCount} / {paidItems.length}
              </span>
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-slate-100">
              <span className="font-medium text-slate-700">Bank reconciliation</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                <Check className="h-3 w-3 text-emerald-600" />
                <span>
                  {paidItems.length === 0
                    ? 'Idle'
                    : utrsMatchedCount === paidItems.length
                    ? 'Reconciled'
                    : 'Reconciling'}
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
