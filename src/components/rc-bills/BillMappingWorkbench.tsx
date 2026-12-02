import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { openProtectedUpload, useProtectedUploadUrl } from '@/lib/protectedUpload';
import CreateBillFromDmModal from './CreateBillFromDmModal';
import {
  allocateAndMapBill,
  fetchBillMappingWorkbench,
  fetchSuggestedBills,
  fetchTallyStatus,
  formatDayMonth,
  formatINR,
  formatShortDate,
  formatShortTime,
  sendBackMappingRequest,
  updateBillMappingOcr,
} from './api';
import type {
  BillMappingRequestItem,
  BillMappingWorkbenchResponse,
  SuggestedBillItem,
  TallyStatusInfo,
} from './types';

type MappingTab = 'pending' | 'variance' | 'mapped_today' | 'all';

interface BillMappingWorkbenchProps {
  initialBillSearch?: string;
  onDataChanged?: () => void;
}

export default function BillMappingWorkbench({
  initialBillSearch = '',
  onDataChanged,
}: BillMappingWorkbenchProps) {
  const navigate = useNavigate();

  const [workbench, setWorkbench] = useState<BillMappingWorkbenchResponse | null>(null);
  const [tally, setTally] = useState<TallyStatusInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<MappingTab>('pending');
  const [reqSearch, setReqSearch] = useState('');
  const [selectedRequestId, setSelectedRequestId] = useState<number | null>(null);

  const [billSearch, setBillSearch] = useState(initialBillSearch);
  const [suggestedBills, setSuggestedBills] = useState<SuggestedBillItem[]>([]);
  const [loadingBills, setLoadingBills] = useState(false);
  const [selectedBillId, setSelectedBillId] = useState<number | null>(null);

  // Editable OCR fields state
  const [editingOcr, setEditingOcr] = useState(false);
  const [savingOcr, setSavingOcr] = useState(false);
  const [ocrForm, setOcrForm] = useState({
    lender_name: '',
    customer_name: '',
    loan_account: '',
    sanctioned_amount: '',
    pf_amount: '',
    insurance_amount: '',
    doc_charges: '',
    net_disbursed: '',
    utr_reference: '',
    value_date: '',
  });

  // Document viewer modal
  const [activeDocIndex, setActiveDocIndex] = useState(0);
  const [showDmViewer, setShowDmViewer] = useState(false);

  // Allocation panel state
  const [allocateInput, setAllocateInput] = useState('');
  const [remarkInput, setRemarkInput] = useState('');

  // Send back modal
  const [showSendBackModal, setShowSendBackModal] = useState(false);
  const [sendBackReason, setSendBackReason] = useState('');
  const [sendingBack, setSendingBack] = useState(false);

  // Allocation submission state
  const [allocating, setAllocating] = useState(false);

  // Create Bill from DM modal state
  const [createBillModalOpen, setCreateBillModalOpen] = useState(false);
  const [createBillTargetRequest, setCreateBillTargetRequest] = useState<BillMappingRequestItem | null>(null);

  const handleOpenCreateBill = (req: BillMappingRequestItem) => {
    setCreateBillTargetRequest(req);
    setCreateBillModalOpen(true);
  };

  useEffect(() => {
    if (initialBillSearch) {
      setBillSearch(initialBillSearch);
    }
  }, [initialBillSearch]);

  const loadWorkbench = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchBillMappingWorkbench();
      setWorkbench(res);
      setSelectedRequestId((prev) => {
        if (prev && res.requests.some((r) => r.id === prev)) return prev;
        const firstPending = res.requests.find((r) => r.isPending);
        return firstPending?.id || res.requests[0]?.id || null;
      });
    } catch (err) {
      const msg = (err as Error).message || 'Failed to load Bill Mapping workbench';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTally = useCallback(async () => {
    try {
      const st = await fetchTallyStatus();
      setTally(st);
    } catch {
      setTally({ tallyConnected: false, reason: 'Offline' });
    }
  }, []);

  useEffect(() => {
    void loadWorkbench();
    void loadTally();
  }, [loadWorkbench, loadTally]);

  const filteredRequests = useMemo(() => {
    if (!workbench?.requests) return [];
    const q = reqSearch.trim().toLowerCase();
    return workbench.requests.filter((r) => {
      if (activeTab === 'pending' && !r.isPending) return false;
      if (activeTab === 'variance' && !(r.isPending && r.hasVariance)) return false;
      if (activeTab === 'mapped_today' && !r.isMappedToday) return false;

      if (!q) return true;
      return (
        r.requestDisplayId.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.lenderName.toLowerCase().includes(q) ||
        String(r.loanId).includes(q) ||
        String(r.utrReference || '').toLowerCase().includes(q)
      );
    });
  }, [workbench, activeTab, reqSearch]);

  // Keep selected request visible inside active tab when switching filter tabs
  useEffect(() => {
    if (filteredRequests.length === 0) return;
    if (!filteredRequests.some((r) => r.id === selectedRequestId)) {
      setSelectedRequestId(filteredRequests[0].id);
    }
  }, [filteredRequests, selectedRequestId]);

  const selectedRequest: BillMappingRequestItem | null = useMemo(
    () => workbench?.requests.find((r) => r.id === selectedRequestId) || null,
    [workbench, selectedRequestId]
  );

  // Sync OCR edit form & document index whenever selectedRequest changes
  useEffect(() => {
    if (!selectedRequest) return;
    setEditingOcr(false);
    setActiveDocIndex(0);
    setOcrForm({
      lender_name: selectedRequest.lenderName === 'N/A' ? '' : selectedRequest.lenderName,
      customer_name: selectedRequest.customerName || '',
      loan_account: selectedRequest.loanAccount === '-' ? '' : selectedRequest.loanAccount,
      sanctioned_amount: String(selectedRequest.sanctionedAmount || ''),
      pf_amount: String(selectedRequest.pfAmount || 0),
      insurance_amount: String(selectedRequest.insuranceAmount || 0),
      doc_charges: String(selectedRequest.docCharges || 0),
      net_disbursed: String(selectedRequest.netDisbursed || ''),
      utr_reference: selectedRequest.utrReference || '',
      value_date: selectedRequest.valueDate
        ? new Date(selectedRequest.valueDate).toISOString().slice(0, 10)
        : '',
    });
  }, [selectedRequest]);

  // Load suggested bills whenever selectedRequest or billSearch changes
  const loadSuggestions = useCallback(async (requestId: number, searchStr: string) => {
    setLoadingBills(true);
    try {
      const res = await fetchSuggestedBills(requestId, searchStr);
      setSuggestedBills(res.suggestedBills);
      setSelectedBillId((prev) => {
        if (prev && res.suggestedBills.some((b) => b.id === prev)) return prev;
        return res.suggestedBills[0]?.id || null;
      });
    } catch {
      setSuggestedBills([]);
    } finally {
      setLoadingBills(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedRequest) {
      setSuggestedBills([]);
      return;
    }
    const timer = setTimeout(() => {
      void loadSuggestions(selectedRequest.id, billSearch);
    }, 200);
    return () => clearTimeout(timer);
  }, [selectedRequest, billSearch, loadSuggestions]);

  const selectedBill = useMemo(
    () => suggestedBills.find((b) => b.id === selectedBillId) || null,
    [suggestedBills, selectedBillId]
  );

  // Auto-fill suggested allocation amount & contextual remark
  useEffect(() => {
    if (!selectedRequest || !selectedBill) {
      setAllocateInput('');
      return;
    }
    const suggestedAmt = Math.min(
      Number(selectedRequest.netDisbursed || 0),
      Number(selectedBill.unmappedAmount || 0)
    );
    setAllocateInput(suggestedAmt > 0 ? String(suggestedAmt) : '');

    if (selectedBill.matchScore >= 70 && Math.abs(suggestedAmt - selectedRequest.netDisbursed) <= 1) {
      setRemarkInput(
        `DM net matches ${selectedBill.billNumber} (${[
          selectedBill.signals.amount && 'amount',
          selectedBill.signals.utr && 'UTR',
          selectedBill.signals.date && 'date',
          selectedBill.signals.lender && 'lender',
        ]
          .filter(Boolean)
          .join(', ')}).`
      );
    } else if (selectedBill.isBulk) {
      setRemarkInput(`Partial bulk allocation from ${selectedBill.billNumber} for Loan #${selectedRequest.loanId}.`);
    } else {
      setRemarkInput('');
    }
  }, [selectedRequest, selectedBill]);

  const handleSaveOcrFields = async () => {
    if (!selectedRequest) return;
    setSavingOcr(true);
    try {
      await updateBillMappingOcr(selectedRequest.id, ocrForm);
      toast.success('DM extracted fields saved (original file retained)');
      setEditingOcr(false);
      await loadWorkbench();
      await loadSuggestions(selectedRequest.id, billSearch);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to save OCR fields');
    } finally {
      setSavingOcr(false);
    }
  };

  const handleDirectMapAndApprove = async () => {
    if (!selectedRequest || !selectedBill) return;
    const allocAmt = Number(allocateInput);
    if (!Number.isFinite(allocAmt) || allocAmt <= 0) {
      toast.error('Enter a positive allocation amount');
      return;
    }
    if (allocAmt > selectedBill.unmappedAmount + 0.01) {
      toast.error('Allocation exceeds remaining unmapped balance on this bill');
      return;
    }
    if (!remarkInput.trim()) {
      toast.error('Remark is mandatory before mapping & approval');
      return;
    }

    setAllocating(true);
    try {
      const res = await allocateAndMapBill(selectedRequest.id, {
        folio_id: selectedBill.id,
        allocated_amount: allocAmt,
        remark: remarkInput.trim(),
      });
      toast.success(res.message);
      await loadWorkbench();
      onDataChanged?.();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to map & approve bill');
    } finally {
      setAllocating(false);
    }
  };

  const handleSendBackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest) return;
    if (!sendBackReason.trim()) {
      toast.error('Enter a reason for sending back the DM');
      return;
    }
    setSendingBack(true);
    try {
      const res = await sendBackMappingRequest(selectedRequest.id, sendBackReason.trim());
      toast.success(res.message);
      setShowSendBackModal(false);
      setSendBackReason('');
      await loadWorkbench();
      onDataChanged?.();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to send back mapping request');
    } finally {
      setSendingBack(false);
    }
  };

  // Live arithmetic reconciliation for the middle DM card
  const dmCalc = useMemo(() => {
    const s = editingOcr
      ? Number(ocrForm.sanctioned_amount || 0)
      : Number(selectedRequest?.sanctionedAmount || 0);
    const pf = editingOcr
      ? Number(ocrForm.pf_amount || 0)
      : Number(selectedRequest?.pfAmount || 0);
    const ins = editingOcr
      ? Number(ocrForm.insurance_amount || 0)
      : Number(selectedRequest?.insuranceAmount || 0);
    const docs = editingOcr
      ? Number(ocrForm.doc_charges || 0)
      : Number(selectedRequest?.docCharges || 0);
    const net = editingOcr
      ? Number(ocrForm.net_disbursed || 0)
      : Number(selectedRequest?.netDisbursed || 0);
    const deductions = pf + ins + docs;
    const expected = Number((s - deductions).toFixed(2));
    const diff = Number((net - expected).toFixed(2));
    return { s, deductions, net, expected, diff };
  }, [editingOcr, ocrForm, selectedRequest]);

  const allocNum = Number(allocateInput || 0);
  const remainingInSuspense = selectedBill
    ? Number((selectedBill.unmappedAmount - (Number.isFinite(allocNum) ? allocNum : 0)).toFixed(2))
    : 0;
  const varianceVsDm = selectedRequest
    ? Number(((Number.isFinite(allocNum) ? allocNum : 0) - selectedRequest.netDisbursed).toFixed(2))
    : 0;

  const counts = workbench?.counts || { pending: 0, variance: 0, mappedToday: 0, all: 0 };
  const lastSyncedTime = formatShortTime(tally?.productSyncDetails?.lastSyncedAt);

  const tabs: Array<{ id: MappingTab; label: string; count: number }> = [
    { id: 'pending', label: 'Pending', count: counts.pending },
    { id: 'variance', label: 'Variance', count: counts.variance },
    { id: 'mapped_today', label: 'Mapped today', count: counts.mappedToday },
    { id: 'all', label: 'All', count: counts.all },
  ];

  const activeDoc = selectedRequest?.documents?.[activeDocIndex] || null;
  const { url: activeDocUrl } = useProtectedUploadUrl(activeDoc?.file_path);

  return (
    <div className="space-y-3">
      {/* Compact Header Row */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-base font-bold tracking-tight text-slate-900">
            Bill Mapping
          </h1>
          <p className="text-[11px] text-slate-500">
            Match a lender DM to an unmapped bank credit. One credit can be split across many leads.
          </p>
        </div>

        <button
          type="button"
          onClick={loadTally}
          className={`inline-flex items-center gap-1.5 self-start rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
            tally?.tallyConnected
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-slate-200 bg-slate-50 text-slate-600'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              tally?.tallyConnected ? 'bg-emerald-500' : 'bg-slate-400'
            }`}
          />
          {tally?.tallyConnected
            ? `Tally Prime connected${lastSyncedTime ? ` · synced ${lastSyncedTime}` : ''}`
            : `Tally Prime offline`}
        </button>
      </div>

      {/* Filter Pills + Request Search Toolbar */}
      <div className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-slate-50/75 px-2.5 py-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? 'border-[#0d7489] bg-[#0d7489] text-white shadow-2xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100/70'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={reqSearch}
              onChange={(e) => setReqSearch(e.target.value)}
              placeholder="Search MAP id, customer, loan, UTR…"
              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#0d7489]"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadWorkbench()}
            title="Refresh mapping requests"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 3-Column Workbench */}
      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-14 text-xs text-slate-500">
          <Loader2 className="mb-2 h-6 w-6 animate-spin text-[#0d7489]" />
          Loading mapping requests…
        </div>
      ) : loadError ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/60 px-6 py-10 text-center text-xs text-rose-700">
          <AlertTriangle className="h-5 w-5" />
          <p className="font-semibold">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadWorkbench()}
            className="mt-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            Retry
          </button>
        </div>
      ) : filteredRequests.length === 0 || !selectedRequest ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-xs text-slate-500">
          No DM mapping requests in <strong className="text-slate-700">{activeTab.replace('_', ' ')}</strong>.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          {/* Column 1: Mapping Requests List */}
          <div className="lg:col-span-3 space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-xs font-semibold text-slate-800">Mapping requests</h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                {filteredRequests.length}
              </span>
            </div>
            <div className="max-h-[640px] space-y-2 overflow-y-auto pr-1">
              {filteredRequests.map((reqItem) => {
                const isSelected = reqItem.id === selectedRequest.id;
                return (
                  <button
                    key={reqItem.id}
                    type="button"
                    onClick={() => setSelectedRequestId(reqItem.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? 'border-[#0d7489] bg-teal-50/45 shadow-xs ring-1 ring-[#0d7489]/30'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold tracking-wide text-slate-600">
                        {reqItem.requestDisplayId}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {reqItem.isCompleted ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Mapped
                          </span>
                        ) : reqItem.isSentBack ? (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            Sent back
                          </span>
                        ) : (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              reqItem.agingDays > 7
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {reqItem.agingDays} d
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                      {reqItem.customerName}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      #{reqItem.loanId} · {reqItem.lenderName} · {reqItem.caseType}
                    </p>
                    <p className="mt-1.5 text-xs font-semibold text-slate-900">
                      DM net {formatINR(reqItem.netDisbursed)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      by {reqItem.initiatorName} · {formatDayMonth(reqItem.createdAt)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Column 2: Disbursement Memo · Extracted */}
          <div className="lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Disbursement memo · extracted
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    OCR Fields — editable, original kept
                  </p>
                </div>
                {!editingOcr ? (
                  <div className="flex items-center gap-1.5">
                    {!selectedRequest.isCompleted && !selectedRequest.isSentBack && (
                      <button
                        type="button"
                        onClick={() => handleOpenCreateBill(selectedRequest)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 transition shadow-2xs"
                        title="Create & Map new bill directly from this Disbursement Memo"
                      >
                        <Plus className="h-3 w-3 stroke-[2.5]" />
                        Create Bill
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate(`/loans/${selectedRequest.loanId}/payments`)}
                      className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-[#0d7489] hover:bg-teal-100 transition-colors"
                      title={`Open RC Ledger for Loan #${selectedRequest.loanId}`}
                    >
                      <ExternalLink className="h-3 w-3" />
                      RC Ledger
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingOcr(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingOcr(false)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingOcr}
                      onClick={handleSaveOcrFields}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0d7489] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0b6173] disabled:opacity-60"
                    >
                      {savingOcr ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Save className="h-3 w-3" />
                      )}
                      Save
                    </button>
                  </div>
                )}
              </div>

              {/* DM Document Preview Box */}
              <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50/75 p-3 text-center">
                {activeDoc ? (
                  <>
                    <div className="mx-auto flex max-w-xs flex-col items-center">
                      {activeDoc.file_type?.startsWith('image/') && activeDocUrl ? (
                        <img
                          src={activeDocUrl}
                          alt={activeDoc.file_name}
                          className="mb-1.5 max-h-20 rounded border border-slate-200 object-contain"
                        />
                      ) : (
                        <FileText className="mb-1 h-6 w-6 text-slate-400" />
                      )}
                      <p className="w-full truncate text-xs font-medium text-slate-700">
                        {activeDoc.file_name}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowDmViewer(true)}
                        className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#0d7489] hover:underline"
                      >
                        Open full DM
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                    {selectedRequest.documents.length > 1 && (
                      <div className="mt-2 flex flex-wrap justify-center gap-1">
                        {selectedRequest.documents.map((doc, idx) => (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => setActiveDocIndex(idx)}
                            className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                              idx === activeDocIndex
                                ? 'bg-[#0d7489] text-white'
                                : 'bg-white text-slate-600 border border-slate-200'
                            }`}
                          >
                            Doc {idx + 1}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="py-2 text-xs text-slate-400">
                    No DM file attached to this request
                  </p>
                )}
              </div>

              {/* Key-Value OCR Fields */}
              <div className="mt-2.5 divide-y divide-slate-100 text-xs">
                {[
                  {
                    key: 'lender_name',
                    label: 'Lender',
                    display: selectedRequest.lenderName,
                    type: 'text',
                  },
                  {
                    key: 'customer_name',
                    label: 'Customer',
                    display: selectedRequest.customerName.toUpperCase(),
                    type: 'text',
                    bold: true,
                  },
                  {
                    key: 'loan_account',
                    label: 'Loan a/c',
                    display: selectedRequest.loanAccount,
                    type: 'text',
                  },
                  {
                    key: 'sanctioned_amount',
                    label: 'Sanctioned',
                    display: formatINR(selectedRequest.sanctionedAmount),
                    type: 'number',
                    bold: true,
                  },
                  {
                    key: 'pf_amount',
                    label: 'Processing fee',
                    display: `− ${formatINR(selectedRequest.pfAmount)}`,
                    type: 'number',
                  },
                  {
                    key: 'insurance_amount',
                    label: 'Insurance',
                    display: `− ${formatINR(selectedRequest.insuranceAmount)}`,
                    type: 'number',
                  },
                  {
                    key: 'doc_charges',
                    label: 'Documentation',
                    display: `− ${formatINR(selectedRequest.docCharges)}`,
                    type: 'number',
                  },
                  {
                    key: 'net_disbursed',
                    label: 'Net disbursed',
                    display: formatINR(selectedRequest.netDisbursed),
                    type: 'number',
                    bold: true,
                  },
                  {
                    key: 'utr_reference',
                    label: 'UTR',
                    display: selectedRequest.utrReference || '—',
                    type: 'text',
                    mono: true,
                  },
                  {
                    key: 'value_date',
                    label: 'Value date',
                    display: formatShortDate(selectedRequest.valueDate),
                    type: 'date',
                  },
                ].map((field) => (
                  <div
                    key={field.key}
                    className="flex items-center justify-between gap-3 py-1.5"
                  >
                    <span className="text-slate-500">{field.label}</span>
                    {editingOcr ? (
                      <input
                        type={field.type}
                        step={field.type === 'number' ? '0.01' : undefined}
                        value={ocrForm[field.key as keyof typeof ocrForm]}
                        onChange={(e) =>
                          setOcrForm((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        className="w-52 rounded border border-slate-300 px-2 py-1 text-right text-xs text-slate-900 outline-none focus:border-[#0d7489]"
                      />
                    ) : (
                      <span
                        className={`text-right ${
                          field.bold ? 'font-bold text-slate-900' : 'font-medium text-slate-800'
                        } ${field.mono ? 'font-mono' : ''}`}
                      >
                        {field.display}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {/* Bottom Arithmetic CHECK Callout */}
              <div
                className={`mt-2.5 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                  dmCalc.s <= 0
                    ? 'border-slate-200 bg-slate-50 text-slate-600'
                    : Math.abs(dmCalc.diff) <= 1
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                      : 'border-amber-200 bg-amber-50/80 text-amber-900'
                }`}
              >
                <span className="mt-0.5 shrink-0 font-bold tracking-wider">CHECK</span>
                <p>
                  {dmCalc.s <= 0 ? (
                    'Sanctioned figure not extracted yet — click Edit to fill DM breakup and check reconciliation.'
                  ) : Math.abs(dmCalc.diff) <= 1 ? (
                    <>
                      {formatINR(dmCalc.s)} − {formatINR(dmCalc.deductions)} ={' '}
                      {formatINR(dmCalc.net)} · DM reconciles
                    </>
                  ) : (
                    <>
                      {formatINR(dmCalc.s)} − {formatINR(dmCalc.deductions)} ={' '}
                      {formatINR(dmCalc.expected)} vs DM net {formatINR(dmCalc.net)} (variance{' '}
                      {formatINR(Math.abs(dmCalc.diff))})
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Column 3: Suggested Bills + Allocate Panel */}
          <div className="lg:col-span-4 space-y-3">
            {/* Top Card: Suggested Bills */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Suggested bills
                </h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                  {suggestedBills.length} available
                </span>
              </div>

              <div className="relative mt-2">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={billSearch}
                  onChange={(e) => setBillSearch(e.target.value)}
                  placeholder="Search bill no, lender, UTR…"
                  className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#0d7489]"
                />
              </div>

              <div className="mt-2.5 max-h-52 space-y-2 overflow-y-auto pr-0.5">
                {loadingBills ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    <Loader2 className="mx-auto mb-1 h-4 w-4 animate-spin text-[#0d7489]" />
                    Scoring suspense bills…
                  </div>
                ) : suggestedBills.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    No unmapped suspense bills found matching your filter.
                  </div>
                ) : (
                  suggestedBills.map((bill) => {
                    const isPicked = bill.id === selectedBillId;
                    const signalItems: Array<{ label: string; ok: boolean }> = [
                      { label: 'Amount', ok: bill.signals.amount },
                      { label: 'Lender', ok: bill.signals.lender },
                      { label: 'UTR', ok: bill.signals.utr },
                      { label: 'Date', ok: bill.signals.date },
                      { label: 'Name', ok: bill.signals.name },
                    ];

                    return (
                      <button
                        key={bill.id}
                        type="button"
                        onClick={() => setSelectedBillId(bill.id)}
                        className={`w-full rounded-xl border p-2.5 text-left transition ${
                          isPicked
                            ? 'border-emerald-500 bg-emerald-50/45 shadow-xs ring-1 ring-emerald-500/25'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            {bill.billNumber} · {formatINR(bill.unmappedAmount)}
                            {bill.mappedAmount > 0 ? ' left' : ''}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              bill.matchScore >= 70
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {bill.matchScore}% match
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {bill.lenderName}
                          {bill.isBulk ? ' · bulk' : ''} · {bill.receivingAccount} ·{' '}
                          {formatDayMonth(bill.creditDate)}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {signalItems.map((sig) => (
                            <span
                              key={sig.label}
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                sig.ok
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-rose-50 text-rose-600'
                              }`}
                            >
                              {sig.label}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Bottom Card: Allocate From Selected Bill */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
              {selectedRequest.isCompleted ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    <h3 className="text-sm font-semibold">
                      Mapped to Bill {selectedRequest.billNumber || '—'}
                    </h3>
                  </div>
                  <div className="space-y-1.5 rounded-lg bg-emerald-50/70 p-3 text-xs text-slate-700">
                    <div className="flex justify-between">
                      <span>Allocated amount</span>
                      <span className="font-semibold text-slate-900">
                        {formatINR(selectedRequest.allocatedAmount ?? selectedRequest.netDisbursed)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Mapped on</span>
                      <span>{formatShortDate(selectedRequest.mappedAt)}</span>
                    </div>
                    {selectedRequest.accountantRemarks && (
                      <p className="border-t border-emerald-200/70 pt-1.5 text-[11px] text-slate-600">
                        Remark: {selectedRequest.accountantRemarks}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/loans/${selectedRequest.loanId}/payments`)}
                    className="w-full rounded-lg border border-teal-200 bg-white px-3 py-2 text-xs font-semibold text-[#0d7489] hover:bg-teal-50 transition-colors"
                  >
                    View Loan #{selectedRequest.loanId} RC Ledger
                  </button>
                </div>
              ) : selectedRequest.isSentBack ? (
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-amber-800">
                    <AlertTriangle className="h-4 w-4" />
                    Sent back to initiator
                  </div>
                  <p className="rounded-lg bg-amber-50 p-3 text-slate-700">
                    {selectedRequest.sentBackReason || 'No reason recorded'}
                  </p>
                </div>
              ) : !selectedBill ? (
                <div className="py-6 text-center text-xs text-slate-500 space-y-2.5">
                  <p>Select a suggested bank bill above to allocate credit to Loan #{selectedRequest.loanId}.</p>
                  <div>
                    <button
                      type="button"
                      onClick={() => handleOpenCreateBill(selectedRequest)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold transition shadow-2xs"
                    >
                      <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                      <span>No matching credit? Create Bill from DM</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 text-xs">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Allocate from {selectedBill.billNumber}
                  </h3>

                  <div className="space-y-1 rounded-lg bg-slate-50/80 px-2.5 py-2">
                    <div className="flex justify-between text-slate-600">
                      <span>Bill credit</span>
                      <span className="font-semibold text-slate-900">
                        {formatINR(selectedBill.creditAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Already mapped</span>
                      <span className="font-medium text-slate-800">
                        {formatINR(selectedBill.mappedAmount)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Allocate to #{selectedRequest.loanId}{' '}
                      <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                        ₹
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        value={allocateInput}
                        onChange={(e) => setAllocateInput(e.target.value)}
                        className="w-full rounded-lg border border-emerald-500 pl-7 pr-3 py-2 text-xs font-bold text-slate-900 outline-none ring-2 ring-emerald-500/15"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Remaining in suspense</span>
                      <span
                        className={`font-semibold ${
                          remainingInSuspense < -0.01 ? 'text-rose-600' : 'text-emerald-700'
                        }`}
                      >
                        {formatINR(remainingInSuspense)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Variance vs DM</span>
                      <span
                        className={`font-semibold ${
                          Math.abs(varianceVsDm) > 1 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatINR(varianceVsDm)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Remark (mandatory) <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={2}
                      value={remarkInput}
                      onChange={(e) => setRemarkInput(e.target.value)}
                      placeholder="Explain match or partial split remark…"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#0d7489]"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSendBackReason(remarkInput);
                        setShowSendBackModal(true);
                      }}
                      className="rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                    >
                      Send back
                    </button>
                    <button
                      type="button"
                      disabled={allocating || remainingInSuspense < -0.01}
                      onClick={handleDirectMapAndApprove}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d7489] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#0b6173] disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      {allocating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Map &amp; approve
                    </button>
                  </div>

                  <p className="text-[11px] leading-relaxed text-slate-500">
                    For bulk credits enter a partial amount — the rest stays unmapped on the same bill.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full DM Viewer Lightbox */}
      {showDmViewer && activeDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-[1px]">
          <div className="flex h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
              <span className="truncate text-sm font-semibold text-slate-900">
                {activeDoc.file_name}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void openProtectedUpload(activeDoc.file_path).catch(() =>
                      toast.error('Failed to open document')
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Open tab <ExternalLink className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowDmViewer(false)}
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 p-4">
              {activeDoc.file_type?.startsWith('image/') ? (
                activeDocUrl ? (
                  <img
                    src={activeDocUrl}
                    alt={activeDoc.file_name}
                    className="mx-auto max-h-full rounded shadow"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-500">
                    Loading preview...
                  </div>
                )
              ) : activeDocUrl ? (
                <iframe
                  title={activeDoc.file_name}
                  src={activeDocUrl}
                  className="h-full w-full rounded border bg-white"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-500">
                  Loading document...
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Send Back Modal */}
      {showSendBackModal && selectedRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Send back {selectedRequest.requestDisplayId}
                </h3>
                <p className="text-xs text-slate-500">
                  Notifies {selectedRequest.initiatorName} to re-upload or correct DM details.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSendBackModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSendBackSubmit} className="space-y-4 px-5 py-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-800">
                  Reason for sending back <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={sendBackReason}
                  onChange={(e) => setSendBackReason(e.target.value)}
                  placeholder="e.g. UTR mismatch with statement / illegible disbursement memo"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-amber-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSendBackModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingBack}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {sendingBack && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Send back request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Bill from DM Modal */}
      <CreateBillFromDmModal
        isOpen={createBillModalOpen}
        onClose={() => {
          setCreateBillModalOpen(false);
          setCreateBillTargetRequest(null);
        }}
        request={createBillTargetRequest}
        onSuccess={async (newBillNumber: string) => {
          await loadWorkbench();
          if (selectedRequest) {
            try {
              const res = await fetchSuggestedBills(selectedRequest.id, '');
              setSuggestedBills(res.suggestedBills);
              const found = res.suggestedBills.find((b) => b.billNumber === newBillNumber);
              if (found) {
                setSelectedBillId(found.id);
                setAllocateInput(
                  String(
                    Math.min(
                      Number(selectedRequest.netDisbursed || 0),
                      Number(found.unmappedAmount || 0)
                    )
                  )
                );
              } else if (res.suggestedBills.length > 0) {
                setSelectedBillId(res.suggestedBills[0].id);
              }
            } catch (err) {
              console.error('Failed to reload suggested bills:', err);
            }
          }
          toast.success(`Bill ${newBillNumber} created! Ready for allocation in Suggested Bills.`);
          if (onDataChanged) onDataChanged();
        }}
      />
    </div>
  );
}

