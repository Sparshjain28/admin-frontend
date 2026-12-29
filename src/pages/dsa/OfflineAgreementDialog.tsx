import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, ChevronDown, FileText, Loader2, Lock, Upload } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchAgreementPdfUrl, readSignedCopy, saveOfflineAgreement, type SignedCopyReading } from '@/pages/dsa/dsaFiles';
import { showDate, showStamp } from '@/pages/dsa/dsaConfig';

// The agreement was signed on paper: the team uploads the signed copy with its details. What the copy itself says is filled in and
// locked. Two screens: fill in, then check everything next to the PDF before saving. The backend (utils/dsaOfflineAgreement.js) has the same rules and the last word.

export type OfflineAgreementInfo = {
  mode: 'new' | 'edit' | 'complete' | null;
  defaults: { firm_name: string | null; signer_name: string; signer_role: string; place: string; finonest_name: string; finonest_role: string };
  saved: null | {
    signed_on: string; signer_name: string; signer_role: string; place: string; finonest_signatory: { name: string; role: string };
    stamp: { number: string | null; amount: number | null; date: string | null } | null; reason: string; witnesses: string[];
    recorded_at: string; recorded_by_name: string | null;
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
  reason: '', witness_1: '', witness_2: '',
};
type Form = typeof EMPTY;
type Errors = Partial<Record<keyof Form | 'document' | 'confirmed', string>>;

const REQUIRED: Partial<Record<keyof Form, string>> = {
  signer_name: 'Signed by', signer_role: 'Role of the signer', place: 'Place of signing', finonest_name: 'Finonest signatory', finonest_role: 'Role',
  signed_on: 'Date of signing', reason: 'Reason',
};
const STAMP_FIELDS = ['stamp_number', 'stamp_amount', 'stamp_date', 'witness_1', 'witness_2'] as const;
const COPY_FIELDS = ['signed_on', 'place', 'signer_name', 'finonest_name', 'finonest_role'] as const; // what the signed copy itself says
const MAX_BYTES = 10 * 1024 * 1024;
const REASONS = ['Mobile number is not linked to Aadhaar', 'Aadhaar eSign did not work', 'Signed in person at the office'];
const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const todayInIndia = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);

const startValues = ({ defaults, saved }: OfflineAgreementInfo): Form => ({
  ...EMPTY,
  signer_name: defaults.signer_name, signer_role: defaults.signer_role, place: defaults.place, finonest_name: defaults.finonest_name, finonest_role: defaults.finonest_role,
  ...(saved && {
    signer_name: saved.signer_name, signer_role: saved.signer_role, place: saved.place, finonest_name: saved.finonest_signatory.name, finonest_role: saved.finonest_signatory.role,
    signed_on: saved.signed_on, stamp_number: saved.stamp?.number || '', stamp_amount: String(saved.stamp?.amount || ''), stamp_date: saved.stamp?.date || '',
    reason: saved.reason, witness_1: saved.witnesses[0] || '', witness_2: saved.witnesses[1] || '',
  }),
});

// A part that is closed until it is clicked. Its line shows what is in it.
function Disclosure({ id, title, summary, open, onToggle, children }: { id: string; title: string; summary: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle}
        className="flex min-h-11 w-full items-center gap-3 rounded-md text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="shrink-0 font-medium text-foreground">{title}</span>
        <span className="min-w-0 flex-1 truncate text-right text-xs text-foreground/70">{open ? '' : summary}</span>
        <ChevronDown size={16} className={`shrink-0 text-foreground/60 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div id={id} className="grid gap-3 pb-4 pt-1 sm:grid-cols-2">{children}</div>}
    </section>
  );
}

export function OfflineAgreementDialog({ open, onOpenChange, app, info, onSaved }: Props) {
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [signedCopy, setSignedCopy] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [checking, setChecking] = useState(false);
  const [stampOpen, setStampOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState('');
  const [reading, setReading] = useState(false);
  const [read, setRead] = useState<SignedCopyReading | null>(null);
  const filledIn = useRef<Partial<Form>>({}); // what the last reading put in the form

  const savedCopyId = app.agreement?.method === 'offline' ? app.agreement.file_id ?? null : null;
  const today = useMemo(todayInIndia, [open]);

  useEffect(() => {
    if (!open) { setSignedCopy(null); return; } // else the file chosen last time would be read again next time
    setForm(startValues(info)); setErrors({}); setSignedCopy(null); setConfirmed(false); setChecking(false); setStampOpen(false);
    filledIn.current = {};
    // Only when it opens: a reload of the page behind it must not wipe what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // The signed copy (the new file, or the one already saved) fills the date, place, name and who signed for Finonest. A failure is no obstacle: they can be typed.
  useEffect(() => {
    if (!open || (!signedCopy && !savedCopyId)) return;
    let alive = true;
    setReading(true); setRead(null);
    readSignedCopy(app.id, signedCopy)
      .catch((): SignedCopyReading => ({ source: null, values: {}, locked: [] }))
      .then((r) => {
        if (!alive) return;
        // Of the copy already saved, only what is locked: the rest may have been corrected by hand.
        const values: Partial<Form> = Object.fromEntries(Object.entries(r.values).filter(([key]) => signedCopy || r.locked.includes(key)));
        // Another file was chosen: what came from the one before goes, unless it was changed by hand.
        const old = filledIn.current; const start = startValues(info);
        filledIn.current = values;
        setForm((f) => {
          const next = { ...f };
          for (const key of Object.keys(old) as (keyof Form)[]) if (next[key] === old[key]) next[key] = start[key];
          return { ...next, ...values };
        });
        setErrors((x) => ({ ...x, ...Object.fromEntries(Object.keys(values).map((key) => [key, undefined])) }));
        setRead(r); setReading(false);
      });
    return () => { alive = false; setReading(false); setRead(null); };
    // `info` only gives the values the form started with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, signedCopy, app.id, savedCopyId]);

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

  const pickCopy = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = file.type !== 'application/pdf' ? 'Choose a PDF file' : file.size > MAX_BYTES ? 'The file must be 10 MB or smaller' : undefined;
    setErrors((x) => ({ ...x, document: problem }));
    if (!problem) setSignedCopy(file);
  };

  const nameDiffers = !!form.signer_name.trim() && form.signer_name.trim().toUpperCase() !== info.defaults.signer_name.trim().toUpperCase();

  const check = () => {
    const found: Errors = {};
    for (const [key, label] of Object.entries(REQUIRED) as [keyof Form, string][]) if (!form[key].trim()) found[key] = `${label} is required`;
    if (!found.signed_on && form.signed_on > today) found.signed_on = 'The date cannot be in the future';
    if (form.stamp_date > today) found.stamp_date = 'The date cannot be in the future';
    if (form.stamp_amount.trim() && (!/^\d{1,7}(\.\d{1,2})?$/.test(form.stamp_amount.trim()) || Number(form.stamp_amount) <= 0)) found.stamp_amount = 'Enter the amount in rupees';
    if (!signedCopy && !savedCopyId) found.document = 'Upload the signed agreement';
    if (!confirmed) found.confirmed = 'Tick this after checking the signed copy';
    setErrors(found);
    if (Object.keys(found).length > 0) toast.error('Please correct the highlighted fields.');
    else setChecking(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      await saveOfflineAgreement(app.id, { ...form, confirmed: 'true' }, signedCopy);
      toast.success('Signed offline agreement saved');
      onOpenChange(false);
      onSaved();
    } catch (e) {
      const err = e as Error & { fields?: Errors };
      if (err.fields) { setErrors(err.fields); setChecking(false); }
      toast.error(err.message || 'Could not save the agreement');
    } finally { setSaving(false); }
  };

  // A mistake inside a closed part, or further down, must be seen.
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (STAMP_FIELDS.some((key) => errors[key])) setStampOpen(true);
    const frame = requestAnimationFrame(() => body.current?.querySelector('[id$="-error"]')?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [errors]);

  const errorOf = (key: keyof Errors) => (errors[key] ? <p id={`offline-${key}-error`} className="mt-1 text-xs text-red-700 dark:text-red-400">{errors[key]}</p> : null);
  const field = (key: keyof Form, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div>
      <Label htmlFor={`offline-${key}`} className="block text-xs leading-4 text-foreground/70">{label}</Label>
      <Input id={`offline-${key}`} className="mt-1 h-9 text-sm" value={form[key]} onChange={set(key)} aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? `offline-${key}-error` : undefined} maxLength={200} {...props} />
      {errorOf(key)}
    </div>
  );
  // A value taken from the signed copy is plain text with a lock, anything else can be typed.
  const copyField = (key: keyof Form, label: string, props: React.ComponentProps<typeof Input> = {}) => {
    if (!reading && !read?.locked.includes(key)) return field(key, label, props);
    return (
      <div>
        <div className="text-xs font-medium leading-4 text-foreground/70">{label}</div>
        {reading ? <Skeleton className="mt-1 h-9 w-full" /> : (
          <div id={`offline-${key}`} className={`mt-1 flex items-center gap-1.5 text-sm font-medium text-foreground ${key === 'signer_name' ? 'min-h-9' : 'min-h-6'}`}>
            <span className="min-w-0 break-words">{key === 'signed_on' ? showDate(form[key]) : form[key]}</span>
            <Lock size={12} className="shrink-0 text-foreground/50" aria-label="Locked: taken from the signed copy" />
          </div>
        )}
        {!reading && errorOf(key)}
      </div>
    );
  };
  const stamp = showStamp({ number: form.stamp_number.trim(), amount: form.stamp_amount.trim(), date: form.stamp_date });
  const witnesses = [form.witness_1, form.witness_2].map((w) => w.trim()).filter(Boolean).join(', ');
  const rows: [string, ReactNode][] = [
    ...(info.defaults.firm_name ? [['Firm', info.defaults.firm_name] as [string, ReactNode]] : []),
    ['Signed by', `${form.signer_name}, ${form.signer_role}`],
    ['Date of signing', showDate(form.signed_on)],
    ['Place', form.place],
    ['Finonest signatory', `${form.finonest_name}, ${form.finonest_role}`],
    ...(stamp ? [['Stamp', stamp] as [string, ReactNode]] : []),
    ['Reason', form.reason],
    ...(witnesses ? [['Witnesses', witnesses] as [string, ReactNode]] : []),
  ];

  const hasCopy = !!signedCopy || !!savedCopyId;
  const copyHint = reading ? 'Reading the signed copy…'
    : read?.locked.length ? (COPY_FIELDS.every((key) => read.locked.includes(key)) ? 'Taken from the signed copy.' : 'Taken from the signed copy. Check the ones without a lock.')
      : read?.source ? 'Taken from the signed copy. Please check them.' : 'These could not be read from the signed copy. Please fill them in.';
  const nameWarning = nameDiffers && (
    <p className="flex items-start gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
      <AlertTriangle size={13} className="mt-0.5 shrink-0" />The name on the verified PAN is {info.defaults.signer_name}. Check that this person may sign the agreement.
    </p>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!saving) onOpenChange(o); }}>
      <DialogContent className={`z-[1050] flex max-h-[90vh] flex-col gap-0 bg-card p-0 sm:rounded-xl ${checking ? 'h-[90vh] max-w-5xl' : 'max-w-xl'}`}
        onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader className="space-y-1 border-b border-border px-4 py-4 pr-12 text-left sm:px-6">
          <DialogTitle>{checking ? 'Check before saving' : 'Agreement signed offline'}</DialogTitle>
          <DialogDescription className="text-foreground/70">
            {checking ? 'Compare these details with the signed copy.' : info.defaults.firm_name || info.defaults.signer_name}
          </DialogDescription>
        </DialogHeader>

        {checking ? (
          <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[300px_1fr] md:overflow-hidden">
            <div className="space-y-4 px-4 py-4 sm:px-6 md:overflow-y-auto md:border-r md:border-border">
              {nameWarning}
              <dl className="space-y-3.5">
                {rows.map(([label, value]) => (
                  <div key={label}><dt className="text-xs text-foreground/70">{label}</dt><dd className="mt-0.5 break-words text-sm font-medium text-foreground">{value}</dd></div>
                ))}
              </dl>
            </div>
            <div className="min-h-[360px] bg-muted/40">
              {pdfError ? <div className="flex h-full items-center justify-center p-6 text-sm text-red-700 dark:text-red-400">{pdfError}</div>
                : pdfUrl ? <iframe title="Signed agreement" src={`${pdfUrl}#navpanes=0&view=FitH`} className="h-full min-h-[360px] w-full" />
                  : <div className="flex h-full items-center justify-center gap-2 text-sm text-foreground/70"><Loader2 className="h-4 w-4 animate-spin" /> Loading the signed copy…</div>}
            </div>
          </div>
        ) : (
          <div ref={body} className="min-h-0 flex-1 divide-y divide-border overflow-y-auto px-4 sm:px-6">
            <div className="py-4">
              <label className={`flex cursor-pointer items-center gap-3 rounded-lg border px-4 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${hasCopy ? 'py-2.5' : 'border-dashed py-5'} ${
                errors.document ? 'border-red-600' : hasCopy ? 'border-border' : 'border-primary/50'} hover:bg-muted/40`}>
                {hasCopy ? <FileText size={20} className="shrink-0 text-primary" /> : <Upload size={20} className="shrink-0 text-primary" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{signedCopy ? signedCopy.name : hasCopy ? 'Signed copy already uploaded' : 'Choose the signed agreement'}</span>
                  <span className="block text-xs text-foreground/70">{signedCopy ? fileSize(signedCopy.size) : hasCopy ? 'Saved with this application' : 'One PDF with all pages, up to 10 MB'}</span>
                </span>
                {hasCopy && <span className="shrink-0 text-sm font-medium text-primary">Replace</span>}
                <input type="file" className="sr-only" aria-label="Signed agreement (all pages)" accept="application/pdf" aria-invalid={!!errors.document}
                  aria-describedby={errors.document ? 'offline-document-error' : undefined} onChange={pickCopy} />
              </label>
              {errorOf('document')}
              {hasCopy && (
                <div className="mt-4">
                  <p className="text-sm font-medium text-foreground">Details in the agreement</p>
                  <p className="text-xs text-foreground/70" aria-live="polite">{copyHint}</p>
                  <div className="mt-3 grid gap-x-4 gap-y-3 sm:grid-cols-2">
                    {copyField('signed_on', 'Date of signing', { type: 'date', max: today })}
                    {copyField('place', 'Place of signing', { maxLength: 120 })}
                    {copyField('signer_name', 'Signed by', { maxLength: 120 })}
                    {field('signer_role', 'Role of the signer', { maxLength: 80 })}
                    {copyField('finonest_name', 'Signed for Finonest', { maxLength: 120 })}
                    {copyField('finonest_role', 'Role at Finonest', { maxLength: 80 })}
                  </div>
                  {!reading && nameWarning && <div className="mt-3">{nameWarning}</div>}
                </div>
              )}
            </div>

            <div className="py-4">
              <Label htmlFor="offline-reason" className="text-sm">Why was it signed offline?</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {REASONS.map((r) => (
                  <button key={r} type="button" aria-pressed={form.reason === r} onClick={() => set('reason')({ target: { value: r } })}
                    className={`min-h-8 rounded-full border px-3 py-1 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      form.reason === r ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-foreground hover:bg-muted/60'}`}>
                    {r}
                  </button>
                ))}
              </div>
              <Input id="offline-reason" className="mt-2 h-9 text-sm" placeholder="Choose one above, or write another reason" value={form.reason} onChange={set('reason')} maxLength={300}
                aria-invalid={!!errors.reason} aria-describedby={errors.reason ? 'offline-reason-error' : undefined} />
              {errorOf('reason')}
            </div>

            <Disclosure id="offline-stamp" title="Stamp and witnesses" summary={[stamp, witnesses].filter(Boolean).join(' · ') || 'Optional'} open={stampOpen} onToggle={() => setStampOpen((o) => !o)}>
              {field('stamp_number', 'Stamp / e-stamp number', { maxLength: 60 })}
              {field('stamp_amount', 'Stamp amount (₹)', { inputMode: 'decimal', maxLength: 10 })}
              {field('stamp_date', 'Stamp date', { type: 'date', max: today })}
              <div className="hidden sm:block" />
              {field('witness_1', 'Witness 1', { maxLength: 120 })}
              {field('witness_2', 'Witness 2', { maxLength: 120 })}
            </Disclosure>

            <div className="py-4">
              <div className="flex items-start gap-2.5">
                <Checkbox id="offline-confirmed" className="mt-0.5" checked={confirmed} aria-invalid={!!errors.confirmed} aria-describedby={errors.confirmed ? 'offline-confirmed-error' : undefined}
                  onCheckedChange={(on) => { setConfirmed(on === true); setErrors((x) => ({ ...x, confirmed: undefined })); }} />
                <label htmlFor="offline-confirmed" className="cursor-pointer text-sm text-foreground">
                  I have checked the signed copy: both sides have signed, every page is there and nothing is left blank.
                </label>
              </div>
              {errorOf('confirmed')}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-border px-4 py-3 sm:px-6">
          <Button type="button" variant="outline" disabled={saving} onClick={() => (checking ? setChecking(false) : onOpenChange(false))}>{checking ? 'Back to edit' : 'Cancel'}</Button>
          <Button type="button" disabled={saving || reading || (checking && !pdfUrl)} onClick={checking ? save : check}>
            {saving && <Loader2 className="animate-spin" />}{checking ? 'Save agreement' : 'Check details'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
