import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Receipt,
  CreditCard,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { createAndMapBillFromDm, fetchBankInflowFolios, formatINR } from './api';
import type { BillMappingRequestItem } from './types';

interface CreateBillFromDmModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: BillMappingRequestItem | null;
  onSuccess: (newBillNumber: string) => void;
}

const DEFAULT_BANK_NAMES = [
  'Yes Bank',
  'HDFC Bank',
  'ICICI Bank',
  'Axis Bank',
  'AU Small Finance Bank',
  'Kotak Mahindra Bank',
  'State Bank of India',
  'Bank of Baroda',
  'IDFC First Bank',
];

const BANK_PREFIX_MAP: Record<string, string> = {
  'Yes Bank': 'YB-',
  'HDFC Bank': 'HD-',
  'ICICI Bank': 'IC-',
  'Axis Bank': 'AX-',
  'AU Small Finance Bank': 'AU-',
  'Kotak Mahindra Bank': 'KM-',
  'State Bank of India': 'SBI-',
  'Bank of Baroda': 'BOB-',
  'IDFC First Bank': 'ID-',
};

export function getBankBillPrefix(bankName: string): string {
  if (BANK_PREFIX_MAP[bankName]) return BANK_PREFIX_MAP[bankName];
  const words = bankName.trim().split(/\s+/);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}-`.toUpperCase();
  }
  const letters = bankName.replace(/[^A-Za-z]/g, '').toUpperCase();
  return letters.length >= 2 ? `${letters.slice(0, 2)}-` : `${letters}-`;
}

/** A date from the server (YYYY-MM-DD or a full timestamp) as YYYY-MM-DD for a date input; '' if unusable. */
function toDateInputValue(value: unknown): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Next free bill number for a bank prefix, from the bills that already exist (e.g. YB-026 -> YB-027). */
export function suggestNextBillNumber(prefix: string, existingBills: string[]): string {
  if (!prefix) return '';
  const esc = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^${esc}(\\d+)$`, 'i');
  let max = 0;
  let width = 3;
  for (const bill of existingBills) {
    const m = re.exec(String(bill || '').trim());
    if (m) {
      max = Math.max(max, Number(m[1]));
      width = Math.max(width, m[1].length);
    }
  }
  return `${prefix}${String(max + 1).padStart(width, '0')}`;
}

export default function CreateBillFromDmModal({
  isOpen,
  onClose,
  request,
  onSuccess,
}: CreateBillFromDmModalProps) {
  const [submitting, setSubmitting] = useState(false);

  // Form Fields
  const [billNumber, setBillNumber] = useState('');
  const [lenderName, setLenderName] = useState('');
  const [receivingBank, setReceivingBank] = useState('Yes Bank');
  const [disbursementDate, setDisbursementDate] = useState('');
  const [utrReference, setUtrReference] = useState('');
  const [sanctionedAmount, setSanctionedAmount] = useState(0);
  const [pfAmount, setPfAmount] = useState(0);
  const [insuranceAmount, setInsuranceAmount] = useState(0);
  const [docCharges, setDocCharges] = useState(0);
  const [netDisbursed, setNetDisbursed] = useState(0);
  const [loanAccountNumber, setLoanAccountNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [remark, setRemark] = useState('');
  const [existingBills, setExistingBills] = useState<string[]>([]);

  // Auto-fill from request whenever request changes or modal opens
  useEffect(() => {
    if (request && isOpen) {
      // Everything comes from the DM details the DSA / SM sent with the bill mapping request.
      // Missing values stay empty (nothing is invented) and must be filled in by the Accountant.
      setLenderName(request.lenderName && request.lenderName !== 'N/A' ? request.lenderName : '');

      const defaultBank = DEFAULT_BANK_NAMES[0];
      setReceivingBank(defaultBank);

      // Bill number: the one already on the request (re-map), else the bank prefix until the
      // next free number is known (filled in below once the existing bills are loaded).
      const initialPrefix = getBankBillPrefix(defaultBank);
      setBillNumber(request.billNumber ? String(request.billNumber).toUpperCase() : initialPrefix);

      setCustomerName(request.customerName && request.customerName !== 'Unknown Customer' ? request.customerName : '');
      setLoanAccountNumber(request.loanAccount && request.loanAccount !== '-' ? request.loanAccount : '');
      setSanctionedAmount(Number(request.sanctionedAmount || request.netDisbursed || 0));
      setPfAmount(Number(request.pfAmount || 0));
      setInsuranceAmount(Number(request.insuranceAmount || 0));
      setDocCharges(Number(request.docCharges || 0));
      const net = Number(request.netDisbursed || 0);
      setNetDisbursed(net);

      // Value date from the DM (the date input needs YYYY-MM-DD); today if the DM has none.
      const dmDate = toDateInputValue(request.valueDate);
      setDisbursementDate(dmDate || toDateInputValue(new Date().toISOString()));

      setUtrReference(request.utrReference || '');
      setRemark('');

      let cancelled = false;
      fetchBankInflowFolios()
        .then((res) => {
          if (cancelled) return;
          const bills = (res?.folios || []).map((fo) => fo.billNumber).filter(Boolean);
          setExistingBills(bills);
          if (!request.billNumber) setBillNumber(suggestNextBillNumber(initialPrefix, bills));
        })
        .catch(() => {
          /* the prefix stays; the Accountant types the number */
        });
      return () => {
        cancelled = true;
      };
    }
  }, [request, isOpen]);

  if (!isOpen || !request) return null;

  const handleBankChange = (newBank: string) => {
    setReceivingBank(newBank);
    const newPrefix = getBankBillPrefix(newBank);
    if (existingBills.length > 0) {
      setBillNumber(suggestNextBillNumber(newPrefix, existingBills));
      return;
    }
    setBillNumber((prev) => {
      const parts = prev.split('-');
      if (parts.length >= 2) {
        const suffix = parts.slice(1).join('-');
        return `${newPrefix}${suffix}`;
      }
      return newPrefix;
    });
  };

  const isBillNumberValid =
    billNumber.trim().length > 0 &&
    !billNumber.trim().endsWith('-') &&
    billNumber.trim().includes('-');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isBillNumberValid) {
      toast.error('Please enter the bill number suffix (e.g. YB-011)');
      return;
    }
    if (!remark.trim()) {
      toast.error('Please provide a verification remark');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createAndMapBillFromDm(request.id, {
        bill_number: billNumber.trim(),
        lender_name: lenderName.trim(),
        amount: netDisbursed,
        sanctioned_amount: sanctionedAmount,
        pf_amount: pfAmount,
        insurance_amount: insuranceAmount,
        doc_charges: docCharges,
        bank_name: receivingBank,
        utr_reference: utrReference.trim() || undefined,
        disbursement_date: disbursementDate,
        customer_name: customerName,
        loan_account_number: loanAccountNumber,
        remark: remark.trim(),
      });

      toast.success(res.message || `Bill ${billNumber} created! Ready for allocation.`);
      onSuccess(res.billNumber || billNumber);
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create bill');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4">
      <div className="relative w-full max-w-2xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Sticky Header */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-100 bg-slate-50/90 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-teal-50 text-[#0d7489] border border-teal-200/80 shadow-2xs shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  Create Bill from DM
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                  <Sparkles className="w-3 h-3 text-emerald-600" />
                  DM Pre-filled
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {request.requestDisplayId || `MAP-${request.id}`} · Loan #{request.loanId} · {request.customerName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition"
            title="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
            {/* 2-Column Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Column 1: Bill & Banking */}
              <div className="space-y-3 bg-slate-50/60 p-4 rounded-xl border border-slate-200/80">
                <h3 className="font-bold text-slate-900 text-xs flex items-center gap-1.5 uppercase tracking-wider text-[10px] text-slate-600">
                  <Receipt className="w-3.5 h-3.5 text-[#0d7489]" />
                  Bill &amp; Banking Details
                </h3>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Company Receiving Bank <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={receivingBank}
                    onChange={(e) => handleBankChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0d7489]"
                  >
                    {DEFAULT_BANK_NAMES.map((bank) => (
                      <option key={bank} value={bank}>
                        {bank}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Bill Number <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={billNumber}
                    onChange={(e) => setBillNumber(e.target.value.toUpperCase())}
                    placeholder={`e.g. ${getBankBillPrefix(receivingBank)}011`}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0d7489]"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Lender Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={lenderName}
                    onChange={(e) => setLenderName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0d7489]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Disb. Date
                    </label>
                    <input
                      type="date"
                      value={disbursementDate}
                      onChange={(e) => setDisbursementDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0d7489]"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      UTR Reference
                    </label>
                    <input
                      type="text"
                      value={utrReference}
                      onChange={(e) => setUtrReference(e.target.value)}
                      placeholder="Bank UTR"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0d7489]"
                    />
                  </div>
                </div>
              </div>

              {/* Column 2: Loan & Financial Deductions */}
              <div className="space-y-3 bg-slate-50/60 p-4 rounded-xl border border-slate-200/80">
                <h3 className="font-bold text-slate-900 text-xs flex items-center gap-1.5 uppercase tracking-wider text-[10px] text-slate-600">
                  <CreditCard className="w-3.5 h-3.5 text-[#0d7489]" />
                  Loan &amp; Net Credit
                </h3>

                <div>
                  <span className="text-[11px] text-slate-500 block">Customer</span>
                  <span className="font-bold text-slate-900 text-sm">{customerName}</span>
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    Loan #{request.loanId} · A/c {loanAccountNumber || '-'}
                  </span>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-200 text-[11px]">
                  <div className="flex justify-between text-slate-600">
                    <span>Gross Sanctioned:</span>
                    <span className="font-medium text-slate-800">
                      {formatINR(sanctionedAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Processing Fee (PF):</span>
                    <span>- {formatINR(pfAmount)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Insurance:</span>
                    <span>- {formatINR(insuranceAmount)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Doc Charges:</span>
                    <span>- {formatINR(docCharges)}</span>
                  </div>
                </div>

                {/* Net Disbursed Card */}
                <div className="rounded-xl bg-teal-50 border border-teal-200 p-3 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#0d7489] block">
                      Net Disbursed / Bill Credit
                    </span>
                    <span className="text-base font-bold text-[#0d7489]">
                      {formatINR(netDisbursed)}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-[#0d7489] border border-teal-200">
                    Credit Folio
                  </span>
                </div>
              </div>
            </div>

            {/* Verification Remark */}
            <div className="space-y-1">
              <label className="block text-slate-800 font-bold text-xs">
                Verification Remark <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={2}
                required
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder="Enter notes before creating bill..."
                className="w-full text-xs rounded-xl border border-slate-300 p-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0d7489] resize-none"
              />
            </div>
          </div>

          {/* Sticky Footer Actions */}
          <div className="flex items-center justify-between px-6 py-3.5 border-t border-slate-100 bg-slate-50/80 shrink-0">
            <div className="text-xs text-slate-500">
              Net credit: <strong className="text-slate-900 font-bold">{formatINR(netDisbursed)}</strong>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !isBillNumberValid}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0d7489] hover:bg-[#0b6173] text-white text-xs font-bold shadow-xs transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Creating Bill…</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Create Bill</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}



