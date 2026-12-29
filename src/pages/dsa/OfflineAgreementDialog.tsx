import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, FileText, Loader2, Upload } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { fetchAgreementPdfUrl, openDsaFile, saveOfflineAgreement } from '@/pages/dsa/dsaFiles';

// The agreement was signed on paper: the team uploads the signed copy with its details. Two screens: fill in, then check everything
// next to the PDF before saving. The backend (utils/dsaOfflineAgreement.js) has the same rules and the last word.

export type OfflineAgreementInfo = {
  mode: 'new' | 'edit' | 'complete' | null;
  needs_board_resolution: boolean;
  defaults: { firm_name: string | null; signer_name: string; signer_role: string; place: string; finonest_name: string; finonest_role: string };
  saved: null | {
    signed_on: string; signer_name: string; signer_role: string; place: string; finonest_signatory: { name: string; role: string };
    stamp: { number: string; amount: number; date: string }; reason: string; original_location: string; witnesses: string[];
    board_resolution_file_id: number | null; recorded_at: string; recorded_by_name: string | null;
  };
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  app: { id: number; agreement?: { method?: string; file_id?: number | null } | null };
  info: OfflineAgreementInfo;
  onSaved: () => void;
};

const EMPTY = {
  signer_name: '', signer_role: '', place: '', finonest_name: '', finonest_role: '', signed_on: '', stamp_number: '', stamp_amount: '', stamp_date: '',
  reason: '', original_location: '', witness_1: '', witness_2: '',
};
type Form = typeof EMPTY;
type Errors = Partial<Record<keyof Form | 'document' | 'board_resolution' | 'confirmed', string>>;

const REQUIRED: Partial<Record<keyof Form, string>> = {
  signer_name: 'Signed by', signer_role: 'Role of the signer', place: 'Place of signing', finonest_name: 'Finonest signatory', finonest_role: 'Role',
  signed_on: 'Date of signing', stamp_number: 'Stamp number', stamp_amount: 'Stamp amount', stamp_date: 'Stamp date', reason: 'Reason',
  original_location: 'Where the original is kept',
};
const MAX_BYTES = 10 * 1024 * 1024;
const REASONS = ['Mobile number is not linked to Aadhaar', 'Aadhaar eSign did not work', 'Signed in person at the office'];
const todayInIndia = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
const showDate = (d: string) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');

const startValues = ({ defaults, saved }: OfflineAgreementInfo): Form => ({
  ...EMPTY,
  signer_name: defaults.signer_name, signer_role: defaults.signer_role, place: defaults.place, finonest_name: defaults.finonest_name, finonest_role: defaults.finonest_role,
  ...(saved && {
    signer_name: saved.signer_name, signer_role: saved.signer_role, place: saved.place, finonest_name: saved.finonest_signatory.name, finonest_role: saved.finonest_signatory.role,
    signed_on: saved.signed_on, stamp_number: saved.stamp.number, stamp_amount: String(saved.stamp.amount), stamp_date: saved.stamp.date,
    reason: saved.reason, original_location: saved.original_location, witness_1: saved.witnesses[0] || '', witness_2: saved.witnesses[1] || '',
  }),
});

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-border p-3">
      <b className="text-xs text-foreground">{title}</b>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
      <div className="mt-2 grid gap-3 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function OfflineAgreementDialog({ open, onOpenChange, app, info, onSaved }: Props) {
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [signedCopy, setSignedCopy] = useState<File | null>(null);
  const [resolution, setResolution] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState('');

  const savedCopyId = app.agreement?.method === 'offline' ? app.agreement.file_id ?? null : null;
  const savedResolutionId = info.saved?.board_resolution_file_id ?? null;
  const today = useMemo(todayInIndia, [open]);

  useEffect(() => {
    if (!open) return;
    setForm(startValues(info)); setErrors({}); setSignedCopy(null); setResolution(null); setConfirmed(false); setChecking(false);
    // Only when it opens: a reload of the page behind it must not wipe what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // The PDF next to the details on the check screen: the new file, or the one already saved.
  useEffect(() => {
    if (!open || !checking) return;
    let alive = true;
    let made: string | null = null;
    setPdfUrl(null); setPdfError('');
    const load = signedCopy ? Promise.resolve(URL.createObjectURL(signedCopy)) : fetchAgreementPdfUrl(app.id, savedCopyId);
    load.then((u) => { made = u; if (alive) setPdfUrl(u); else URL.revokeObjectURL(u); })
      .catch((e) => { if (alive) setPdfError(e?.message || 'Could not open the signed copy'); });
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [open, checking, signedCopy, app.id, savedCopyId]);

  const set = (key: keyof Form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((x) => ({ ...x, [key]: undefined }));
  };

  const pick = (key: 'document' | 'board_resolution', keep: (f: File | null) => void, onlyPdf: boolean) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const okType = onlyPdf ? file.type === 'application/pdf' : ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type);
    const problem = !okType ? (onlyPdf ? 'Choose a PDF file' : 'Choose a PDF, JPG, PNG or WEBP file') : file.size > MAX_BYTES ? 'The file must be 10 MB or smaller' : undefined;
    setErrors((x) => ({ ...x, [key]: problem }));
    if (!problem) keep(file);
  };

  const nameDiffers = !!form.signer_name.trim() && form.signer_name.trim().toUpperCase() !== info.defaults.signer_name.trim().toUpperCase();

  const check = () => {
    const found: Errors = {};
    for (const [key, label] of Object.entries(REQUIRED) as [keyof Form, string][]) if (!form[key].trim()) found[key] = `${label} is required`;
    if (!found.signed_on && form.signed_on > today) found.signed_on = 'The date cannot be in the future';
    if (!found.stamp_date && form.stamp_date > today) found.stamp_date = 'The date cannot be in the future';
    if (!found.stamp_amount && (!/^\d{1,7}(\.\d{1,2})?$/.test(form.stamp_amount.trim()) || Number(form.stamp_amount) <= 0)) found.stamp_amount = 'Enter the amount in rupees';
    if (!signedCopy && !savedCopyId) found.document = 'Upload the signed agreement';
    if (info.needs_board_resolution && !resolution && !savedResolutionId) found.board_resolution = 'Upload the board resolution';
    if (!confirmed) found.confirmed = 'Tick this after checking the signed copy';
    setErrors(found);
    if (Object.keys(found).length > 0) toast.error('Please correct the highlighted fields.');
    else setChecking(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      await saveOfflineAgreement(app.id, { ...form, confirmed: 'true' }, signedCopy, resolution);
      toast.success('Signed offline agreement saved');
      onOpenChange(false);
      onSaved();
    } catch (e) {
      const err = e as Error & { fields?: Errors };
      if (err.fields) { setErrors(err.fields); setChecking(false); }
      toast.error(err.message || 'Could not save the agreement');
    } finally { setSaving(false); }
  };

  const errorOf = (key: keyof Errors) => (errors[key] ? <p id={`offline-${key}-error`} className="mt-1 text-[11px] text-red-600 dark:text-red-400">{errors[key]}</p> : null);
  const field = (key: keyof Form, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div>
      <Label htmlFor={`offline-${key}`} className="text-xs">{label}{REQUIRED[key] ? '' : ' (optional)'}</Label>
      <Input id={`offline-${key}`} className="mt-1 h-9 text-sm" value={form[key]} onChange={set(key)} aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? `offline-${key}-error` : undefined} maxLength={200} {...props} />
      {errorOf(key)}
    </div>
  );
  const upload = (key: 'document' | 'board_resolution', label: string, file: File | null, keep: (f: File | null) => void, savedId: number | null, onlyPdf: boolean) => (
    <div>
      <span className="text-xs font-medium text-foreground">{label}</span>
      <label className={`mt-1 flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 py-2 text-xs focus-within:ring-2 focus-within:ring-ring hover:bg-muted/50 ${errors[key] ? 'border-red-500' : 'border-border'}`}>
        {file || savedId ? <FileText size={14} className="shrink-0 text-emerald-600" /> : <Upload size={14} className="shrink-0 text-muted-foreground" />}
        <span className="min-w-0 flex-1 truncate">{file ? file.name : savedId ? 'Already uploaded. Choose a file to replace it.' : onlyPdf ? 'Choose a PDF (up to 10 MB)' : 'Choose a PDF or photo (up to 10 MB)'}</span>
        <input type="file" className="sr-only" aria-label={label} accept={onlyPdf ? 'application/pdf' : 'application/pdf,image/jpeg,image/png,image/webp'} onChange={pick(key, keep, onlyPdf)} />
      </label>
      {errorOf(key)}
    </div>
  );

  const rows: [string, ReactNode][] = [
    ...(info.defaults.firm_name ? [['Firm', info.defaults.firm_name] as [string, ReactNode]] : []),
    ['Signed by', `${form.signer_name}, ${form.signer_role}`],
    ['Date of signing', showDate(form.signed_on)],
    ['Place', form.place],
    ['Finonest signatory', `${form.finonest_name}, ${form.finonest_role}`],
    ['Stamp', `${form.stamp_number} · ₹${form.stamp_amount} · ${showDate(form.stamp_date)}`],
    ['Reason', form.reason],
    ['Original kept at', form.original_location],
    ...(form.witness_1.trim() || form.witness_2.trim() ? [['Witnesses', [form.witness_1, form.witness_2].map((w) => w.trim()).filter(Boolean).join(', ')] as [string, ReactNode]] : []),
    ...(info.needs_board_resolution ? [['Board resolution', resolution ? resolution.name : (
      <button type="button" className="font-medium text-primary underline-offset-2 hover:underline" onClick={() => openDsaFile(savedResolutionId!, 'Board resolution').catch((e) => toast.error(e.message))}>View the uploaded file</button>
    )] as [string, ReactNode]] : []),
  ];

  const nameWarning = nameDiffers && (
    <p className="flex items-start gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
      <AlertTriangle size={13} className="mt-0.5 shrink-0" />The name on the verified PAN is {info.defaults.signer_name}. Check that this person may sign the agreement.
    </p>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!saving) onOpenChange(o); }}>
      <DialogContent className={`z-[1050] flex max-h-[90vh] flex-col gap-3 p-4 sm:p-6 ${checking ? 'h-[90vh] max-w-5xl' : 'max-w-2xl'}`}
        onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{checking ? 'Check before saving' : 'Agreement signed offline'}</DialogTitle>
          <DialogDescription>
            {checking ? 'Compare the details with the signed copy. Use Edit to change anything.' : 'Upload the signed copy and fill in what is written on it.'}
          </DialogDescription>
        </DialogHeader>

        {checking ? (
          <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto md:grid-cols-[320px_1fr] md:overflow-hidden">
            <div className="space-y-2 md:overflow-y-auto">
              {nameWarning}
              <dl className="divide-y divide-border rounded-lg border border-border">
                {rows.map(([label, value]) => (
                  <div key={label} className="px-3 py-2"><dt className="text-[11px] text-muted-foreground">{label}</dt><dd className="break-words text-sm text-foreground">{value}</dd></div>
                ))}
              </dl>
            </div>
            <div className="min-h-[360px] overflow-hidden rounded-lg border border-border bg-muted/30">
              {pdfError ? <div className="flex h-full items-center justify-center p-6 text-sm text-red-600">{pdfError}</div>
                : pdfUrl ? <iframe title="Signed agreement" src={pdfUrl} className="h-full w-full" />
                  : <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading the signed copy…</div>}
            </div>
          </div>
        ) : (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-0.5">
            <Section title="Documents">
              {upload('document', 'Signed agreement (all pages)', signedCopy, setSignedCopy, savedCopyId, true)}
              {info.needs_board_resolution && upload('board_resolution', 'Board resolution', resolution, setResolution, savedResolutionId, false)}
            </Section>
            <Section title="From the signed copy">
              {field('signed_on', 'Date of signing', { type: 'date', max: today })}
              {field('stamp_number', 'Stamp / e-stamp number', { maxLength: 60 })}
              {field('stamp_amount', 'Stamp amount (₹)', { inputMode: 'decimal', maxLength: 10 })}
              {field('stamp_date', 'Stamp date', { type: 'date', max: today })}
              {field('witness_1', 'Witness 1', { maxLength: 120 })}
              {field('witness_2', 'Witness 2', { maxLength: 120 })}
            </Section>
            <Section title="For our record">
              {field('reason', 'Why it was signed offline', { list: 'offline-reasons', maxLength: 300 })}
              {field('original_location', 'Where the original is kept')}
              <datalist id="offline-reasons">{REASONS.map((r) => <option key={r} value={r} />)}</datalist>
            </Section>
            <Section title="Already filled in" hint={`Taken from the application and the agreement. Change only what is different on the signed copy.${info.defaults.firm_name ? ` Firm: ${info.defaults.firm_name}.` : ''}`}>
              {field('signer_name', 'Signed by', { maxLength: 120 })}
              {field('signer_role', 'Role of the signer', { maxLength: 80 })}
              {field('finonest_name', 'Finonest signatory', { maxLength: 120 })}
              {field('finonest_role', 'Role of the Finonest signatory', { maxLength: 80 })}
              {field('place', 'Place of signing', { maxLength: 120 })}
            </Section>
            {nameWarning}
            <div>
              <label className="flex items-start gap-2 text-xs text-foreground">
                <input type="checkbox" className="mt-0.5" checked={confirmed} onChange={(e) => { setConfirmed(e.target.checked); setErrors((x) => ({ ...x, confirmed: undefined })); }} />
                <span>I have checked the signed copy: both sides have signed, every page is there and nothing is left blank.</span>
              </label>
              {errorOf('confirmed')}
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
          <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => (checking ? setChecking(false) : onOpenChange(false))}>{checking ? 'Edit' : 'Cancel'}</Button>
          <Button type="button" size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700" disabled={saving || (checking && !pdfUrl)} onClick={checking ? save : check}>
            {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}{checking ? 'Save' : 'Check details'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
