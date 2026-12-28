import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, ShieldCheck, KeyRound, Landmark, BadgeCheck, FileCheck2, RefreshCw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

// Accounts audit 2026-12-26: screens for the controls added in the backend.
//  - Awaiting UTR (C-02): plugin-submitted payments are completed only with a bank UTR.
//  - Beneficiaries (C-03): bank-verified payee register; Admin override with reason.
//  - Transaction PIN (H-04 / M-10): personal 6-digit approval PIN.
//  - PDD override checks (L-06): Finance checks SM overrides before the wallet is credited.

const inr = (v: unknown) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
const errMsg = (e: any, fallback: string) => e?.message || e?.data?.error || fallback;

function roleFlags(role?: string) {
  const r = String(role || '').toLowerCase();
  const isAdmin = ['admin', 'super_admin', 'l1_admin', 'l1 - admin', 'admin_head'].includes(r) || r.includes('admin');
  const isAccountant = !isAdmin && (['accountant', 'accountant_head', 'account_head'].includes(r) || r.includes('accountant'));
  return { isAdmin, isAccountant, isFinance: isAdmin || isAccountant };
}

function PinField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-slate-700">{label}</span>
      <Input
        type="password"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        className="w-40 font-mono tracking-widest"
      />
    </label>
  );
}

// ------------------------------------------------------------------ Awaiting UTR
function AwaitingUtrTab({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['payments-awaiting-utr'],
    queryFn: async () => (await api.get('/accountant/payments/awaiting-utr')) as any,
  });
  const rows: any[] = data?.payments || [];
  const [active, setActive] = useState<any | null>(null);
  const [utr, setUtr] = useState('');
  const [amount, setAmount] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [csv, setCsv] = useState('');
  const [reconResult, setReconResult] = useState<any[] | null>(null);

  const confirm = async () => {
    if (!active) return;
    if (!/^[A-Za-z0-9]{10,22}$/.test(utr.trim())) return toast.error('Enter the bank UTR (10–22 letters/digits).');
    if (!(Number(amount) > 0)) return toast.error('Enter the debited amount from the bank statement.');
    if (!/^\d{4}(\d{2})?$/.test(pin)) return toast.error('Enter your transaction PIN.');
    setBusy(true);
    try {
      await api.post(`/accountant/payments/${active.id}/confirm-utr`, { utr_no: utr.trim(), amount: Number(amount), mpin: pin });
      toast.success(`Payment ${active.request_id || active.id} completed with UTR ${utr.trim()}`);
      setActive(null); setUtr(''); setAmount(''); setPin('');
      await qc.invalidateQueries({ queryKey: ['payments-awaiting-utr'] });
    } catch (e) {
      toast.error(errMsg(e, 'Could not confirm the UTR'));
    } finally {
      setBusy(false);
    }
  };

  // Lines: request_code, account_number, amount, utr  (comma or tab separated, header optional)
  const reconcile = async () => {
    const entries = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
      .map((l) => l.split(/[,\t]/).map((c) => c.trim()))
      .filter((c) => c.length >= 4 && !/request/i.test(c[0]))
      .map(([request_code, account_number, amount, utr]) => ({ request_code, account_number, amount: Number(amount), utr }));
    if (!entries.length) return toast.error('Paste at least one line: request code, account number, amount, UTR');
    setBusy(true);
    try {
      const res: any = await api.post('/accountant/payments/reconcile-debits', { entries });
      setReconResult(res?.results || []);
      toast.success(`Matched ${res?.matched ?? (res?.results || []).filter((r: any) => r.matched).length} of ${entries.length}`);
      await qc.invalidateQueries({ queryKey: ['payments-awaiting-utr'] });
    } catch (e) {
      toast.error(errMsg(e, 'Reconciliation failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">
          The YES Plugin submitted these payments. They are <b>not paid</b> until the bank UTR is confirmed.
        </p>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`w-3.5 h-3.5 mr-1 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>{['Request', 'Payee', 'Account', 'Amount', 'Submitted', ''].map((h) => <th key={h} className="px-3 py-2 text-left font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {isLoading && <tr><td colSpan={6} className="p-4 text-center"><Loader2 className="w-4 h-4 animate-spin inline" /></td></tr>}
            {!isLoading && rows.length === 0 && <tr><td colSpan={6} className="p-4 text-center text-slate-500">Nothing is waiting for a UTR.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td className="px-3 py-2 font-mono">{r.request_id || `#${r.id}`}</td>
                <td className="px-3 py-2">{r.payee_name || '—'}</td>
                <td className="px-3 py-2 font-mono">{r.account_number} <span className="text-slate-400">{r.ifsc_code}</span></td>
                <td className="px-3 py-2 font-semibold">{inr(r.payout_amount)}</td>
                <td className="px-3 py-2">{r.plugin_submitted_at ? new Date(r.plugin_submitted_at).toLocaleString('en-IN') : '—'}</td>
                <td className="px-3 py-2 text-right">
                  {isAdmin && <Button size="sm" onClick={() => { setActive(r); setAmount(String(r.payout_amount || '')); }}>Confirm UTR</Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {active && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
          <p className="text-sm font-semibold">Confirm bank debit for {active.request_id || `#${active.id}`} · {inr(active.payout_amount)}</p>
          <div className="flex flex-wrap gap-4 items-end">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Bank UTR</span>
              <Input value={utr} onChange={(e) => setUtr(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 22))} className="w-64 font-mono" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Debited amount (from bank statement)</span>
              <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-48" />
            </label>
            <PinField value={pin} onChange={setPin} label="Your transaction PIN" />
            <Button onClick={confirm} disabled={busy}>{busy && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />}Complete payment</Button>
            <Button variant="outline" onClick={() => setActive(null)} disabled={busy}>Cancel</Button>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
        <p className="text-sm font-semibold">Reconcile from bank statement</p>
        <p className="text-xs text-slate-500">One debit per line: <code>request code, beneficiary account number, amount, UTR</code>. Only exact matches are completed.</p>
        <textarea
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          rows={5}
          className="w-full rounded-lg border border-slate-300 p-2 font-mono text-xs"
          placeholder="RCP-1000123, 50100012345678, 25000, YESB12345678901"
        />
        <Button size="sm" onClick={reconcile} disabled={busy}>Match debits</Button>
        {reconResult && (
          <ul className="text-xs space-y-0.5 pt-2">
            {reconResult.map((r: any, i: number) => (
              <li key={i} className={r.matched ? 'text-emerald-700' : 'text-rose-700'}>
                Line {r.index ?? i + 1}: {r.matched ? `completed payment #${r.payment_id ?? ''}` : r.reason}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Beneficiaries
const BEN_STATUS_STYLE: Record<string, string> = {
  verified: 'bg-emerald-100 text-emerald-800',
  admin_override: 'bg-sky-100 text-sky-800',
  pending: 'bg-amber-100 text-amber-800',
  failed: 'bg-rose-100 text-rose-800',
  blocked: 'bg-slate-800 text-white',
};

function BeneficiariesTab({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['beneficiaries', status],
    queryFn: async () => (await api.get(`/accountant/beneficiaries${status ? `?status=${encodeURIComponent(status)}` : ''}`)) as any,
  });
  const rows: any[] = data?.beneficiaries || [];
  const [active, setActive] = useState<any | null>(null);
  const [action, setAction] = useState<'clear' | 'block'>('clear');
  const [reason, setReason] = useState('');
  const [pin, setPin] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const verify = async (b: any) => {
    setBusyId(b.id);
    try {
      const res: any = await api.post(`/accountant/beneficiaries/${b.id}/verify`, {});
      toast.success(`Bank check: ${res?.verification_status || 'done'}${res?.holder_name_from_bank ? ` · ${res.holder_name_from_bank}` : ''}`);
      await qc.invalidateQueries({ queryKey: ['beneficiaries'] });
    } catch (e) {
      toast.error(errMsg(e, 'Bank check failed'));
    } finally {
      setBusyId(null);
    }
  };

  const override = async () => {
    if (!active) return;
    if (reason.trim().length < 10) return toast.error('Write a reason of at least 10 characters.');
    if (!/^\d{4}(\d{2})?$/.test(pin)) return toast.error('Enter your transaction PIN.');
    setBusyId(active.id);
    try {
      await api.post(`/accountant/beneficiaries/${active.id}/override`, { action, reason: reason.trim(), mpin: pin });
      toast.success(action === 'block' ? 'Beneficiary blocked' : 'Beneficiary cleared by Admin override');
      setActive(null); setReason(''); setPin('');
      await qc.invalidateQueries({ queryKey: ['beneficiaries'] });
    } catch (e) {
      toast.error(errMsg(e, 'Override failed'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        {['', 'pending', 'failed', 'verified', 'admin_override', 'blocked'].map((s) => (
          <Button key={s || 'all'} size="sm" variant={status === s ? 'default' : 'outline'} onClick={() => setStatus(s)}>
            {s ? s.replace('_', ' ') : 'All'}
          </Button>
        ))}
      </div>
      <p className="text-xs text-slate-500">
        Bank accounts are checked with the bank; the holder name must match the payee and new accounts wait out a cooling-off period.
        UPI IDs (IFSC shown as UPI) cannot be bank-checked and need an Admin to clear them once.
      </p>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>{['Account / UPI ID', 'IFSC', 'Payee', 'Name at bank', 'Match', 'Status', 'Cooling-off until', ''].map((h) => <th key={h} className="px-3 py-2 text-left font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {isLoading && <tr><td colSpan={8} className="p-4 text-center"><Loader2 className="w-4 h-4 animate-spin inline" /></td></tr>}
            {!isLoading && rows.length === 0 && <tr><td colSpan={8} className="p-4 text-center text-slate-500">No beneficiaries.</td></tr>}
            {rows.map((b) => (
              <tr key={b.id} className="border-t border-slate-100">
                <td className="px-3 py-2 font-mono">{b.account_number}</td>
                <td className="px-3 py-2 font-mono">{b.ifsc_code}</td>
                <td className="px-3 py-2">{b.last_payee_name || '—'}</td>
                <td className="px-3 py-2">{b.holder_name_from_bank || '—'}</td>
                <td className="px-3 py-2">{b.name_match_score != null ? `${Math.round(Number(b.name_match_score))}%` : '—'}</td>
                <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${BEN_STATUS_STYLE[b.verification_status] || 'bg-slate-100'}`}>{b.verification_status}</span></td>
                <td className="px-3 py-2">{b.cooling_off_until ? new Date(b.cooling_off_until).toLocaleString('en-IN') : '—'}</td>
                <td className="px-3 py-2 text-right space-x-1 whitespace-nowrap">
                  {b.ifsc_code !== 'UPI' && b.verification_status !== 'blocked' && (
                    <Button size="sm" variant="outline" disabled={busyId === b.id} onClick={() => verify(b)}>Re-check</Button>
                  )}
                  {isAdmin && <Button size="sm" variant="outline" onClick={() => { setActive(b); setAction('clear'); }}>Override…</Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {active && isAdmin && (
        <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 space-y-3">
          <p className="text-sm font-semibold">Admin decision for {active.account_number} ({active.ifsc_code})</p>
          <div className="flex gap-2">
            <Button size="sm" variant={action === 'clear' ? 'default' : 'outline'} onClick={() => setAction('clear')}>Clear for payment</Button>
            <Button size="sm" variant={action === 'block' ? 'destructive' : 'outline'} onClick={() => setAction('block')}>Block</Button>
          </div>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="Reason (min 10 characters, kept in the audit log)" className="w-full rounded-lg border border-slate-300 p-2 text-xs" />
          <div className="flex items-end gap-3">
            <PinField value={pin} onChange={setPin} label="Your transaction PIN" />
            <Button onClick={override} disabled={busyId === active.id}>Save decision</Button>
            <Button variant="outline" onClick={() => setActive(null)}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Transaction PIN
function TransactionPinTab() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!/^\d{4}(\d{2})?$/.test(current)) return toast.error('Enter your current PIN (4-digit MPIN, or your existing transaction PIN).');
    if (!/^\d{6}$/.test(next)) return toast.error('The new transaction PIN must be 6 digits.');
    if (next !== confirmPin) return toast.error('The two new PINs do not match.');
    setBusy(true);
    try {
      const res: any = await api.post('/accountant/transaction-pin', { current_pin: current, new_pin: next });
      toast.success(res?.message || 'Transaction PIN saved.');
      setCurrent(''); setNext(''); setConfirmPin('');
    } catch (e) {
      toast.error(errMsg(e, 'Could not save the PIN'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl space-y-4">
      <p className="text-sm text-slate-600">
        Payment approvals use a personal 6-digit transaction PIN, separate from your login MPIN.
        Five wrong PINs lock approvals for 30 minutes. Avoid repeated or sequential digits.
      </p>
      <div className="flex flex-wrap gap-4">
        <PinField value={current} onChange={setCurrent} label="Current PIN (login MPIN or old transaction PIN)" />
        <PinField value={next} onChange={setNext} label="New 6-digit transaction PIN" />
        <PinField value={confirmPin} onChange={setConfirmPin} label="Repeat new PIN" />
      </div>
      <Button onClick={save} disabled={busy}>{busy && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />}Save transaction PIN</Button>
    </div>
  );
}

// ------------------------------------------------------------------ PDD override checks
function OverrideChecksTab() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['earning-override-checks'],
    queryFn: async () => (await api.get('/accountant/earnings/override-checks')) as any,
  });
  const rows: any[] = data?.data || [];
  const [remarks, setRemarks] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  const decide = async (id: number, action: 'approve' | 'reject') => {
    const remark = String(remarks[id] || '').trim();
    if (remark.length < 5) return toast.error('A remark of at least 5 characters is required.');
    setBusyId(id);
    try {
      await api.post(`/accountant/earnings/${id}/override-check`, { action, remark });
      toast.success(action === 'approve' ? 'Override approved; the earning can now be paid.' : 'Override rejected.');
      await qc.invalidateQueries({ queryKey: ['earning-override-checks'] });
    } catch (e) {
      toast.error(errMsg(e, 'Could not save the decision'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">A Sales Manager overrode the PDD lock on these earnings. They are not credited until you check the proof.</p>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>{['Earning', 'Earner', 'Amount', 'SM', 'Reason', 'Proof', 'Your remark', ''].map((h) => <th key={h} className="px-3 py-2 text-left font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {isLoading && <tr><td colSpan={8} className="p-4 text-center"><Loader2 className="w-4 h-4 animate-spin inline" /></td></tr>}
            {!isLoading && rows.length === 0 && <tr><td colSpan={8} className="p-4 text-center text-slate-500">No overrides waiting.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-slate-100 align-top">
                <td className="px-3 py-2 font-mono">#{r.id}</td>
                <td className="px-3 py-2">{r.earner_name || r.user_id}</td>
                <td className="px-3 py-2 font-semibold">{inr(r.net_amount)}</td>
                <td className="px-3 py-2">{r.sm_name || r.sm_approved_by}</td>
                <td className="px-3 py-2 max-w-[220px]">{r.pdd_override_reason}</td>
                <td className="px-3 py-2">
                  {r.pdd_override_proof ? <a className="text-[#0d7489] underline" href={r.pdd_override_proof} target="_blank" rel="noopener noreferrer">Open</a> : '—'}
                </td>
                <td className="px-3 py-2">
                  <Input value={remarks[r.id] || ''} onChange={(e) => setRemarks((m) => ({ ...m, [r.id]: e.target.value }))} className="h-8 text-xs w-48" />
                </td>
                <td className="px-3 py-2 whitespace-nowrap space-x-1">
                  <Button size="sm" disabled={busyId === r.id} onClick={() => decide(r.id, 'approve')}>Approve</Button>
                  <Button size="sm" variant="destructive" disabled={busyId === r.id} onClick={() => decide(r.id, 'reject')}>Reject</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function PaymentSecurityCenter() {
  const { user } = useAuth();
  const { isAdmin, isFinance } = roleFlags(user?.role);
  const defaultTab = isFinance ? 'utr' : 'pin';

  return (
      <div className="p-4 md:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#0d7489]" />
          <h1 className="text-lg font-bold text-slate-900">Payment Security</h1>
          <Badge variant="outline" className="ml-2">Accounts controls</Badge>
        </div>
        <Tabs defaultValue={defaultTab}>
          <TabsList>
            {isFinance && <TabsTrigger value="utr"><FileCheck2 className="w-3.5 h-3.5 mr-1" />Awaiting UTR</TabsTrigger>}
            {isFinance && <TabsTrigger value="ben"><Landmark className="w-3.5 h-3.5 mr-1" />Beneficiaries</TabsTrigger>}
            {isFinance && <TabsTrigger value="pdd"><BadgeCheck className="w-3.5 h-3.5 mr-1" />PDD override checks</TabsTrigger>}
            <TabsTrigger value="pin"><KeyRound className="w-3.5 h-3.5 mr-1" />Transaction PIN</TabsTrigger>
          </TabsList>
          {isFinance && <TabsContent value="utr"><AwaitingUtrTab isAdmin={isAdmin} /></TabsContent>}
          {isFinance && <TabsContent value="ben"><BeneficiariesTab isAdmin={isAdmin} /></TabsContent>}
          {isFinance && <TabsContent value="pdd"><OverrideChecksTab /></TabsContent>}
          <TabsContent value="pin"><TransactionPinTab /></TabsContent>
        </Tabs>
      </div>
  );
}
