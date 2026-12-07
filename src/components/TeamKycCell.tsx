import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

export interface KycSummary {
  verified: boolean;
  method: string | null;
  pan: { verified: boolean; masked: string | null };
  bank: { verified: boolean; last4: string | null };
  mobile_last4: string | null;
  verified_on: string | null;
  reference: string | null;
  consent: { accepted_at: string; version: string | null } | null;
  onboarding_status: string | null;
}

const when = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Not recorded';
const done = (ok: boolean) => (ok ? 'Verified' : 'Unverified');

/** A team member's KYC in one cell: green Verified or red Unverified with the method below, details on click, and a re-KYC request for anyone unverified. */
export default function TeamKycCell({ dsaId, memberId, name, kyc }: { dsaId: string; memberId: number; name: string; kyc?: KycSummary }) {
  const [open, setOpen] = useState(false);
  const reKyc = useMutation({
    mutationFn: () => api.post(`/brokers/dsa/${dsaId}/team/${memberId}/re-kyc`, {}),
    onSuccess: (res: any) => toast.success(res.message || 'Re-KYC request sent'),
    onError: (err: any) => toast.error(err.message || 'Could not send the re-KYC request'),
  });

  if (!kyc) return <span className="text-muted-foreground">—</span>;

  const rows: [string, string][] = [
    ['KYC status', done(kyc.verified)],
    ['Method', kyc.method || 'Not recorded'],
    ['PAN', `${done(kyc.pan.verified)}${kyc.pan.masked ? ` · ${kyc.pan.masked}` : ''}`],
    ['Bank account', `${done(kyc.bank.verified)}${kyc.bank.last4 ? ` · XXXX${kyc.bank.last4}` : ''}`],
    ['Mobile', kyc.mobile_last4 ? `XXXXXX${kyc.mobile_last4}` : 'Not recorded'],
    ['Verified on', when(kyc.verified_on)],
    ['Reference', kyc.reference || 'Not recorded'],
    ['Consent', kyc.consent ? `${when(kyc.consent.accepted_at)}${kyc.consent.version ? ` · ${kyc.consent.version}` : ''}` : 'Not recorded'],
    ['Onboarding', kyc.onboarding_status ? kyc.onboarding_status.replace(/_/g, ' ') : 'Not recorded'],
  ];

  return (
    <div className="flex items-center justify-center gap-1.5">
      <button type="button" onClick={() => setOpen(true)} title="Click for details" className="flex flex-col items-center gap-0.5 cursor-pointer">
        <span
          className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
            kyc.verified ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30' : 'bg-red-500/10 text-red-600 border-red-500/30'
          }`}
        >
          {kyc.verified ? 'Verified' : 'Unverified'}
        </span>
        <span className="text-[10px] text-muted-foreground">{kyc.method || 'Not recorded'}</span>
      </button>
      {!kyc.verified && (
        <button
          type="button"
          onClick={() => reKyc.mutate()}
          disabled={reKyc.isPending || reKyc.isSuccess}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border border-border text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer"
        >
          <Send size={10} /> {reKyc.isSuccess ? 'Sent' : 'Re-KYC'}
        </button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{name}</DialogTitle>
            <DialogDescription>KYC verification summary. Identity documents and numbers are not shown.</DialogDescription>
          </DialogHeader>
          <dl className="divide-y divide-border text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-semibold text-foreground text-right capitalize">{value}</dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>
    </div>
  );
}
