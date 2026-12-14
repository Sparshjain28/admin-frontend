import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, Send } from 'lucide-react';
import { api } from '@/lib/api';
import { BranchOption, keepOrChoose, listManagers } from '@/lib/bankManager';

// Send this application to the lender's Sales Manager. The branch decides who gets the mail;
// the server reads the address from the branch, so nothing typed here can redirect it.

interface Assignment {
  branch_id: number;
  branch_name: string;
  manager_name: string | null;
  manager_email: string | null;
  status: 'sent' | 'failed';
  error: string | null;
  created_at: string;
  assigned_by_name: string | null;
}

interface Options {
  lender: string | null;
  location_from: 'customer' | 'branch' | null;
  branches: BranchOption[];
  assignment: Assignment | null;
}

interface Props {
  loanId: string | number;
  /** Changes when the lender or branch on the loan changes, so the list is read again. */
  loanKey: string;
  isAdmin: boolean;
  onSent: () => void;
}

const field = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15';
const label = 'text-[10px] font-semibold uppercase tracking-widest text-muted-foreground';
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e || 'Something went wrong'));
const branchLabel = (b: BranchOption) => `${b.branch_name}${b.distance_km !== null ? ` · ${b.distance_km} km` : ''}`;

export default function BankManagerAssign({ loanId, loanKey, isAdmin, onSent }: Props) {
  const queryClient = useQueryClient();
  const queryKey = ['loan-bank-manager', String(loanId), loanKey];
  const { data, isLoading, error } = useQuery<Options>({
    queryKey,
    queryFn: () => api.get(`/loans/${loanId}/bank-manager`),
    retry: false,
    refetchOnWindowFocus: false,
  });

  const [managerKey, setManagerKey] = useState<string | null>(null);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [contact, setContact] = useState({ name: '', mobile: '', email: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!data) return;
    const choice = keepOrChoose(data.branches, branchId);
    setManagerKey(choice.managerKey);
    setBranchId(choice.branchId);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const branches = data?.branches ?? [];
  const managers = listManagers(branches);
  const shown = managerKey === null ? branches : branches.filter(b => b.manager_key === managerKey);
  const branch = branches.find(b => b.id === branchId) ?? null;
  const last = data?.assignment ?? null;
  const sentToThis = Boolean(last && last.status === 'sent' && branch && last.branch_id === branch.id);

  useEffect(() => {
    setContact({ name: branch?.sales_manager_name ?? '', mobile: branch?.sales_manager_mobile ?? '', email: '' });
  }, [branch?.id, branch?.sales_manager_name, branch?.sales_manager_mobile]);

  const chooseManager = (value: string) => {
    const key = value === 'choose' ? null : value.slice(2);
    setManagerKey(key);
    const own = branches.filter(b => b.manager_key === key);
    setBranchId(own.length === 1 ? own[0].id : null);
  };

  const chooseBranch = (value: string) => {
    const next = branches.find(b => b.id === Number(value)) ?? null;
    setBranchId(next?.id ?? null);
    if (next) setManagerKey(next.manager_key);
  };

  const refresh = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['loan-bank-manager', String(loanId)] }),
    queryClient.invalidateQueries({ queryKey: ['loan', String(loanId)] }),
  ]);

  const send = async () => {
    if (!branch) return;
    setBusy(true);
    try {
      const result = await api.post(`/loans/${loanId}/bank-manager`, { branchId: branch.id });
      if (result?.warning) toast.warning(result.warning);
      else toast.success(`Mail sent to ${branch.sales_manager_email}.`);
      await refresh();
      onSent();
    } catch (e) {
      toast.error(`Could not send the mail: ${errText(e)}`);
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const saveContact = async () => {
    if (!branch) return;
    setBusy(true);
    try {
      await api.put(`/loans/${loanId}/bank-manager/contact`, { branchId: branch.id, ...contact });
      toast.success('Contact saved on the branch.');
      await refresh();
    } catch (e) {
      toast.error(`Could not save the contact: ${errText(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-border bg-muted/20 p-3">
      <p className="text-xs font-bold uppercase tracking-wider text-foreground">Send to bank Sales Manager</p>

      {isLoading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={14} className="animate-spin" /> Finding branches…</p>
      ) : error ? (
        <p className="text-sm text-red-600">Could not load the branches: {errText(error)}</p>
      ) : !data?.lender ? (
        <p className="text-sm text-muted-foreground">Select a lender on this application first.</p>
      ) : branches.length === 0 ? (
        <p className="text-sm text-muted-foreground">No {data.lender} branch found for this customer. Choose a branch with Edit above.</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <p className={label}>Sales Manager</p>
              {managers.length > 1 ? (
                <select aria-label="Sales Manager" className={field} value={managerKey === null ? 'choose' : `m:${managerKey}`} onChange={e => chooseManager(e.target.value)}>
                  <option value="choose">Select manager</option>
                  {managers.map(m => <option key={m.key} value={`m:${m.key}`}>{m.label}{m.count > 1 ? ` (${m.count} branches)` : ''}</option>)}
                </select>
              ) : (
                <p className="text-sm font-semibold text-foreground">{managers[0].label}</p>
              )}
            </div>
            <div className="space-y-1">
              <p className={label}>Branch</p>
              {shown.length > 1 ? (
                <select aria-label="Branch" className={field} value={branchId ?? ''} onChange={e => chooseBranch(e.target.value)}>
                  <option value="">Select branch</option>
                  {shown.map(b => <option key={b.id} value={b.id}>{branchLabel(b)}</option>)}
                </select>
              ) : (
                <p className="text-sm font-semibold text-foreground">{shown[0] ? branchLabel(shown[0]) : '—'}</p>
              )}
            </div>
          </div>

          {branch && (
            <div className="grid gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
              <p>Mobile: <span className="font-semibold text-foreground">{branch.sales_manager_mobile || 'NA'}</span></p>
              <p className="break-all">Email: <span className="font-semibold text-foreground">{branch.sales_manager_email || 'Not added'}</span></p>
              {branch.area_sales_manager_email && (
                <p className="break-all sm:col-span-2">CC (Area Manager): <span className="font-semibold text-foreground">{branch.area_sales_manager_email}</span></p>
              )}
            </div>
          )}

          {branch && !branch.sales_manager_email && (
            isAdmin ? (
              <div className="space-y-2 rounded-lg border border-dashed border-border p-3">
                <p className="text-xs text-muted-foreground">Add the Sales Manager of this branch. It is saved on the branch for next time.</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <input aria-label="Sales Manager name" className={field} placeholder="Name" value={contact.name} onChange={e => setContact({ ...contact, name: e.target.value })} />
                  <input aria-label="Sales Manager mobile" className={field} placeholder="Mobile" inputMode="numeric" maxLength={10} value={contact.mobile} onChange={e => setContact({ ...contact, mobile: e.target.value.replace(/\D/g, '') })} />
                  <input aria-label="Sales Manager email" className={field} placeholder="Email" type="email" value={contact.email} onChange={e => setContact({ ...contact, email: e.target.value })} />
                </div>
                <button type="button" onClick={saveContact} disabled={busy || !contact.email.trim()} className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:bg-muted disabled:opacity-50">
                  Save contact
                </button>
              </div>
            ) : (
              <p className="text-xs text-amber-700">No email is added for this branch. Ask an Admin to add it.</p>
            )
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-muted-foreground">The mail carries the loan PDF and the customer documents.</p>
            <button type="button" onClick={send} disabled={busy || !branch?.sales_manager_email}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} {sentToThis ? 'Send again' : 'Send'}
            </button>
          </div>
        </>
      )}

      {last && (
        <p className={`border-t border-border pt-2 text-xs ${last.status === 'sent' ? 'text-green-700' : 'text-red-600'}`}>
          {last.status === 'sent' ? 'Sent' : 'Failed'}: {last.manager_name || last.manager_email} · {last.branch_name} · {new Date(last.created_at).toLocaleString('en-IN')}
          {last.assigned_by_name ? ` · by ${last.assigned_by_name}` : ''}{last.error ? ` · ${last.error}` : ''}
        </p>
      )}
    </div>
  );
}
