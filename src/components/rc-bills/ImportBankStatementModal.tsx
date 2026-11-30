import { useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatINR, importBankStatementEntries } from './api';

interface ParsedStatementRow {
  credit_date: string;
  utr_reference: string;
  amount: number;
  lender_name: string;
  remitter_name?: string;
  is_bulk?: boolean;
}

interface ImportBankStatementModalProps {
  open: boolean;
  onClose: () => void;
  bankAccounts: string[];
  onImported: () => void;
}

function normalizeDateString(raw: string): string {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, dd, mm, yyyy] = dmy;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return s;
}

function parseStatementCsv(text: string): ParsedStatementRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const rows: ParsedStatementRow[] = [];
  const startIdx = lines[0].toLowerCase().includes('utr') || lines[0].toLowerCase().includes('credit')
    ? 1
    : 0;

  for (let i = startIdx; i < lines.length; i += 1) {
    const parts = lines[i].split(',').map((p) => p.replace(/^"|"$/g, '').trim());
    if (parts.length < 4) continue;
    // Columns: credit_date, utr_reference, amount, lender_name, remitter_name?, is_bulk?
    const creditDate = normalizeDateString(parts[0]);
    const utr = parts[1];
    const amt = Number(parts[2].replace(/[₹,\s]/g, ''));
    const lender = parts[3];
    const remitter = parts[4] || '';
    const isBulk = String(parts[5] || '').toLowerCase() === 'true' ||
      lender.toLowerCase().includes('bulk');
    if (creditDate && utr && Number.isFinite(amt) && amt > 0 && lender) {
      rows.push({
        credit_date: creditDate,
        utr_reference: utr,
        amount: amt,
        lender_name: lender,
        remitter_name: remitter || undefined,
        is_bulk: isBulk,
      });
    }
  }
  return rows;
}

export default function ImportBankStatementModal({
  open,
  onClose,
  bankAccounts,
  onImported,
}: ImportBankStatementModalProps) {
  const [receivingAccount, setReceivingAccount] = useState(
    bankAccounts[0] || 'Yes Bank'
  );
  const [fileName, setFileName] = useState('bank-statement.csv');
  const [rawText, setRawText] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedStatementRow[]>([]);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleFilePick = async (file: File | null) => {
    if (!file) return;
    setFileName(file.name);
    const content = await file.text();
    setRawText(content);
    setParsedRows(parseStatementCsv(content));
  };

  const handleRawChange = (val: string) => {
    setRawText(val);
    setParsedRows(parseStatementCsv(val));
  };

  const downloadTemplate = () => {
    const csv = [
      'credit_date,utr_reference,amount,lender_name,remitter_name,is_bulk',
      '2026-11-05,AUBLN26309118820,438200,AU Small Finance Bank,AUSFB AUTO DISB,false',
      '2026-09-25,HDFCN26268011873,1000000,Hero Fincorp,HERO FINCORP LTD,true',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bank-statement-bills-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async () => {
    if (parsedRows.length === 0) {
      toast.error('Upload a CSV or paste valid bank statement rows first');
      return;
    }
    setSubmitting(true);
    try {
      const res = await importBankStatementEntries({
        file_name: fileName,
        receiving_account: receivingAccount,
        entries: parsedRows,
      });
      if (res.skippedDuplicates > 0) {
        toast.warning(res.message);
      } else {
        toast.success(res.message);
      }
      onImported();
      onClose();
    } catch (err) {
      toast.error((err as Error).message || 'Statement import failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
      <div className="flex w-full max-w-2xl max-h-[86vh] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-slate-50/60 px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900">
              Import bank statement
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Batch create suspense bills from CSV. Duplicate UTRs are automatically skipped.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Receiving bank account (Tally ledger)
              </label>
              <select
                value={receivingAccount}
                onChange={(e) => setReceivingAccount(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-[#0d7489]"
              >
                {bankAccounts.map((acct) => (
                  <option key={acct} value={acct}>
                    {acct}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end gap-2">
              <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                <Upload className="h-3.5 w-3.5 text-[#0d7489]" />
                <span>Upload CSV file</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
                />
              </label>
              <button
                type="button"
                onClick={downloadTemplate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Template
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              CSV content (`credit_date, utr_reference, amount, lender_name, remitter_name, is_bulk`)
            </label>
            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => handleRawChange(e.target.value)}
              placeholder="2026-11-05,AUBLN26309118820,438200,AU Small Finance Bank,AUSFB AUTO DISB,false"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-800 outline-none focus:border-[#0d7489]"
            />
          </div>

          {parsedRows.length > 0 ? (
            <div className="max-h-48 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">UTR</th>
                    <th className="px-3 py-2">Lender · Remitter</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parsedRows.map((r, i) => (
                    <tr key={`${r.utr_reference}-${i}`} className="hover:bg-slate-50/70">
                      <td className="px-3 py-1.5 text-slate-700">{r.credit_date}</td>
                      <td className="px-3 py-1.5 font-mono text-slate-800">{r.utr_reference}</td>
                      <td className="px-3 py-1.5 text-slate-700">
                        {r.lender_name}
                        {r.remitter_name && (
                          <span className="ml-1 text-slate-400">· {r.remitter_name}</span>
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-right font-semibold text-slate-900">
                        {formatINR(r.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 py-3 text-xs text-slate-500">
              <FileSpreadsheet className="h-4 w-4 text-slate-400" />
              <span>Upload or paste CSV lines above to preview credits before importing.</span>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Each imported UTR enters active suspense ready for Bill Mapping so duplicates are rejected without deleting prior entries.
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || parsedRows.length === 0}
            onClick={handleImport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d7489] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0b6173] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Import {parsedRows.length > 0 ? `${parsedRows.length} entries` : ''}
          </button>
        </div>
      </div>
    </div>
  );
}

