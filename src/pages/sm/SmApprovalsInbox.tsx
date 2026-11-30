import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { API_BASE_URL } from '@/lib/api';
import {
  CheckCircle2,
  AlertTriangle,
  Clock,
  ArrowRight,
  ArrowLeft,
  Download,
  FileText,
  ShieldCheck,
  Send,
  RotateCcw,
  XCircle,
  Eye,
  EyeOff,
  Check,
  Building2,
  ChevronRight,
  ExternalLink,
  Plus,
  Sparkles,
  Layers,
  Upload,
  QrCode,
  X,
  CreditCard,
  Receipt,
  UserCheck,
  DollarSign,
  AlertCircle,
  Loader2,
  Search,
  Filter,
  MessageSquare,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import DraggableDocumentViewer from '@/components/DraggableDocumentViewer';
import AccountPayments from '@/pages/AccountPayments';

interface QueueItem {
  id: number;
  loanId?: number;
  requestCode: string;
  typeLabel: string;
  purpose: string;
  slaText: string;
  isSlaBreached: boolean;
  leadNumber: string;
  customerName: string;
  initiatorName: string;
  initiatorRole: string;
  payeeName: string;
  accountMask: string;
  accountNumber?: string;
  ifscCode: string;
  nameMatchScore: number;
  amount: number;
  billCredit: number;
  billBalance: number;
  billNumber: string;
  lenderName: string;
  vehicleDetails: string;
  pddStatus: string;
  otherOpenRequests: number;
  availableAfter: number;
  createdDateFormatted: string;
  documents: Array<{ id?: number; name: string; path?: string; type: string }>;
  checklist: Array<{ key: string; label: string; checked: boolean }>;
  defaultRemark: string;
  initiatorRemarks?: string;
}

interface DsaBill {
  id: number;
  billNumber: string;
  requestCode: string;
  dsaName: string;
  dsaRole: string;
  customerName: string;
  leadNumber: string;
  caseType: string;
  lenderName: string;
  loanAccountNumber: string;
  amount: number;
  utrReference: string;
  valueDate: string;
  status: 'mapped' | 'pending_approval' | 'sent_back';
  statusLabel: string;
  statusSubtext: string;
  folioId?: number;
  availableBalance?: number;
  lockedAmount?: number;
  sentBackReason?: string;
  dmFileName?: string;
}

export default function SmApprovalsInbox() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const role = String(user?.role || '').toLowerCase();

  // The Level-1 Approvals Inbox suite is exclusively for Sales Manager dashboard.
  // For DSA (e.g. Rahul pro dsa) and non-Sales Manager roles, render their DSA Bills & Payment management view (AccountPayments).
  const isSalesManager =
    role === 'sales_manager' ||
    role === 'senior_sales_manager' ||
    role.includes('sales_manager');

  if (!isSalesManager) {
    return <AccountPayments />;
  }

  const tabParam = searchParams.get('tab');
  const getInitialTab = (): 'rc_requests' | 'earnings' | 'mapping_status' | 'decided' => {
    if (tabParam === 'mapping' || tabParam === 'mapping_status' || tabParam === 'ledger') {
      return 'mapping_status';
    }
    if (tabParam === 'earnings') {
      return 'earnings';
    }
    if (tabParam === 'decided') {
      return 'decided';
    }
    return 'rc_requests';
  };

  const [activeTab, setActiveTab] = useState<'rc_requests' | 'earnings' | 'mapping_status' | 'decided'>(getInitialTab);

  useEffect(() => {
    if (tabParam === 'mapping' || tabParam === 'mapping_status' || tabParam === 'ledger') {
      setActiveTab('mapping_status');
    } else if (tabParam === 'earnings') {
      setActiveTab('earnings');
    } else if (tabParam === 'decided') {
      setActiveTab('decided');
    } else if (tabParam === 'rc_requests') {
      setActiveTab('rc_requests');
    }
  }, [tabParam]);

  const switchSubTab = (tab: 'rc_requests' | 'earnings' | 'mapping_status' | 'decided') => {
    setActiveTab(tab);
    setSelectedLedgerBill(null);
    const nextParams = new URLSearchParams(window.location.search);
    nextParams.set('tab', tab);
    navigate({ search: nextParams.toString() }, { replace: true });
  };
  const [loading, setLoading] = useState(true);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<QueueItem | null>(null);

  // KPIs
  const [kpis, setKpis] = useState({
    waitingAmount: 194800.0,
    waitingCount: 3,
    oldestHours: 25,
    slaBreachedCount: 1,
    slaBreachedCode: 'RCP-1000019',
    approvedTodayAmount: 62000.0,
    approvedTodayCount: 4,
    sentBackWeekCount: 2,
    sentBackReasons: 'Missing FC letter · wrong IFSC',
  });

  // Review Drawer State
  const [checklistState, setChecklistState] = useState<Record<string, boolean>>({});
  const [remarks, setRemarks] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showFullAccount, setShowFullAccount] = useState(false);

  // Document preview modal
  const [previewDoc, setPreviewDoc] = useState<{ url: string; fileName: string } | null>(null);

  // Modals for Send Back & Reject
  const [sendBackModalOpen, setSendBackModalOpen] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [dialogReason, setDialogReason] = useState('');

  // Image 3 (S3) Raise Payment Request Modal state
  const [showRaiseModal, setShowRaiseModal] = useState(false);
  const [raisePurpose, setRaisePurpose] = useState('RTO charges');
  const [raiseAmount, setRaiseAmount] = useState('12,500.00');
  const [raisePaidToRole, setRaisePaidToRole] = useState('RTO Agent');
  const [raisePayeeName, setRaisePayeeName] = useState('Rajesh RTO Consultants');
  const [raiseMethod, setRaiseMethod] = useState<'bank' | 'qr' | 'link'>('qr');
  const [isSubmittingRaise, setIsSubmittingRaise] = useState(false);

  // Bill Mapping Status - Bills under their DSA
  const [dsaBills, setDsaBills] = useState<DsaBill[]>([]);
  const [billFilter, setBillFilter] = useState<'all' | 'mapped' | 'pending' | 'sent_back'>('all');
  const [billSearchQuery, setBillSearchQuery] = useState('');
  const [selectedLedgerBill, setSelectedLedgerBill] = useState<DsaBill | null>(null);

  // Fetch queue & KPIs
  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/sm-approvals/inbox');
      if (res && res.queue) {
        setQueue(res.queue);
        if (res.kpis) setKpis(res.kpis);
        if (res.queue.length > 0) {
          selectItem(res.queue[0]);
        }
      }
    } catch (err: any) {
      console.error('Failed to load SM inbox queue:', err);
      setQueue([]);
      setSelectedItem(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const fetchDsaBills = async () => {
      try {
        const res = await api.get('/accountant/payments?status=all');
        const rows = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
        const mapped = rows
          .filter((p: any) => p.bill_number)
          .map((p: any) => ({
            id: p.id,
            billNumber: p.bill_number,
            requestCode: p.request_id || `MAP-${p.id}`,
            dsaName: p.dsa_name || p.user_name || 'DSA Partner',
            dsaRole: 'DSA',
            customerName: p.customer_name || 'Customer',
            leadNumber: p.lead_number ? `#${p.lead_number}` : '—',
            caseType: p.purpose || 'RC Loan',
            lenderName: p.lender_name || p.financier_name || '—',
            loanAccountNumber: p.loan_account_number || '—',
            amount: parseFloat(p.amount || 0),
            utrReference: p.utr_reference || '—',
            valueDate: p.payment_date || (p.created_at ? new Date(p.created_at).toLocaleDateString('en-GB') : '—'),
            status: p.status === 'completed' ? 'mapped' : p.status === 'rejected' ? 'sent_back' : 'pending_approval',
            statusLabel: p.status === 'completed' ? 'Mapped · Folio Active' : p.status === 'rejected' ? 'Sent Back' : 'Pending Review',
            statusSubtext: p.accountant_remarks || (p.status === 'completed' ? 'Approved & Mapped' : 'Under Review'),
            availableBalance: parseFloat(p.bill_balance || p.current_balance || 0),
            lockedAmount: parseFloat(p.locked_amount || 0),
            dmFileName: p.dm_file_name || undefined,
          }));
        setDsaBills(mapped);
      } catch {
        setDsaBills([]);
      }
    };
    void fetchDsaBills();
  }, []);

  const selectItem = (item: QueueItem) => {
    setSelectedItem(item);
    setShowFullAccount(false);
    const initialChecklist: Record<string, boolean> = {};
    item.checklist?.forEach((chk) => {
      initialChecklist[chk.key] = chk.checked;
    });
    setChecklistState(initialChecklist);
    setRemarks('');
  };

  const handleChecklistToggle = (key: string) => {
    setChecklistState((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  // Decisions
  const handleApprove = async () => {
    if (!selectedItem) return;
    if (!remarks.trim() || remarks.trim().length < 5) {
      toast.error('Please enter a remark before approving (min 5 characters).');
      return;
    }
    setIsSubmitting(true);
    try {
      await api.post('/sm-approvals/decision', {
        requestId: selectedItem.id,
        action: 'approve',
        remarks: remarks.trim(),
        checklist: checklistState,
      });
      toast.success(`${selectedItem.requestCode} approved and forwarded to Accountant.`);
      const updated = queue.filter((q) => q.id !== selectedItem.id);
      setQueue(updated);
      setSelectedItem(null);
      setRemarks('');
      setChecklistState({});
    } catch (err: any) {
      toast.error(err.message || "Failed to approve request");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendBack = async () => {
    if (!selectedItem) return;
    if (!dialogReason.trim() || dialogReason.trim().length < 5) {
      toast.error('Please enter the send-back reason (min 5 characters).');
      return;
    }
    setIsSubmitting(true);
    try {
      await api.post('/sm-approvals/decision', {
        requestId: selectedItem.id,
        action: 'send_back',
        remarks: dialogReason.trim(),
      });
      toast.success(`${selectedItem.requestCode} sent back to DSA. Amount remains locked.`);
      setSendBackModalOpen(false);
      setDialogReason('');
      const updated = queue.filter((q) => q.id !== selectedItem.id);
      setQueue(updated);
      setSelectedItem(null);
      setRemarks('');
      setChecklistState({});
    } catch (err: any) {
      toast.error(err.message || "Failed to send back request");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!selectedItem) return;
    if (!dialogReason.trim() || dialogReason.trim().length < 5) {
      toast.error('Please enter the rejection reason (min 5 characters).');
      return;
    }
    setIsSubmitting(true);
    try {
      await api.post('/sm-approvals/decision', {
        requestId: selectedItem.id,
        action: 'reject',
        remarks: dialogReason.trim(),
      });
      toast.success(`${selectedItem.requestCode} rejected. Locked limit released back to bill.`);
      setRejectModalOpen(false);
      setDialogReason('');
      const updated = queue.filter((q) => q.id !== selectedItem.id);
      setQueue(updated);
      setSelectedItem(null);
      setRemarks('');
      setChecklistState({});
    } catch (err: any) {
      toast.error(err.message || "Failed to reject request");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExport = () => {
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      ['Request Code,Type,Lead,Customer,Payee,Amount,SLA Status']
        .concat(
          queue.map(
            (q) =>
              `"${q.requestCode}","${q.typeLabel}","${q.leadNumber}","${q.customerName}","${q.payeeName}","${q.amount}","${q.slaText}"`
          )
        )
        .join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `approvals_queue_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Queue exported as CSV');
  };

  const handleRaiseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingRaise(true);
    setTimeout(() => {
      setIsSubmittingRaise(false);
      setShowRaiseModal(false);
      toast.success(
        `Payment request of ₹${raiseAmount} for ${raisePurpose} submitted directly to Accountant! (L1 auto-skipped)`
      );
    }, 600);
  };

  // Filtered DSA Bills
  const filteredDsaBills = dsaBills.filter((b) => {
    if (billFilter === 'mapped' && b.status !== 'mapped') return false;
    if (billFilter === 'pending' && b.status !== 'pending_approval') return false;
    if (billFilter === 'sent_back' && b.status !== 'sent_back') return false;
    if (billSearchQuery.trim()) {
      const q = billSearchQuery.toLowerCase();
      return (
        b.billNumber.toLowerCase().includes(q) ||
        b.dsaName.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        b.leadNumber.toLowerCase().includes(q) ||
        b.lenderName.toLowerCase().includes(q) ||
        b.utrReference.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="-mt-3 sm:-mt-6 max-w-[1600px] mx-auto space-y-4">
      {/* Navigation Tabs & Export Action */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => switchSubTab('rc_requests')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold tracking-tight transition-all duration-150 ${
              activeTab === 'rc_requests'
                ? 'bg-[#0d7489] text-white shadow-sm'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>RC Payment Requests</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeTab === 'rc_requests'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {queue.length || 3}
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchSubTab('earnings')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold tracking-tight transition-all duration-150 ${
              activeTab === 'earnings'
                ? 'bg-[#0d7489] text-white shadow-sm'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Earnings Verification</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeTab === 'earnings'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              6
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchSubTab('mapping_status')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold tracking-tight transition-all duration-150 ${
              activeTab === 'mapping_status'
                ? 'bg-[#0d7489] text-white shadow-sm'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Bill Mapping Status</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                activeTab === 'mapping_status'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {dsaBills.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              switchSubTab('decided');
              toast.info('Viewing requests previously decided by you.');
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold tracking-tight transition-all duration-150 ${
              activeTab === 'decided'
                ? 'bg-[#0d7489] text-white shadow-sm'
                : 'bg-slate-100 hover:bg-slate-200/80 text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Decided by me</span>
          </button>
        </div>

        {/* Action Button */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span className="hidden sm:inline">Export</span>
          </button>
        </div>
      </div>

      {/* TAB 1: RC PAYMENT REQUESTS (Image 1 - S1) */}
      {activeTab === 'rc_requests' && (
        <div className="space-y-3.5">
          {/* 4 Top KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            {/* KPI 1: Waiting on you */}
            <div className="bg-white border border-teal-200/90 rounded-xl p-3 shadow-2xs">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <span className="w-2 h-2 rounded-full bg-[#0d7489]" />
                <span className="font-semibold text-slate-700">Waiting on you</span>
              </div>
              <div className="mt-1 text-lg sm:text-xl font-bold text-[#0d7489] tracking-tight">
                ₹{kpis.waitingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {kpis.waitingCount} requests · oldest {kpis.oldestHours} h
              </div>
            </div>

            {/* KPI 2: SLA breached */}
            <div className="bg-white border border-rose-200 rounded-xl p-3 shadow-2xs">
              <div className="flex items-center gap-1.5 text-xs font-medium text-rose-600">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                <span className="font-semibold text-rose-700">SLA breached</span>
              </div>
              <div className="mt-1 text-lg sm:text-xl font-bold text-rose-600 tracking-tight">
                {kpis.slaBreachedCount}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 truncate" title={kpis.slaBreachedCode}>
                {kpis.slaBreachedCode} · over by 1 h
              </div>
            </div>

            {/* KPI 3: Approved today */}
            <div className="bg-white border border-emerald-200 rounded-xl p-3 shadow-2xs">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="font-semibold text-emerald-800">Approved today</span>
              </div>
              <div className="mt-1 text-lg sm:text-xl font-bold text-emerald-700 tracking-tight">
                ₹{kpis.approvedTodayAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {kpis.approvedTodayCount} requests forwarded
              </div>
            </div>

            {/* KPI 4: Sent back this week */}
            <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <span className="font-semibold text-slate-700">Sent back this week</span>
              </div>
              <div className="mt-1 text-lg sm:text-xl font-bold text-slate-800 tracking-tight">
                {kpis.sentBackWeekCount}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 truncate" title={kpis.sentBackReasons}>
                {kpis.sentBackReasons}
              </div>
            </div>
          </div>

          {/* 2-Column Content: Queue Table (Left) + Decision Review Drawer (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
            {/* Left Queue Table (7 cols) */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
                <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                  Pending Approvals Queue ({queue.length})
                </h3>
                <span className="text-[11px] text-slate-400">Click row to review &amp; decide</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50/90 text-slate-600 uppercase text-[10px] font-bold tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Request · SLA</th>
                      <th className="py-2 px-3">Type · Lead</th>
                      <th className="py-2 px-3">Payee</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {queue.map((item) => {
                      const isSelected = selectedItem?.id === item.id;
                      return (
                        <tr
                          key={item.id}
                          onClick={() => selectItem(item)}
                          className={`cursor-pointer transition-all duration-150 ${
                            isSelected
                              ? 'bg-teal-50/90 ring-1 ring-inset ring-[#0d7489]/40 shadow-xs'
                              : 'hover:bg-slate-50/90'
                          }`}
                        >
                          {/* Request · SLA */}
                          <td
                            className={`py-2.5 px-3 align-top whitespace-nowrap border-l-4 transition-all ${
                              isSelected
                                ? 'border-l-[#0d7489] bg-teal-100/30'
                                : 'border-l-transparent hover:border-l-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <span className={`font-black tracking-tight block leading-tight ${isSelected ? 'text-[#0d7489] text-[13px]' : 'text-slate-900 text-xs'}`}>
                                {item.requestCode}
                              </span>
                              {isSelected && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase tracking-wider bg-[#0d7489] text-white shadow-2xs">
                                  Selected
                                </span>
                              )}
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-medium mt-0.5 ${
                                item.isSlaBreached ? 'text-rose-600 font-bold' : 'text-slate-500'
                              }`}
                            >
                              <Clock className="w-3 h-3 shrink-0" />
                              {item.slaText}
                            </span>
                          </td>

                          {/* Type · Lead */}
                          <td className={`py-2.5 px-3 align-top ${isSelected ? 'bg-teal-50/30' : ''}`}>
                            <span className="text-[10px] font-bold tracking-wider uppercase text-[#0d7489] block leading-tight">
                              {item.typeLabel}
                            </span>
                            <span className="font-semibold text-slate-900 block mt-0.5 leading-tight">
                              {item.customerName} · {item.leadNumber}
                            </span>
                            <span className="text-[11px] text-slate-500 leading-tight">
                              by {item.initiatorName} ({item.initiatorRole})
                            </span>
                            <div className="mt-1 flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const targetId = item.loanId || item.leadNumber?.replace(/\D/g, '');
                                  if (targetId) navigate(`/loans/${targetId}/payments`);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold text-[#0d7489] bg-teal-50 hover:bg-teal-100 hover:text-teal-900 border border-teal-200/80 transition-colors shadow-2xs cursor-pointer"
                                title="Open full RC Ledger for this loan in one click"
                              >
                                <Receipt className="w-3 h-3 text-[#0d7489]" />
                                <span>RC Ledger</span>
                                <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                              </button>
                            </div>
                          </td>

                          {/* Payee */}
                          <td className={`py-2.5 px-3 align-top ${isSelected ? 'bg-teal-50/30' : ''}`}>
                            <span className={`block truncate max-w-[170px] leading-tight ${isSelected ? 'font-bold text-slate-950' : 'font-semibold text-slate-900'}`}>
                              {item.payeeName}
                            </span>
                          </td>

                          {/* Amount */}
                          <td className={`py-2.5 px-3 align-top text-right whitespace-nowrap ${isSelected ? 'bg-teal-50/30' : ''}`}>
                            <span className={`block leading-tight ${isSelected ? 'font-black text-[#0d7489] text-sm' : 'font-bold text-slate-900'}`}>
                              ₹{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                            <span className="text-[10px] text-slate-400 block mt-0.5 leading-tight">
                              bal ₹{item.billBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right Review Drawer (5 cols) */}
            <div className="lg:col-span-5 bg-white border border-teal-200/90 rounded-xl shadow-2xs overflow-hidden">
              {selectedItem ? (
                <div className="p-3.5 sm:p-4 space-y-2.5 text-xs">
                  {/* Drawer Header */}
                  <div className="border-b border-slate-100 pb-2 flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#0d7489]">
                          RC Loan Payment
                        </span>
                        <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-teal-50 text-[#0d7489] border border-teal-200">
                          L1 · your decision
                        </span>
                      </div>
                      <h2 className="text-sm sm:text-base font-bold text-slate-900 mt-0.5">
                        {selectedItem.requestCode} · {selectedItem.purpose}
                      </h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Raised by {selectedItem.initiatorName} ({selectedItem.initiatorRole}) · {selectedItem.createdDateFormatted}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedItem(null)}
                      title="Close drawer"
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Financial Math Box (Placed at the TOP of request with This request highlighted) */}
                  <div className="bg-emerald-50/50 border border-emerald-200/90 rounded-xl p-3 space-y-1.5 shadow-2xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Bill credit</span>
                      <span className="font-semibold text-slate-800">
                        ₹{selectedItem.billCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>Other open requests</span>
                      <span>
                        - ₹{selectedItem.otherOpenRequests.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </span>
                    </div>

                    {/* This request (Highlighted prominent row) */}
                    <div className="flex justify-between items-center py-1.5 px-2.5 rounded-lg bg-emerald-100/70 border border-emerald-300 text-emerald-950 font-bold my-1">
                      <span className="flex items-center gap-1.5 text-xs text-emerald-900 font-bold">
                        <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse" />
                        This request
                      </span>
                      <span className="text-sm font-black text-emerald-900">
                        ₹{selectedItem.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </span>
                    </div>

                    <div className="flex justify-between text-slate-900 font-bold pt-1 border-t border-emerald-200/70">
                      <span>Available after</span>
                      <span className={selectedItem.availableAfter < 0 ? 'text-rose-600 font-bold' : 'text-emerald-700 font-black'}>
                        ₹{selectedItem.availableAfter.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>

                  {/* Customer & Vehicle Info Grid */}
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] bg-slate-50/50 p-2.5 rounded-lg border border-slate-100">
                    <div>
                      <span className="text-slate-400 block text-[10px]">Customer</span>
                      <span className="font-bold text-slate-800">
                        {selectedItem.customerName} · {selectedItem.leadNumber}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Lender / bill</span>
                      <span className="font-bold text-slate-800">
                        {selectedItem.lenderName} · {selectedItem.billNumber}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Vehicle</span>
                      <span className="font-bold text-slate-800">{selectedItem.vehicleDetails}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">PDD</span>
                      <span
                        className={`inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold ${
                          String(selectedItem.pddStatus || '').toLowerCase() === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : String(selectedItem.pddStatus || '').toLowerCase().includes('progress') ||
                              String(selectedItem.pddStatus || '').toLowerCase() === 'wip'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {selectedItem.pddStatus || 'Pending'}
                      </span>
                    </div>
                  </div>

                  {/* Payee Verification */}
                  <div className="bg-slate-50/60 border border-slate-200 rounded-lg p-2.5 space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Payee</span>
                      <span className="font-bold text-slate-900">{selectedItem.payeeName}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">A/c · IFSC</span>
                      <div className="flex items-center gap-1.5 font-mono text-slate-800">
                        <button
                          type="button"
                          onClick={() => setShowFullAccount(!showFullAccount)}
                          title="Click to reveal / hide full bank account number"
                          className="inline-flex items-center gap-1 hover:text-[#0d7489] hover:underline cursor-pointer group"
                        >
                          <span className="font-semibold">
                            {showFullAccount && selectedItem.accountNumber
                              ? selectedItem.accountNumber
                              : selectedItem.accountMask}
                          </span>
                          {showFullAccount ? (
                            <EyeOff className="w-3.5 h-3.5 text-[#0d7489]" />
                          ) : (
                            <Eye className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0d7489]" />
                          )}
                        </button>
                        <span>·</span>
                        <span>{selectedItem.ifscCode}</span>
                      </div>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Name at bank</span>
                      <span className="font-semibold text-slate-800 uppercase">
                        {selectedItem.payeeName}
                      </span>
                    </div>
                  </div>

                  {/* Documents Viewer */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      Documents &amp; Letters
                    </span>
                    <div className="flex flex-col gap-1">
                      {selectedItem.documents && selectedItem.documents.length > 0 ? (
                        selectedItem.documents.map((doc, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between p-1.5 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                          >
                            <div className="flex items-center gap-2 truncate">
                              <FileText className="w-3.5 h-3.5 text-[#0d7489] shrink-0" />
                              <span className="truncate text-slate-800 font-medium">{doc.name}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const fileUrl = doc.path
                                  ? (doc.path.startsWith('http')
                                    ? doc.path
                                    : `${API_BASE_URL}${doc.path.startsWith('/') ? '' : '/'}${doc.path}`)
                                  : `${API_BASE_URL}/uploads/${doc.name}`;
                                setPreviewDoc({
                                  url: fileUrl,
                                  fileName: doc.name,
                                });
                              }}
                              className="text-[#0d7489] hover:underline font-bold text-[11px] shrink-0 ml-2 cursor-pointer"
                            >
                              View
                            </button>
                          </div>
                        ))
                      ) : (
                        <div className="p-2 rounded-lg bg-slate-50/70 border border-dashed border-slate-200 text-center">
                          <span className="text-[11px] text-slate-400 italic">No document uploaded with this request</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* L1 Mandatory Checklist */}
                  <div className="space-y-1 pt-1 border-t border-slate-100">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-700 block">
                      L1 Checklist
                    </span>
                    <div className="space-y-1">
                      {selectedItem.checklist.map((chk) => (
                        <label
                          key={chk.key}
                          className="flex items-start gap-2 cursor-pointer text-slate-700 hover:text-slate-900 transition"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(checklistState[chk.key])}
                            onChange={() => handleChecklistToggle(chk.key)}
                            className="mt-0.5 rounded border-slate-300 text-[#0d7489] focus:ring-[#0d7489]"
                          />
                          <span className="leading-tight text-[11px]">{chk.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Initiator (DSA) Remark Callout Box (Option 1) */}
                  {selectedItem.initiatorRemarks && (
                    <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200/90 text-[11px] space-y-1">
                      <div className="flex items-center justify-between text-amber-900 font-bold">
                        <span className="flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          {selectedItem.initiatorRole || 'DSA'} Remark ({selectedItem.initiatorName})
                        </span>
                        <span className="text-[10px] text-amber-700 font-normal">Initiated</span>
                      </div>
                      <p className="text-slate-800 font-medium pl-5 italic leading-relaxed">
                        &ldquo;{selectedItem.initiatorRemarks}&rdquo;
                      </p>
                    </div>
                  )}

                  {/* Approval Route Stepper */}
                  <div className="py-1.5 px-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-[10px] font-semibold text-slate-500">
                    <span className="text-emerald-700 font-bold flex items-center gap-1">
                      ● DSA
                    </span>
                    <span>→</span>
                    <span className="text-[#0d7489] font-bold flex items-center gap-1">
                      ● SM · you
                    </span>
                    <span>→</span>
                    <span>○ Accountant</span>
                    <span>→</span>
                    <span>○ Admin</span>
                  </div>

                  {/* Mandatory Remark */}
                  <div className="space-y-1">
                    <label className="block text-slate-800 font-bold text-xs">
                      Remark (mandatory) <span className="text-rose-600">*</span>
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="Enter your verification remark..."
                      className="w-full text-xs rounded-lg border border-slate-300 p-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0d7489] resize-none"
                    />
                  </div>

                  {/* Decision Action Buttons */}
                  <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        setDialogReason(remarks);
                        setSendBackModalOpen(true);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100 text-xs font-semibold transition text-center"
                    >
                      Send back
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        setDialogReason(remarks);
                        setRejectModalOpen(true);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-700 bg-rose-50 hover:bg-rose-100 text-xs font-semibold transition text-center"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleApprove}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0d7489] hover:bg-[#0b6173] text-white text-xs font-bold shadow-2xs transition text-center"
                    >
                      Approve &amp; forward
                    </button>
                  </div>

                  {/* View Bill Mapping Status shortcut */}
                  <div className="text-center pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('mapping_status');
                        setSelectedLedgerBill(null);
                      }}
                      className="text-xs font-bold text-[#0d7489] hover:underline inline-flex items-center gap-1"
                    >
                      <span>View All Bills in Bill Mapping Status</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-8 sm:p-12 text-center text-slate-500 flex flex-col items-center justify-center min-h-[380px]">
                  <div className="w-12 h-12 rounded-xl bg-teal-50/80 border border-teal-200/60 text-[#0d7489] flex items-center justify-center mb-3 shadow-2xs">
                    <FileText className="w-6 h-6" />
                  </div>
                  <h4 className="text-xs sm:text-sm font-bold text-slate-800">No request selected</h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-[240px] leading-relaxed">
                    Click any payment request from the queue on the left to review its details and take a decision.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EARNINGS VERIFICATION (Image 2 - Coming Soon) */}
      {activeTab === 'earnings' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center shadow-2xs space-y-3 max-w-xl mx-auto my-6">
          <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-200 text-[#0d7489] flex items-center justify-center mx-auto shadow-2xs">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-100 text-[#0d7489] mb-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#0d7489]" />
              Coming Soon
            </div>
            <h2 className="text-lg font-bold text-slate-900">Earnings Verification Desk</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
              Verify lead earnings before they reach the DSA wallet. TDS is deducted automatically at credit. Partner commission verification, rate subvention matrix, and PDD lock controls are currently being finalized.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setActiveTab('rc_requests')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0d7489] text-white text-xs font-bold hover:bg-[#0b6173] transition shadow-2xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to RC Payment Requests</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: BILL MAPPING STATUS (All bills under DSA with their mapping status) */}
      {activeTab === 'mapping_status' && (
        <div className="space-y-3.5">
          {/* If user clicked to drill down into a specific bill ledger */}
          {selectedLedgerBill ? (
            <div className="space-y-3.5">
              {/* Top Back bar */}
              <div className="flex items-center justify-between bg-white border border-slate-200 p-3 sm:p-3.5 rounded-xl shadow-2xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedLedgerBill(null)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#0d7489] hover:text-[#0b6173] bg-teal-50 hover:bg-teal-100/80 px-2.5 py-1 rounded-lg transition"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to all bills</span>
                  </button>
                  <span className="text-slate-300">|</span>
                  <div className="text-xs">
                    <span className="text-slate-500 font-medium">Bill: </span>
                    <span className="font-bold text-slate-900">{selectedLedgerBill.billNumber}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-500 font-medium">DSA: </span>
                    <span className="font-bold text-slate-800">{selectedLedgerBill.dsaName}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = selectedLedgerBill.leadNumber?.replace(/\D/g, '');
                      if (targetId) navigate(`/loans/${targetId}/payments`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-[#0d7489] text-xs font-bold shadow-2xs transition"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Open RC Ledger</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRaiseModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d7489] hover:bg-[#0b6173] text-white text-xs font-bold shadow-2xs transition"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Raise payment request</span>
                  </button>
                </div>
              </div>

              {/* S4 Ledger view for selected bill */}
              <div className="bg-white border border-slate-200 p-3.5 sm:p-4 rounded-xl shadow-2xs">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-0.5">
                  <span>RC Limit Ledger</span>
                  <ChevronRight className="w-3 h-3 text-slate-400" />
                  <span>Loan {selectedLedgerBill.leadNumber}</span>
                  <ChevronRight className="w-3 h-3 text-slate-400" />
                  <span className="font-semibold text-[#0d7489]">Bill Ledger</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900">
                  {selectedLedgerBill.customerName} · Loan {selectedLedgerBill.leadNumber}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bill {selectedLedgerBill.billNumber} · {selectedLedgerBill.lenderName} · {selectedLedgerBill.caseType}
                </p>
              </div>

              {/* 3 Summary Context Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 sm:gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs space-y-1 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Customer
                  </span>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Name</span>
                    <span className="font-bold text-slate-900">{selectedLedgerBill.customerName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Loan A/c</span>
                    <span className="font-mono text-slate-700">{selectedLedgerBill.loanAccountNumber}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Mapping Status</span>
                    <span className="px-2 py-0.2 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      {selectedLedgerBill.statusLabel}
                    </span>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs space-y-1 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Financier &amp; Case
                  </span>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Lender</span>
                    <span className="font-bold text-slate-900">{selectedLedgerBill.lenderName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Disbursed</span>
                    <span className="font-semibold text-slate-800">
                      ₹{selectedLedgerBill.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Case Type</span>
                    <span className="text-slate-700">{selectedLedgerBill.caseType}</span>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs space-y-1 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Sourcing Team
                  </span>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Originating DSA</span>
                    <span className="font-bold text-slate-900">{selectedLedgerBill.dsaName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">UTR</span>
                    <span className="font-mono text-slate-700">{selectedLedgerBill.utrReference}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Disbursed Date</span>
                    <span className="text-slate-700">{selectedLedgerBill.valueDate}</span>
                  </div>
                </div>
              </div>

              {/* 5 KPI Metric Strip */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2 sm:gap-2.5">
                <div className="bg-white border border-slate-200 rounded-xl p-2.5 shadow-2xs">
                  <span className="text-[10px] text-slate-500 block leading-tight">Credits (mapped)</span>
                  <span className="text-sm sm:text-base font-bold text-slate-900 mt-0.5 block leading-tight">
                    ₹{selectedLedgerBill.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="text-[10px] text-slate-400 truncate block mt-0.5 leading-tight">
                    Bill {selectedLedgerBill.billNumber}
                  </span>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-2.5 shadow-2xs">
                  <span className="text-[10px] text-slate-500 block leading-tight">Paid out (Dr)</span>
                  <span className="text-sm sm:text-base font-bold text-slate-900 mt-0.5 block leading-tight">
                    ₹0.00
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-0.5 leading-tight">No payment released</span>
                </div>

                <div className="bg-white border border-teal-200 rounded-xl p-2.5 shadow-2xs">
                  <span className="text-[10px] text-[#0d7489] font-semibold flex items-center gap-1 leading-tight">
                    ● Locked in requests
                  </span>
                  <span className="text-sm sm:text-base font-bold text-[#0d7489] mt-0.5 block leading-tight">
                    ₹{(selectedLedgerBill.lockedAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-0.5 leading-tight">Open request</span>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-2.5 shadow-2xs">
                  <span className="text-[10px] text-slate-500 block leading-tight">Reserved holdback</span>
                  <span className="text-sm sm:text-base font-bold text-slate-900 mt-0.5 block leading-tight">
                    ₹0.00
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-0.5 leading-tight">PDD done · 20% released</span>
                </div>

                <div className="bg-white border border-emerald-300 rounded-xl p-2.5 shadow-2xs col-span-2 md:col-span-1">
                  <span className="text-[10px] text-emerald-700 font-bold flex items-center gap-1 leading-tight">
                    ● Available for request
                  </span>
                  <span className="text-sm sm:text-base font-bold text-emerald-700 mt-0.5 block leading-tight">
                    ₹{(selectedLedgerBill.availableBalance || selectedLedgerBill.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-0.5 leading-tight">Credits - Paid - Locked</span>
                </div>
              </div>

              {/* Bill Ledger Table */}
              <div className="bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
                  <div>
                    <h3 className="font-bold text-slate-900 text-xs sm:text-sm">Bill Ledger Entries</h3>
                    <p className="text-[11px] text-slate-400">
                      Locked amounts stay in brackets until Admin pays them
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50/90 text-slate-600 uppercase text-[10px] font-bold tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Particular</th>
                        <th className="py-2 px-3">Reference</th>
                        <th className="py-2 px-3 text-right">DR</th>
                        <th className="py-2 px-3 text-right">CR</th>
                        <th className="py-2 px-3 text-right">Balance</th>
                        <th className="py-2 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr className="hover:bg-slate-50/60">
                        <td className="py-2 px-3 whitespace-nowrap font-medium text-slate-800">
                          {selectedLedgerBill.valueDate}
                        </td>
                        <td className="py-2 px-3">
                          <span className="font-bold text-slate-900 block leading-tight">
                            Disbursement credit - {selectedLedgerBill.lenderName}
                          </span>
                          <span className="text-[11px] text-slate-500 leading-tight">
                            Disbursement memo matched &amp; credited to folio
                          </span>
                        </td>
                        <td className="py-2 px-3 text-slate-600 font-mono text-[11px]">
                          Bill {selectedLedgerBill.billNumber}<br />UTR {selectedLedgerBill.utrReference}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-400">—</td>
                        <td className="py-2 px-3 text-right font-bold text-emerald-700">
                          ₹{selectedLedgerBill.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-slate-900">
                          ₹{selectedLedgerBill.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2 px-3 text-center whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-0.2 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Mapped
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            /* Main "Bill Mapping Status" View: All bills under their DSA */
            <div className="space-y-3.5">
              {/* 4 Summary Metric Cards for Bill Mapping Status */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <Layers className="w-3.5 h-3.5 text-[#0d7489]" />
                    <span>Total Bills under DSA</span>
                  </div>
                  <div className="mt-1 text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                    {dsaBills.length}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Originated by team DSAs
                  </div>
                </div>

                <div className="bg-white border border-emerald-200 rounded-xl p-3 shadow-2xs">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Mapped &amp; Active</span>
                  </div>
                  <div className="mt-1 text-lg sm:text-xl font-bold text-emerald-700 tracking-tight">
                    {dsaBills.filter((b) => b.status === 'mapped').length}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    ₹{dsaBills
                      .filter((b) => b.status === 'mapped')
                      .reduce((acc, b) => acc + b.amount, 0)
                      .toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>

                <div className="bg-white border border-amber-200 rounded-xl p-3 shadow-2xs">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                    <Clock className="w-3.5 h-3.5 text-amber-500" />
                    <span>Pending Approval</span>
                  </div>
                  <div className="mt-1 text-lg sm:text-xl font-bold text-amber-600 tracking-tight">
                    {dsaBills.filter((b) => b.status === 'pending_approval').length}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    ₹{dsaBills
                      .filter((b) => b.status === 'pending_approval')
                      .reduce((acc, b) => acc + b.amount, 0)
                      .toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>

                <div className="bg-white border border-rose-200 rounded-xl p-3 shadow-2xs">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                    <span>Sent Back / Action</span>
                  </div>
                  <div className="mt-1 text-lg sm:text-xl font-bold text-rose-600 tracking-tight">
                    {dsaBills.filter((b) => b.status === 'sent_back').length}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Requires DSA re-submission
                  </div>
                </div>
              </div>

              {/* Table Card with Filter Chips & Search */}
              <div className="bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden">
                {/* Search & Filter Bar */}
                <div className="p-3 sm:p-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50/60">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setBillFilter('all')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                        billFilter === 'all'
                          ? 'bg-[#0d7489] text-white shadow-2xs'
                          : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      All Bills ({dsaBills.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillFilter('mapped')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                        billFilter === 'mapped'
                          ? 'bg-emerald-700 text-white shadow-2xs'
                          : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      Mapped ({dsaBills.filter((b) => b.status === 'mapped').length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillFilter('pending')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                        billFilter === 'pending'
                          ? 'bg-amber-600 text-white shadow-2xs'
                          : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      Pending ({dsaBills.filter((b) => b.status === 'pending_approval').length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillFilter('sent_back')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                        billFilter === 'sent_back'
                          ? 'bg-rose-600 text-white shadow-2xs'
                          : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      Sent Back ({dsaBills.filter((b) => b.status === 'sent_back').length})
                    </button>
                  </div>

                  {/* Search Input */}
                  <div className="relative min-w-[220px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={billSearchQuery}
                      onChange={(e) => setBillSearchQuery(e.target.value)}
                      placeholder="Search bill, DSA, lead, UTR..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0d7489]"
                    />
                  </div>
                </div>

                {/* Table of Bills under DSA */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50/90 text-slate-600 uppercase text-[10px] font-bold tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Bill / Folio No.</th>
                        <th className="py-2.5 px-3">DSA (Originator)</th>
                        <th className="py-2.5 px-3">Customer · Lead</th>
                        <th className="py-2.5 px-3">Lender / A/c</th>
                        <th className="py-2.5 px-3 text-right">Disbursed Amount</th>
                        <th className="py-2.5 px-3">UTR Reference</th>
                        <th className="py-2.5 px-3">Mapping Status</th>
                        <th className="py-2.5 px-3 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredDsaBills.length > 0 ? (
                        filteredDsaBills.map((b) => (
                          <tr key={b.id} className="hover:bg-slate-50/60 transition">
                            {/* Bill / Folio No. */}
                            <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                              <span
                                className={`font-bold block ${
                                  b.status === 'mapped'
                                    ? 'text-slate-900 text-sm'
                                    : b.status === 'sent_back'
                                    ? 'text-rose-600 font-semibold text-xs'
                                    : 'text-amber-700 font-semibold text-xs'
                                }`}
                              >
                                {b.billNumber}
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono block">
                                {b.requestCode}
                              </span>
                            </td>

                            {/* DSA (Originator) */}
                            <td className="py-2.5 px-3 align-middle">
                              <span className="font-semibold text-slate-900 block leading-tight">
                                {b.dsaName}
                              </span>
                              <span className="text-[10px] text-slate-500 leading-tight">
                                {b.dsaRole}
                              </span>
                            </td>

                            {/* Customer · Lead */}
                            <td className="py-2.5 px-3 align-middle">
                              <span className="font-semibold text-slate-900 block leading-tight">
                                {b.customerName}
                              </span>
                              <span className="text-[11px] text-slate-500 leading-tight">
                                {b.leadNumber} · {b.caseType}
                              </span>
                            </td>

                            {/* Lender / A/c */}
                            <td className="py-2.5 px-3 align-middle">
                              <span className="font-semibold text-slate-800 block leading-tight">
                                {b.lenderName}
                              </span>
                              <span className="text-[11px] text-slate-500 font-mono leading-tight">
                                A/c {b.loanAccountNumber}
                              </span>
                            </td>

                            {/* Disbursed Amount */}
                            <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap">
                              <span className="font-bold text-slate-900 block leading-tight">
                                ₹{b.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </span>
                              {b.status === 'mapped' && (
                                <span className="text-[10px] text-emerald-700 font-medium block">
                                  avail ₹{(b.availableBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </span>
                              )}
                            </td>

                            {/* UTR Reference */}
                            <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                              <span className="font-mono text-slate-800 text-[11px] block leading-tight">
                                {b.utrReference}
                              </span>
                              <span className="text-[10px] text-slate-400 block leading-tight mt-0.5">
                                {b.valueDate}
                              </span>
                            </td>

                            {/* Mapping Status Badge */}
                            <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                              {b.status === 'mapped' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                  <span>{b.statusLabel}</span>
                                </span>
                              )}
                              {b.status === 'pending_approval' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  <Clock className="w-3 h-3 text-amber-500 shrink-0" />
                                  <span>{b.statusLabel}</span>
                                </span>
                              )}
                              {b.status === 'sent_back' && (
                                <span
                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200"
                                  title={b.sentBackReason}
                                >
                                  <AlertCircle className="w-3 h-3 text-rose-500 shrink-0" />
                                  <span>{b.statusLabel}</span>
                                </span>
                              )}
                              <span className="block text-[10px] text-slate-400 mt-0.5 leading-tight">
                                {b.statusSubtext}
                              </span>
                            </td>

                            {/* Action Button */}
                            <td className="py-2.5 px-3 align-middle text-center whitespace-nowrap">
                              {b.status === 'mapped' ? (
                                <button
                                  type="button"
                                  onClick={() => setSelectedLedgerBill(b)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-[#0d7489] text-xs font-bold transition border border-teal-200"
                                >
                                  <span>View Ledger</span>
                                  <ChevronRight className="w-3 h-3" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewDoc({
                                      url: `${API_BASE_URL}/uploads/${b.dmFileName || 'Disbursement_Memo.pdf'}`,
                                      fileName: b.dmFileName || 'Disbursement_Memo.pdf',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-semibold transition"
                                >
                                  <FileText className="w-3 h-3 text-slate-400" />
                                  <span>View DM</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-400 text-xs">
                            No bills found matching your filter criteria.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: DECIDED BY ME */}
      {activeTab === 'decided' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Requests Decided by You</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">Request Code</th>
                  <th className="py-2 px-3">Customer &amp; Loan</th>
                  <th className="py-2 px-3">Payee</th>
                  <th className="py-2 px-3 text-right">Amount</th>
                  <th className="py-2 px-3">Decision</th>
                  <th className="py-2 px-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr className="hover:bg-slate-50/50">
                  <td className="py-2 px-3 font-bold text-slate-900">RCP-1000018</td>
                  <td className="py-2 px-3">Dharmendra Saini · #4560</td>
                  <td className="py-2 px-3">HDFC Bank Ltd (**9910)</td>
                  <td className="py-2 px-3 text-right font-bold text-slate-800">₹62,000.00</td>
                  <td className="py-2 px-3">
                    <span className="px-2 py-0.2 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      Approved &amp; Forwarded
                    </span>
                  </td>
                  <td className="py-2 px-3 text-slate-500">14 Nov 2026</td>
                </tr>
                <tr className="hover:bg-slate-50/50">
                  <td className="py-2 px-3 font-bold text-slate-900">RCP-1000015</td>
                  <td className="py-2 px-3">Kavita Sharma · #4542</td>
                  <td className="py-2 px-3">Shree Ram RTO</td>
                  <td className="py-2 px-3 text-right font-bold text-slate-800">₹7,500.00</td>
                  <td className="py-2 px-3">
                    <span className="px-2 py-0.2 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                      Sent back (Missing FC)
                    </span>
                  </td>
                  <td className="py-2 px-3 text-slate-500">12 Nov 2026</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* IMAGE 3 (S3): RAISE PAYMENT REQUEST MODAL */}
      {showRaiseModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 backdrop-blur-2xs p-3">
          <div className="relative w-full max-w-lg max-h-[92vh] bg-white rounded-xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50 shrink-0">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Raise payment request</h2>
                <p className="text-[11px] text-slate-500">
                  {selectedLedgerBill?.billNumber ? `Bill ${selectedLedgerBill.billNumber}` : 'Payment Request'}{selectedLedgerBill?.leadNumber ? ` · Loan #${selectedLedgerBill.leadNumber}` : ''} · raised by you (Sales Manager)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRaiseModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleRaiseSubmit} className="p-4 space-y-3 overflow-y-auto flex-1 text-xs">
              {/* Purpose Chips */}
              <div>
                <label className="block text-slate-800 font-bold mb-1">Purpose</label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Loan closure',
                    'Customer payment',
                    'RTO charges',
                    'Seller payment',
                    'Insurance',
                    'Other',
                  ].map((p) => {
                    const isSelected = raisePurpose === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setRaisePurpose(p)}
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold transition ${
                          isSelected
                            ? 'bg-[#0d7489] text-white shadow-2xs'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Balance Calculation Box */}
              {selectedLedgerBill && (
                <div className="bg-slate-50/80 border border-slate-200 rounded-lg p-2.5 space-y-1 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Available on bill</span>
                    <span className="font-bold text-slate-900">
                      ₹{Number(selectedLedgerBill.availableBalance ?? selectedLedgerBill.billBalance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between text-rose-600 font-medium">
                    <span>This request</span>
                    <span>- ₹{(parseFloat(raiseAmount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between text-slate-900 font-bold pt-1 border-t border-slate-200">
                    <span>Available after</span>
                    <span className="text-emerald-700 font-bold">
                      ₹{Math.max(0, Number(selectedLedgerBill.availableBalance ?? selectedLedgerBill.billBalance ?? 0) - (parseFloat(raiseAmount) || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              )}

              {/* Amount & Paid to (Role) */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-800 font-bold mb-1">
                    Amount <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={raiseAmount}
                    onChange={(e) => setRaiseAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0d7489]"
                  />
                </div>
                <div>
                  <label className="block text-slate-800 font-bold mb-1">
                    Paid to (role) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={raisePaidToRole}
                    onChange={(e) => setRaisePaidToRole(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0d7489]"
                  />
                </div>
              </div>

              {/* Payee Name */}
              <div>
                <label className="block text-slate-800 font-bold mb-1">
                  Payee name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={raisePayeeName}
                  onChange={(e) => setRaisePayeeName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0d7489]"
                />
              </div>

              {/* Payment Method Tabs */}
              <div>
                <div className="flex items-center rounded-lg border border-slate-200 p-0.5 bg-slate-50 gap-1 mb-1.5">
                  <button
                    type="button"
                    onClick={() => setRaiseMethod('bank')}
                    className={`flex-1 py-1 rounded text-xs font-semibold text-center transition ${
                      raiseMethod === 'bank'
                        ? 'bg-[#0d7489] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Bank A/c
                  </button>
                  <button
                    type="button"
                    onClick={() => setRaiseMethod('qr')}
                    className={`flex-1 py-1 rounded text-xs font-semibold text-center transition ${
                      raiseMethod === 'qr'
                        ? 'bg-[#0d7489] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    QR upload
                  </button>
                  <button
                    type="button"
                    onClick={() => setRaiseMethod('link')}
                    className={`flex-1 py-1 rounded text-xs font-semibold text-center transition ${
                      raiseMethod === 'link'
                        ? 'bg-[#0d7489] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Payment link
                  </button>
                </div>

                {/* QR Upload Card */}
                {raiseMethod === 'qr' && (
                  <div className="border border-slate-200 rounded-lg p-2.5 bg-slate-50 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-teal-100 border border-teal-200 flex items-center justify-center text-[#0d7489] font-bold text-xs">
                        QR
                      </div>
                      <div>
                        <span className="font-bold text-slate-900 block leading-tight">
                          rajesh_rto_upi_qr.png
                        </span>
                        <span className="text-[10px] text-slate-500 leading-tight">
                          UPI ID rajeshrtx@okaxis · 100% match
                        </span>
                      </div>
                    </div>
                    <span className="px-2 py-0.2 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      Verified
                    </span>
                  </div>
                )}
              </div>

              {/* Uploaded Documents */}
              <div className="space-y-1">
                <div className="flex items-center justify-between p-1.5 px-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                  <div className="flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    <span className="text-slate-700">RTO_fee_receipt_RJ45CG1364.pdf</span>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700">Uploaded</span>
                </div>
                <div className="flex items-center justify-between p-1.5 px-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                  <div className="flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    <span className="text-slate-700">form35_HPN_termination.pdf</span>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700">Uploaded</span>
                </div>
              </div>

              {/* Approval Route with Hierarchy Skip */}
              <div className="space-y-1.5 pt-1.5 border-t border-slate-100">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Approval route
                </span>
                <div className="py-1.5 px-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-[10px] font-semibold text-slate-500">
                  <span className="text-emerald-700 font-bold flex items-center gap-1">
                    ● You (SM)
                  </span>
                  <span>→</span>
                  <span className="text-[#0d7489] font-bold flex items-center gap-1">
                    ● L1 auto-skipped
                  </span>
                  <span>→</span>
                  <span>○ Accountant</span>
                  <span>→</span>
                  <span>○ Admin</span>
                </div>
              </div>

              {/* Footer Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRaiseModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRaise}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0d7489] hover:bg-[#0b6173] text-white text-xs font-bold shadow-2xs transition"
                >
                  {isSubmittingRaise && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Submit to Accountant</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Send Back Reason Modal */}
      {sendBackModalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 p-3">
          <div className="bg-white rounded-xl max-w-sm w-full p-4 space-y-3 shadow-xl border border-slate-200">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              Send back request {selectedItem?.requestCode}
            </h3>
            <p className="text-xs text-slate-500">
              The request will be sent back to the initiating DSA with the amount remaining locked.
            </p>
            <textarea
              rows={3}
              required
              value={dialogReason}
              onChange={(e) => setDialogReason(e.target.value)}
              placeholder="e.g. Missing foreclosure letter, please upload and re-submit"
              className="w-full text-xs rounded-lg border border-slate-300 p-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0d7489]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSendBackModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendBack}
                className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
              >
                Confirm Send Back
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectModalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 p-3">
          <div className="bg-white rounded-xl max-w-sm w-full p-4 space-y-3 shadow-xl border border-slate-200">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              Reject request {selectedItem?.requestCode}
            </h3>
            <p className="text-xs text-slate-500">
              The request will be rejected and the locked limit released immediately back to the bill balance.
            </p>
            <textarea
              rows={3}
              required
              value={dialogReason}
              onChange={(e) => setDialogReason(e.target.value)}
              placeholder="e.g. Invalid account details / policy breach"
              className="w-full text-xs rounded-lg border border-slate-300 p-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReject}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Document Viewer Modal */}
      {previewDoc && (
        <DraggableDocumentViewer
          url={previewDoc.url}
          fileName={previewDoc.fileName}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
}