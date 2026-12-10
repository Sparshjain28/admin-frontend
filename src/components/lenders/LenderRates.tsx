import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { getJson, errorText } from '@/components/serviceAreaApi';
import { Panel, SectionTitle, PrimaryButton, Loading, muted } from './lenderUi';

// Product rates & tenures of a lender (moved here from the old Bank form). Read by the BRE / Find My Lender.

type RateKey = 'min_rate' | 'racc_rate' | 'min_tenure' | 'max_tenure' | 'max_loan_amount' | 'ltv_percent' | 'min_cibil_score' | 'max_foir_percent';
type Row = { product_name: string } & Record<RateKey, string>;

const COLUMNS: { key: RateKey; label: string; int?: boolean }[] = [
  { key: 'min_rate', label: 'Min rate (%)' },
  { key: 'racc_rate', label: 'RACC rate (%)' },
  { key: 'min_tenure', label: 'Min tenure (m)', int: true },
  { key: 'max_tenure', label: 'Max tenure (m)', int: true },
  { key: 'max_loan_amount', label: 'Max loan (₹)' },
  { key: 'ltv_percent', label: 'LTV (%)' },
  { key: 'min_cibil_score', label: 'Min CIBIL', int: true },
  { key: 'max_foir_percent', label: 'Max FOIR (%)' },
];

const toText = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export default function LenderRates({ lenderId }: { lenderId: number }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getJson(`/banks/${lenderId}/product-rates`)
      .then((data: Record<string, unknown>[]) => {
        if (cancelled || !Array.isArray(data)) return;
        setRows(data.map(r => ({
          product_name: String(r.product_name),
          ...Object.fromEntries(COLUMNS.map(c => [c.key, toText(r[c.key])])),
        }) as Row));
      })
      .catch(e => toast.error(errorText(e, 'Could not load the rates.')))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [lenderId]);

  const setCell = (index: number, key: RateKey, value: string) => {
    if (value !== '' && !/^\d*\.?\d*$/.test(value)) return;
    setRows(prev => prev.map((r, i) => (i === index ? { ...r, [key]: value } : r)));
  };

  const save = async () => {
    setSaving(true);
    try {
      const rates = rows.map(r => ({
        product_name: r.product_name,
        ...Object.fromEntries(COLUMNS.map(c => [c.key, r[c.key] === '' ? null : c.int ? parseInt(r[c.key], 10) : parseFloat(r[c.key])])),
      }));
      await getJson(`/banks/${lenderId}/product-rates`, { method: 'PUT', body: JSON.stringify({ rates }) });
      toast.success('Rates saved.');
    } catch (e) {
      toast.error(errorText(e, 'Could not save the rates.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionTitle size="md">Product rates &amp; tenures</SectionTitle>
          <p className={`text-[13px] ${muted}`}>Used by the eligibility engine and Find My Lender.</p>
        </div>
        <PrimaryButton onClick={save} busy={saving} disabled={loading || rows.length === 0}>Save rates</PrimaryButton>
      </div>
      {loading ? <Loading /> : rows.length === 0 ? <p className={`text-sm ${muted}`}>No products to rate.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-[13px]">
            <thead>
              <tr className={`border-b border-border ${muted}`}>
                <th className="py-2 pr-3 font-semibold">Product</th>
                {COLUMNS.map(c => <th key={c.key} className="px-1 py-2 font-semibold">{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.product_name} className="border-b border-border last:border-0">
                  <td className="py-2 pr-3 font-semibold">{row.product_name}</td>
                  {COLUMNS.map(c => (
                    <td key={c.key} className="px-1 py-2">
                      <input value={row[c.key]} onChange={e => setCell(i, c.key, e.target.value)} inputMode="decimal"
                        aria-label={`${row.product_name} ${c.label}`}
                        className="h-9 w-full min-w-[80px] rounded-md border border-border px-2 outline-none focus:border-primary" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
