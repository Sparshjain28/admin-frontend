import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  checkFolioUtr,
  createBankCreditFolio,
  searchLoansForLinking,
} from './api';

interface NewFolioBankCreditModalProps {
  open: boolean;
  onClose: () => void;
  bankAccounts: string[];
  onCreated: () => void;
}

interface LoanSearchMatch {
  id: number;
  customer_name?: string;
  applicant_name?: string;
  loan_number?: string;
  mobile?: string;
  financier_name?: string;
}

const COMMON_LENDERS = [
  'AU Small Finance Bank',
  'Piramal Capital',
  'Hero Fincorp',
  'Tata Capital',
  'Cholamandalam',
  'HDFC Bank',
  'ICICI Bank',
  'Axis Bank',
  'Bajaj Finserv',
  'Yes Bank',
  'IDFC First Bank',
];

function getBankBillPrefix(bankName: string): string {
  const letters = String(bankName || '').replace(/[^A-Za-z]/g, '').toUpperCase();
  if (!letters) return '';
  return `${letters.slice(0, 2)}-`;
}

export default function NewFolioBankCreditModal({
  open,
  onClose,
  bankAccounts,
  onCreated,
}: NewFolioBankCreditModalProps) {
  const defaultAcct = bankAccounts[0] || 'Yes Bank';
  const [receivingAccount, setReceivingAccount] = useState(defaultAcct);
  const [customAccount, setCustomAccount] = useState('');
  const [billNumber, setBillNumber] = useState(() => getBankBillPrefix(defaultAcct));
  const [creditDate, setCreditDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState('');
  const [utrReference, setUtrReference] = useState('');
  const [lenderName, setLenderName] = useState('');
  const [remitterName, setRemitterName] = useState('');
  const [statementFile, setStatementFile] = useState<File | null>(null);

  // Live UTR check state
  const [utrStatus, setUtrStatus] = useState<{
    checking: boolean;
    unique: boolean | null;
    existingBill?: string;
  }>({ checking: false, unique: null });

  // Optional loan link search
  const [leadQuery, setLeadQuery] = useState('');
  const [leadResults, setLeadResults] = useState<LoanSearchMatch[]>([]);
  const [searchingLead, setSearchingLead] = useState(false);
  const [selectedLead, setSelectedLead] = useState<LoanSearchMatch | null>(null);

  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const initialAcct = bankAccounts[0] || 'Yes Bank';
    setReceivingAccount(initialAcct);
    setCustomAccount('');
    setBillNumber(getBankBillPrefix(initialAcct));
    setCreditDate(new Date().toISOString().slice(0, 10));
    setAmount('');
    setUtrReference('');
    setLenderName('');
    setRemitterName('');
    setStatementFile(null);
    setUtrStatus({ checking: false, unique: null });
    setLeadQuery('');
    setLeadResults([]);
    setSelectedLead(null);
  }, [open, bankAccounts]);

  // Debounced live UTR uniqueness validation
  useEffect(() => {
    const trimmed = utrReference.trim();
    if (!open || trimmed.length < 4) {
      setUtrStatus({ checking: false, unique: null });
      return;
    }

    let cancelled = false;
    setUtrStatus({ checking: true, unique: null });
    const timer = setTimeout(async () => {
      try {
        const res = await checkFolioUtr(trimmed);
        if (!cancelled) {
          setUtrStatus({
            checking: false,
            unique: res.unique,
            existingBill: res.existingFolio?.bill_number,
          });
        }
      } catch {
        if (!cancelled) setUtrStatus({ checking: false, unique: null });
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [utrReference, open]);

  // Debounced optional lead search
  useEffect(() => {
    const q = leadQuery.trim();
    if (!open || selectedLead || q.length < 2) {
      setLeadResults([]);
      return;
    }

    let cancelled = false;
    setSearchingLead(true);
    const timer = setTimeout(async () => {
      try {
        const matches = await searchLoansForLinking(q);
        if (!cancelled) setLeadResults(matches.slice(0, 8));
      } catch {
        if (!cancelled) setLeadResults([]);
      } finally {
        if (!cancelled) setSearchingLead(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [leadQuery, selectedLead, open]);

  if (!open) return null;

  const effectiveAccount =
    receivingAccount === '__custom__' ? customAccount.trim() : receivingAccount;

  const applyBankPrefix = (prevBankName: string, nextBankName: string) => {
    const prevPrefix = getBankBillPrefix(prevBankName);
    const nextPrefix = getBankBillPrefix(nextBankName);
    setBillNumber((current) => {
      const trimmed = current.trim().toUpperCase();
      if (!trimmed || /^[A-Z]{1,2}-$/.test(trimmed)) {
        return nextPrefix;
      }
      if (prevPrefix && trimmed.startsWith(prevPrefix)) {
        return `${nextPrefix}${trimmed.slice(prevPrefix.length)}`;
      }
      return current;
    });
  };

  const handleReceivingAccountChange = (nextAcct: string) => {
    const prevAcct = receivingAccount === '__custom__' ? customAccount : receivingAccount;
    const nextEffective = nextAcct === '__custom__' ? customAccount : nextAcct;
    setReceivingAccount(nextAcct);
    applyBankPrefix(prevAcct, nextEffective);
  };

  const handleCustomAccountChange = (nextCustom: string) => {
    const prevCustom = customAccount;
    setCustomAccount(nextCustom);
    if (receivingAccount === '__custom__') {
      applyBankPrefix(prevCustom, nextCustom);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveAccount) {
      toast.error('Please choose or enter a receiving bank account');
      return;
    }
    if (!billNumber.trim() || billNumber.trim().endsWith('-')) {
      toast.error('Please enter a complete bill number');
      return;
    }
    const amtNum = Number(amount);
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      toast.error('Enter a valid credit amount');
      return;
    }
    if (!utrReference.trim()) {
      toast.error('Bank UTR / reference is required');
      return;
    }
    if (utrStatus.unique === false) {
      toast.error(`Duplicate UTR — already used on ${utrStatus.existingBill || 'another bill'}`);
      return;
    }
    if (!lenderName.trim()) {
      toast.error('Lender name is required');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('receiving_account', effectiveAccount);
      formData.append('bill_number', billNumber.trim());
      formData.append('credit_date', creditDate);
      formData.append('amount', String(amtNum));
      formData.append('utr_reference', utrReference.trim());
      formData.append('lender_name', lenderName.trim());
      if (remitterName.trim()) formData.append('remitter_name', remitterName.trim());
      if (selectedLead) formData.append('loan_id', String(selectedLead.id));
      if (statementFile) formData.append('documents', statementFile);

      const res = await createBankCreditFolio(formData);
      toast.success(res.message || 'Bill created');
      onCreated();
      onClose();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to create bill');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
      <form
        onSubmit={handleSubmit}
        className="relative flex w-full max-w-[440px] max-h-[82vh] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl"
      >
        {/* Sticky Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-3">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-slate-900">
              New bill · bank credit
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Creates an active suspense bill ready for Bill Mapping.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Portrait Form Body */}
        <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3">
          {/* Receiving Bank Account & Bill Number */}
          <div className="grid grid-cols-12 gap-2.5">
            <div className="col-span-7">
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Receiving bank (Tally ledger) <span className="text-rose-500">*</span>
              </label>
              <select
                value={receivingAccount}
                onChange={(e) => handleReceivingAccountChange(e.target.value)}
                className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-800 outline-none transition focus:border-[#0d7489] focus:ring-2 focus:ring-[#0d7489]/15"
              >
                {bankAccounts.map((acct) => (
                  <option key={acct} value={acct}>
                    {acct}
                  </option>
                ))}
                <option value="__custom__">+ Custom bank ledger…</option>
              </select>
            </div>

            <div className="col-span-5">
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Bill number <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value.toUpperCase())}
                placeholder="Enter bill number"
                className="h-8 w-full rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 outline-none transition focus:border-[#0d7489] focus:ring-2 focus:ring-[#0d7489]/15"
              />
            </div>
          </div>

          {receivingAccount === '__custom__' && (
            <input
              type="text"
              value={customAccount}
              onChange={(e) => handleCustomAccountChange(e.target.value)}
              placeholder="e.g. HDFC Bank"
              className="h-8 w-full rounded-lg border border-slate-200 px-2.5 text-xs text-slate-800 outline-none focus:border-[#0d7489] focus:ring-2 focus:ring-[#0d7489]/15"
            />
          )}

          {/* Credit Date & Amount */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Credit date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={creditDate}
                onChange={(e) => setCreditDate(e.target.value)}
                className="h-8 w-full rounded-lg border border-slate-200 px-2.5 text-xs text-slate-800 outline-none transition focus:border-[#0d7489] focus:ring-2 focus:ring-[#0d7489]/15"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Amount <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500">
                  ₹
                </span>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="4,38,200.00"
                  className="h-8 w-full rounded-lg border border-slate-200 pl-6 pr-2.5 text-xs font-semibold text-slate-900 outline-none transition focus:border-[#0d7489] focus:ring-2 focus:ring-[#0d7489]/15"
                />
              </div>
            </div>
          </div>

          {/* Bank UTR / reference */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
              Bank UTR / reference <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={utrReference}
              onChange={(e) => setUtrReference(e.target.value.toUpperCase())}
              placeholder="AUBLN26309118820"
              className={`h-8 w-full rounded-lg border px-2.5 font-mono text-xs text-slate-900 outline-none transition ${
                utrStatus.unique === true
                  ? 'border-emerald-500 ring-2 ring-emerald-500/15'
                  : utrStatus.unique === false
                    ? 'border-rose-500 ring-2 ring-rose-500/15'
                    : 'border-slate-200 focus:border-[#0d7489] focus:ring-2 focus:ring-[#0d7489]/15'
              }`}
            />
            {utrStatus.checking && (
              <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-500">
                <Loader2 className="h-3 w-3 animate-spin" /> Checking UTR uniqueness…
              </p>
            )}
            {!utrStatus.checking && utrStatus.unique === true && (
              <p className="mt-1 flex items-center gap-1 text-[10px] font-medium text-emerald-600">
                <CheckCircle2 className="h-3 w-3 shrink-0" />
                Unique — no existing bill has this UTR
              </p>
            )}
            {!utrStatus.checking && utrStatus.unique === false && (
              <p className="mt-1 flex items-center gap-1 text-[10px] font-medium text-rose-600">
                <AlertCircle className="h-3 w-3 shrink-0" />
                Duplicate UTR — already recorded on bill {utrStatus.existingBill || ''}
              </p>
            )}
          </div>

          {/* Lender & Remitter */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Lender <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                list="common-lenders-list"
                value={lenderName}
                onChange={(e) => setLenderName(e.target.value)}
                placeholder="AU Small Finance Bank"
                className="h-8 w-full rounded-lg border border-slate-200 px-2.5 text-xs text-slate-800 outline-none transition focus:border-[#0d7489] focus:ring-2 focus:ring-[#0d7489]/15"
              />
              <datalist id="common-lenders-list">
                {COMMON_LENDERS.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Remitter (statement)
              </label>
              <input
                type="text"
                value={remitterName}
                onChange={(e) => setRemitterName(e.target.value)}
                placeholder="AUSFB AUTO DISB"
                className="h-8 w-full rounded-lg border border-slate-200 px-2.5 text-xs text-slate-800 outline-none transition focus:border-[#0d7489] focus:ring-2 focus:ring-[#0d7489]/15"
              />
            </div>
          </div>

          {/* Link to a lead now (optional) */}
          <div className="relative">
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
              Link to a lead now <span className="font-normal text-slate-400">(optional)</span>
            </label>
            {selectedLead ? (
              <div className="flex h-8 items-center justify-between rounded-lg border border-teal-200 bg-teal-50/70 px-2.5 text-xs text-slate-800">
                <span className="truncate">
                  <strong className="font-semibold">#{selectedLead.id}</strong> ·{' '}
                  {selectedLead.customer_name || selectedLead.applicant_name || 'Customer'}
                  {selectedLead.financier_name ? ` · ${selectedLead.financier_name}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLead(null);
                    setLeadQuery('');
                  }}
                  className="ml-2 shrink-0 text-slate-500 hover:text-slate-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={leadQuery}
                    onChange={(e) => setLeadQuery(e.target.value)}
                    placeholder="Search customer, mobile, loan no…"
                    className="h-8 w-full rounded-lg border border-slate-200 pl-8 pr-7 text-xs text-slate-800 outline-none transition focus:border-[#0d7489] focus:ring-2 focus:ring-[#0d7489]/15"
                  />
                  {searchingLead && (
                    <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-slate-400" />
                  )}
                </div>
                {leadResults.length > 0 && (
                  <div className="mt-1 max-h-32 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                    {leadResults.map((lead) => (
                      <button
                        key={lead.id}
                        type="button"
                        onClick={() => {
                          setSelectedLead(lead);
                          setLeadResults([]);
                        }}
                        className="flex w-full items-center justify-between border-b border-slate-100 px-2.5 py-1.5 text-left text-xs last:border-none hover:bg-slate-50"
                      >
                        <span className="truncate font-medium text-slate-900">
                          #{lead.id} · {lead.customer_name || lead.applicant_name || 'Customer'}
                        </span>
                        <span className="ml-2 shrink-0 text-[10px] text-slate-500">
                          {lead.loan_number || lead.mobile || lead.financier_name || ''}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
            <p className="mt-0.5 text-[10px] text-slate-400">
              Leave empty to wait in suspense for a DM mapping request.
            </p>
          </div>

          {/* Bank Statement Screenshot / Proof */}
          <div>
            {statementFile ? (
              <div className="flex h-8 items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700">
                <div className="flex min-w-0 items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 shrink-0 text-[#0d7489]" />
                  <span className="truncate font-medium">{statementFile.name}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                    Ready
                  </span>
                  <button
                    type="button"
                    onClick={() => setStatementFile(null)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <label className="flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-3 text-[11px] font-medium text-slate-600 transition hover:border-[#0d7489] hover:bg-teal-50/30 hover:text-[#0d7489]">
                <Upload className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Attach bank statement screenshot (optional)</span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => setStatementFile(e.target.files?.[0] || null)}
                />
              </label>
            )}
          </div>

          {/* Compact TALLY Accounting Preview Bar */}
          <div className="flex items-start gap-2 rounded-lg border border-teal-200/80 bg-teal-50/50 px-2.5 py-1.5 text-[11px] text-slate-700">
            <span className="mt-0.5 shrink-0 rounded bg-[#0d7489]/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[#0d7489]">
              TALLY
            </span>
            <p className="leading-snug">
              On create:{' '}
              <span className="font-medium text-slate-900">
                Dr {effectiveAccount || 'Bank A/c'} / Cr Suspense – Unmapped receipts
              </span>
            </p>
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || utrStatus.unique === false}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d7489] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0b6173] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Create bill
          </button>
        </div>
      </form>
    </div>
  );
}

