import { getAuthHeaders } from '@/lib/api';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  FileText,
  Loader2,
  Plus,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import type {
  RcContextCards,
  RcLoanHeader,
  RcMappingHistoryItem,
} from '@/types/rcLedger';
import {
  compressImageIfNeeded,
  formatInrExact,
  formatShortDate,
  formatShortRole,
  getApiBase,
  parseMoneyDraft,
  toIsoDateInput,
} from './rcLedgerFormatters';

interface RaiseBillMappingModalProps {
  loanHeader: RcLoanHeader;
  contextCards: RcContextCards;
  rawLoan: any;
  pendingMappingRequest?: RcMappingHistoryItem;
  onClose: () => void;
  onSuccess: () => void;
}

function formatNumberExact(amount: number): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function toNumericString(val: unknown, fallback = '0'): string {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

function parseNumericInput(val: string): number {
  const cleaned = val.replace(/,/g, '').trim();
  const n = parseFloat(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/**
 * Best-effort plain-text scan on uploaded text/uncompressed PDF DMs to hint a Bank UTR
 * when the UTR input is currently empty. Never blocks or injects fabricated numbers.
 */
async function tryExtractUtrHintFromFile(file: File): Promise<string | null> {
  if (!file.name.toLowerCase().endsWith('.pdf') && !file.type.startsWith('text/')) {
    return null;
  }
  try {
    const slice = await file.slice(0, 128 * 1024).text();
    const match = slice.match(/\bUTR(?:\s*(?:No\.?|Number|Ref|ID|#|:|-))*\s*([A-Z0-9]{10,24})\b/i);
    return match?.[1] ? match[1].toUpperCase() : null;
  } catch {
    return null;
  }
}

/**
 * Interactive RC Ledger modal for uploading the Disbursement Memo (DM) and submitting
 * an editable DM breakdown (Sanctioned, PF, Insurance, Documentation, Net disbursed, Bank UTR,
 * Value date) with live mathematical reconciliation for Accountant bill mapping.
 */
export default function RaiseBillMappingModal({
  loanHeader,
  contextCards,
  rawLoan,
  pendingMappingRequest,
  onClose,
  onSuccess,
}: RaiseBillMappingModalProps) {
  const { user } = useAuth();
  const hasMappedBill = Boolean(loanHeader.billNumber);
  const role = (user?.role || '').toLowerCase();
  const isAccountantRole =
    ['accountant', 'accountant_head', 'account_head'].includes(role) ||
    role.includes('account');
  const isAdminRole =
    ['admin', 'super_admin', 'l1_admin', 'admin_head'].includes(role) ||
    role.includes('admin');
  const isFinanceStaff = isAccountantRole || isAdminRole;

  const initialSanctioned = useMemo(() => {
    const raw =
      rawLoan?.sanction_amount ||
      rawLoan?.loan_amount ||
      contextCards.vehicleAndLoan.loanAmount ||
      0;
    return toNumericString(raw, '');
  }, [rawLoan, contextCards.vehicleAndLoan.loanAmount]);

  const initialPf = useMemo(() => toNumericString(rawLoan?.processing_fee, '0'), [rawLoan]);
  const initialInsurance = useMemo(
    () => toNumericString(rawLoan?.premium_amount ?? rawLoan?.insurance_amount, '0'),
    [rawLoan]
  );
  const initialDocs = useMemo(
    () => toNumericString(rawLoan?.doc_charges ?? rawLoan?.documentation_charges, '0'),
    [rawLoan]
  );

  const [files, setFiles] = useState<File[]>([]);
  const [sanctionedStr, setSanctionedStr] = useState<string>(initialSanctioned);
  const [pfStr, setPfStr] = useState<string>(initialPf);
  const [insuranceStr, setInsuranceStr] = useState<string>(initialInsurance);
  const [docStr, setDocStr] = useState<string>(initialDocs);
  const [netOverrideStr, setNetOverrideStr] = useState<string | null>(() => {
    const explicitNet = Number(rawLoan?.net_disbursement_amount || 0);
    if (explicitNet <= 0) return null;
    const calc =
      parseNumericInput(initialSanctioned) -
      parseNumericInput(initialPf) -
      parseNumericInput(initialInsurance) -
      parseNumericInput(initialDocs);
    return Math.abs(explicitNet - calc) > 0.01 ? toNumericString(explicitNet, '') : null;
  });

  const [bankUtr, setBankUtr] = useState<string>(() =>
    String(rawLoan?.utr_no || rawLoan?.disbursement_utr || '')
      .trim()
      .toUpperCase()
  );
  const [valueDate, setValueDate] = useState<string>(
    () =>
      toIsoDateInput(rawLoan?.disbursement_date || contextCards.team.disbursedDate) ||
      new Date().toISOString().split('T')[0]
  );
  const [remarks, setRemarks] = useState<string>('');
  const [isUnlocking, setIsUnlocking] = useState(false);

  const handleUnlockForDsa = async () => {
    // Security audit M-12: unlocking needs a written reason and the approval PIN (logged server-side).
    const reason = (remarks.trim().length >= 10 ? remarks.trim() : window.prompt('Reason for unlocking bill mapping (min 10 characters):') || '').trim();
    if (reason.length < 10) {
      toast.error('A reason of at least 10 characters is required to unlock bill mapping.');
      return;
    }
    const mpin = (window.prompt('Enter your approval PIN to unlock bill mapping:') || '').trim();
    if (!mpin) return;
    try {
      setIsUnlocking(true);
      const res = await fetch(`${getApiBase()}/accountant/loans/${loanHeader.loanId}/unlock-mapping`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({ unlock: true, reason, mpin }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to unlock bill mapping');
      toast.success('Bill mapping unlocked! DSA and Sales Manager can now upload a revised DM.');
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Error unlocking bill mapping');
    } finally {
      setIsUnlocking(false);
    }
  };

  const sanctionedNum = parseNumericInput(sanctionedStr);
  const pfNum = parseNumericInput(pfStr);
  const insuranceNum = parseNumericInput(insuranceStr);
  const docNum = parseNumericInput(docStr);
  const totalDeductions = pfNum + insuranceNum + docNum;
  const calculatedNet = Math.max(0, sanctionedNum - totalDeductions);

  const netDisbursedNum =
    netOverrideStr !== null ? parseNumericInput(netOverrideStr) : calculatedNet;
  const netDisplayStr =
    netOverrideStr !== null
      ? netOverrideStr
      : calculatedNet > 0 || sanctionedNum > 0
      ? Number.isInteger(calculatedNet)
        ? String(calculatedNet)
        : calculatedNet.toFixed(2)
      : '0';

  const expectedNet = sanctionedNum - totalDeductions;
  const reconDiff = netDisbursedNum - expectedNet;
  const isReconciled =
    sanctionedNum > 0 && Math.abs(reconDiff) < 0.01 && netDisbursedNum >= 0;

  const shortRole = formatShortRole(user?.role) || 'DSA';
  const loanAcNo = String(
    rawLoan?.loan_account_number || loanHeader.loanNumber || ''
  ).trim();
  const disbursedDateRaw =
    rawLoan?.disbursement_date || contextCards.team.disbursedDate;
  const disbursedDateLabel = disbursedDateRaw ? formatShortDate(disbursedDateRaw) : '';
  const isLoanDisbursed =
    String(loanHeader.loanStatus || '').toLowerCase() === 'disbursed' ||
    Boolean(disbursedDateRaw);

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!hasMappedBill && files.length === 0) {
        throw new Error('Please upload the Disbursement Memo (DM) file first.');
      }
      if (netDisbursedNum <= 0 && sanctionedNum <= 0) {
        throw new Error('Please verify Sanctioned / Net disbursed amount from the DM.');
      }

      const formData = new FormData();
      formData.append('loan_id', String(loanHeader.loanId));
      formData.append('txn_type', 'BILL_MAPPING_REQUEST');
      formData.append('purpose', 'REQUEST RAISED FOR BILL MAPPING');
      formData.append('bill_number', loanHeader.billNumber || '');
      formData.append('is_remap', hasMappedBill ? 'true' : 'false');
      formData.append(
        'amount',
        netDisbursedNum.toFixed(2).replace(/\.00$/, '')
      );
      formData.append(
        'sanctioned_amount',
        sanctionedNum.toFixed(2).replace(/\.00$/, '')
      );
      formData.append('pf_amount', pfNum.toFixed(2).replace(/\.00$/, ''));
      formData.append(
        'insurance_amount',
        insuranceNum.toFixed(2).replace(/\.00$/, '')
      );
      formData.append('doc_charges', docNum.toFixed(2).replace(/\.00$/, ''));
      formData.append('utr_no', bankUtr.trim().toUpperCase());
      formData.append(
        'payment_date',
        valueDate || new Date().toISOString().split('T')[0]
      );
      formData.append('credit_debit', 'debit');
      formData.append('remarks', remarks.trim());
      files.forEach((file) => formData.append('document', file));

      const res = await fetch(`${getApiBase()}/accountant/payments/request`, {
        method: 'POST',
        headers: {
          ...getAuthHeaders(),
        },
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || json.message || 'Failed to submit mapping request');
      }
      return json;
    },
    onSuccess: (resData: any) => {
      toast.success(
        resData?.message ||
          (hasMappedBill
            ? 'Bill re-mapping request submitted for Accountant verification'
            : 'Bill-mapping request sent to Accountant for verification')
      );
      onSuccess();
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Could not submit bill-mapping request');
    },
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitMutation.isPending) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitMutation.isPending]);

  const handleAddFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const rawFiles = Array.from(fileList);
    const processed = await Promise.all(rawFiles.map((f) => compressImageIfNeeded(f)));
    setFiles((prev) => [...prev, ...processed]);

    if (!bankUtr.trim()) {
      for (const f of rawFiles) {
        const hint = await tryExtractUtrHintFromFile(f);
        if (hint) {
          setBankUtr(hint);
          break;
        }
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFinanceStaff && hasMappedBill) {
      toast.error('Bill is already mapped. Only Accountant can unlock or re-map.');
      return;
    }
    if (pendingMappingRequest) {
      toast.error(
        `Request ${pendingMappingRequest.requestCode} is already pending bill mapping.`
      );
      return;
    }
    if (!hasMappedBill && files.length === 0) {
      toast.error('Please attach the Disbursement Memo (DM) file.');
      return;
    }
    if (netDisbursedNum <= 0) {
      toast.error('Net disbursed amount must be greater than ₹0.');
      return;
    }
    submitMutation.mutate();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4"
      onClick={() => !submitMutation.isPending && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="raise-mapping-modal-title"
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="raise-mapping-modal-title"
                className="text-base font-bold text-slate-900 leading-tight"
              >
                {hasMappedBill ? 'Re-Map Bill (Accountant)' : 'Raise bill-mapping request'}
              </h2>
              {hasMappedBill && loanHeader.billNumber && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#0d7489]/10 border border-[#0d7489]/20 px-2 py-0.5 text-[10px] font-bold text-[#0d7489]">
                  Current Bill: {loanHeader.billNumber}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Loan #{loanHeader.loanId}
              {loanHeader.customerName ? ` · ${loanHeader.customerName}` : ''}
              {loanHeader.lenderName && loanHeader.lenderName !== '-'
                ? ` · ${loanHeader.lenderName}`
                : ''}
              {loanHeader.caseType ? ` · ${loanHeader.caseType}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => !submitMutation.isPending && onClose()}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form
          id="rc-raise-mapping-form"
          onSubmit={handleSubmit}
          className="overflow-y-auto px-5 py-4 space-y-3.5"
        >
          {/* Disbursed Status Banner */}
          <div
            className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs ${
              isLoanDisbursed
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
          >
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
                isLoanDisbursed
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {isLoanDisbursed ? 'Disbursed' : loanHeader.loanStatus || 'Active'}
            </span>
            <span className="leading-relaxed">
              {isLoanDisbursed ? 'Marked Disbursed' : 'Loan record'}
              {disbursedDateLabel ? ` on ${disbursedDateLabel}` : ''}
              {loanHeader.lenderName && loanHeader.lenderName !== '-'
                ? ` · ${loanHeader.lenderName}`
                : ''}
              {loanAcNo ? ` loan a/c ${loanAcNo}` : ''}
            </span>
          </div>

          {/* Pending Duplicate Warning */}
          {pendingMappingRequest && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Mapping request{' '}
                <span className="font-semibold">{pendingMappingRequest.requestCode}</span> is
                already open and awaiting Accountant verification.
              </span>
            </div>
          )}

          {/* Disbursement Memo File Chips + Uploader */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1.5">
              Disbursement memo <span className="text-rose-600">*</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {files.map((file, idx) => (
                <div
                  key={`${file.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs max-w-full"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="max-w-[165px] truncate font-medium text-slate-800">
                    {file.name}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 shrink-0">
                    Uploaded
                  </span>
                  <button
                    type="button"
                    onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-rose-600 shrink-0"
                    aria-label={`Remove ${file.name}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              <label className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 hover:border-teal-600 bg-slate-50/60 hover:bg-teal-50/40 px-3 py-1.5 text-xs font-medium text-teal-700 cursor-pointer transition-colors">
                {files.length === 0 ? (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload DM / sanction letter (PDF, JPG, PNG)</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add DM page / letter</span>
                  </>
                )}
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,.docx"
                  className="hidden"
                  onChange={async (e) => {
                    await handleAddFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {/* Read from the DM (editable) Card */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">
                Read from the DM (editable)
              </span>
              <span className="text-[11px] text-slate-500">
                OCR · original file kept
              </span>
            </div>

            <div className="divide-y divide-slate-100 px-3.5">
              {/* Editable Money Breakdown Rows */}
              {[
                {
                  id: 'sanctioned',
                  label: 'Sanctioned',
                  prefix: '₹',
                  value: sanctionedStr,
                  onChange: setSanctionedStr,
                  placeholder: '0.00',
                },
                {
                  id: 'pf',
                  label: 'Processing fee',
                  prefix: '- ₹',
                  value: pfStr,
                  onChange: setPfStr,
                  placeholder: '0',
                },
                {
                  id: 'insurance',
                  label: 'Insurance',
                  prefix: '- ₹',
                  value: insuranceStr,
                  onChange: setInsuranceStr,
                  placeholder: '0',
                },
                {
                  id: 'docs',
                  label: 'Documentation',
                  prefix: '- ₹',
                  value: docStr,
                  onChange: setDocStr,
                  placeholder: '0',
                },
              ].map((field) => (
                <div key={field.id} className="py-2 flex items-center justify-between gap-3">
                  <label className="text-xs text-slate-600">{field.label}</label>
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-medium text-slate-500">{field.prefix}</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={field.value}
                      onChange={(e) => {
                        const draft = parseMoneyDraft(e.target.value);
                        if (draft !== null) field.onChange(draft);
                      }}
                      placeholder={field.placeholder}
                      className="w-32 text-right rounded-lg border border-transparent hover:border-slate-200 focus:border-teal-500 focus:bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-900 tabular-nums focus:outline-none"
                    />
                  </div>
                </div>
              ))}

              {/* Row 5: Net disbursed */}
              <div className="py-2 flex items-center justify-between gap-3 bg-slate-50/40 -mx-3.5 px-3.5">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-slate-900">Net disbursed</label>
                  {netOverrideStr !== null && (
                    <button
                      type="button"
                      onClick={() => setNetOverrideStr(null)}
                      className="text-[10px] font-semibold text-teal-700 hover:underline"
                    >
                      Auto
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-xs font-bold text-slate-800">₹</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={netDisplayStr}
                    onChange={(e) => {
                      const draft = parseMoneyDraft(e.target.value);
                      if (draft !== null) setNetOverrideStr(draft);
                    }}
                    placeholder="0.00"
                    className="w-32 text-right rounded-lg border border-transparent hover:border-slate-200 focus:border-teal-500 focus:bg-white px-2 py-1 text-xs font-bold text-slate-900 tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              {/* Row 6: Bank UTR */}
              <div className="py-2 flex items-center justify-between gap-3">
                <label className="text-xs text-slate-600">Bank UTR</label>
                <input
                  type="text"
                  value={bankUtr}
                  onChange={(e) => setBankUtr(e.target.value.toUpperCase())}
                  placeholder="Enter UTR number"
                  className="w-44 text-right rounded-lg border border-transparent hover:border-slate-200 focus:border-teal-500 focus:bg-slate-50 px-2 py-1 text-xs font-mono font-semibold text-slate-900 uppercase focus:outline-none"
                />
              </div>

              {/* Row 7: Value date */}
              <div className="py-2 flex items-center justify-between gap-3">
                <label className="text-xs text-slate-600">Value date</label>
                <input
                  type="date"
                  value={valueDate}
                  onChange={(e) => setValueDate(e.target.value)}
                  className="rounded-lg border border-transparent hover:border-slate-200 focus:border-teal-500 focus:bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-900 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* CHECK Reconciliation Strip */}
          {sanctionedNum > 0 && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs ${
                isReconciled
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}
            >
              <span
                className={`font-bold uppercase tracking-wide text-[11px] shrink-0 mt-0.5 ${
                  isReconciled ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                CHECK
              </span>
              {isReconciled ? (
                <p className="leading-relaxed">
                  {formatNumberExact(sanctionedNum)} − {formatNumberExact(totalDeductions)} ={' '}
                  {formatNumberExact(netDisbursedNum)} — the DM reconciles. The Accountant
                  matches it to an unmapped bank credit.
                </p>
              ) : (
                <div className="space-y-1">
                  <p className="leading-relaxed">
                    Expected net {formatInrExact(expectedNet)} (
                    {formatNumberExact(sanctionedNum)} − {formatNumberExact(totalDeductions)}),
                    entered {formatInrExact(netDisbursedNum)} (difference{' '}
                    {formatInrExact(Math.abs(reconDiff))}).
                  </p>
                  <button
                    type="button"
                    onClick={() => setNetOverrideStr(null)}
                    className="text-[11px] font-semibold text-teal-800 hover:underline"
                  >
                    Use {formatInrExact(Math.max(0, expectedNet))}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Remark */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1">
              Remark
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. DM received by email, or PDF password if protected"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          {/* Route Box */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 space-y-1.5">
            <p className="text-xs font-semibold text-slate-800">Route</p>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 font-semibold text-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                You ({shortRole})
              </span>
              <ChevronRight className="w-3 h-3 text-slate-400" />
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2 py-0.5 font-medium text-slate-700">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                Accountant · match &amp; map
              </span>
              <ChevronRight className="w-3 h-3 text-slate-400" />
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2 py-0.5 font-medium text-slate-700">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                Ledger credited
              </span>
            </div>
            <p className="text-[11px] text-slate-500">SLA: Accountant 1 working day</p>
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 bg-white flex items-center justify-between gap-2 shrink-0">
          <div>
            {hasMappedBill && isFinanceStaff && (
              <button
                type="button"
                disabled={isUnlocking}
                onClick={handleUnlockForDsa}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100/70 text-amber-800 text-xs font-semibold transition"
                title="Allow DSA or Sales Manager to upload a revised Disbursement Memo"
              >
                <Unlock className="w-3.5 h-3.5 text-amber-600" />
                <span>{isUnlocking ? 'Unlocking...' : 'Unlock for DSA / SM'}</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitMutation.isPending}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="rc-raise-mapping-form"
              disabled={
                submitMutation.isPending ||
                (!hasMappedBill && files.length === 0) ||
                Boolean(pendingMappingRequest) ||
                netDisbursedNum <= 0
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitMutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>{hasMappedBill ? 'Update & Re-map Bill' : 'Submit mapping request'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
