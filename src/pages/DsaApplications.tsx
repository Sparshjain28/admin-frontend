import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, AlertTriangle, ExternalLink, Loader2, Download, CheckCircle2, Clock, ChevronsUpDown, Check, UserRound, Settings } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LANE_CORRECTABLE, LANE_EDITABLE, LANE_SECTIONS, STATUS_META, STEP_FIELDS, STEP_LABELS, firmNameOf, laneOf, proofRuleOf, regComplete, regDocsOf, officePhotoNote, photoSlotTitle, summaryRows, type Field } from '@/pages/dsa/dsaConfig';
import { openDsaFile, uploadDsaFile, downloadAgreementPdf } from '@/pages/dsa/dsaFiles';
import { AgreementPdfViewer } from '@/pages/dsa/AgreementPdfViewer';
import { OfflineAgreementDialog, type OfflineAgreementInfo } from '@/pages/dsa/OfflineAgreementDialog';
import { CURRENT_AGREEMENT_VERSION, agreementTitle } from '@/pages/dsa/dsaAgreement';
import { recordRows } from '@/pages/dsa/dsaRecord';

const FILTERS: { key: string; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'submitted', label: 'Pending review' },
  { key: 'correction_needed', label: 'Correction needed' },
  { key: 'draft', label: 'In progress' },
  { key: 'invited', label: 'Invited' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
];

const fmt = (d?: string) => (d ? new Date(d).toLocaleString() : '—');

const FILE_KIND_LABELS: Record<string, string> = {
  aadhaar_front: 'Aadhaar front', aadhaar_back: 'Aadhaar back', pan_front: 'PAN front', pan_back: 'PAN back',
  office_photo: 'Office photo', registration: 'Registration document', authority: 'Authority proof',
  gst_udyam_doc: 'GST / Udyam document', signed_agreement: 'Signed agreement', agreement_audit_trail: 'Agreement audit trail', agreement_board_resolution: 'Board resolution',
  aadhaar_digilocker: 'Aadhaar (DigiLocker)', pan_digilocker: 'PAN (DigiLocker)', udyam_certificate: 'Udyam certificate (from the Udyam portal)', business_pan_card: 'Business PAN card',
};
// How the KYC was done, for the note when no Aadhaar document image is stored.
const KYC_SOURCE_LABELS: Record<string, string> = { digilocker: 'DigiLocker', aadhaar_otp: 'Aadhaar OTP', existing: 'the applicant\'s profile', new: 'typed details' };

// Two tags under the applicant's name: Firm / Individual, then the business type (firm) or Office / Freelancer (individual).
// A tag is left out until the applicant has chosen it.
function TypeTags({ app }: { app: any }) {
  // The type the applicant chose (the column alone says "individual" by default, even before they choose).
  const type = app?.data?.type?.applicant_type;
  const second = type === 'firm'
    ? app?.data?.business_details?.business_type
    : ({ office: 'Office', freelancer: 'Freelancer' } as Record<string, string>)[app?.data?.work_setup?.work_type];
  if (!type) return null;
  const tag = 'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold';
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      <span className={`${tag} ${type === 'firm' ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300' : 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300'}`}>
        {type === 'firm' ? 'Business' : 'Individual'}
      </span>
      {second && <span className={`${tag} border-border bg-muted text-foreground`}>{second}</span>}
    </div>
  );
}

// asExecutive: an approved application where the reviewer made the person an executive, not a DSA.
function StatusPill({ status, asExecutive }: { status: string; asExecutive?: boolean }) {
  const m = STATUS_META[status];
  const label = status === 'approved' && asExecutive ? 'Approved as Executive' : (m?.label || status);
  return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${m?.cls || ''}`}>{label}</span>;
}

export default function DsaApplications() {
  const { id } = useParams();
  return id ? <Detail id={id} /> : <List />;
}

// ── KYC settings (DigiLocker on / off) ───────────────────────────────
// Switched off when Surepass / DigiLocker is down: applicants then only see the Aadhaar and PAN upload on the KYC step.
// Admin and sales manager can see it; only an admin can change it (the server checks this too).
type DigilockerSetting = { enabled: boolean; updated_by_name: string | null; updated_at: string | null };

function KycSettingsButton() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<DigilockerSetting | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    api.get('/dsa-applications/settings')
      .then((res: { digilocker: DigilockerSetting }) => setD(res.digilocker))
      .catch((e: Error) => toast.error(e.message || 'Could not load the settings'));
  }, [open]);

  const change = async (enabled: boolean) => {
    setSaving(true);
    try {
      const res: { digilocker: DigilockerSetting } = await api.put('/dsa-applications/settings', { enabled });
      setD(res.digilocker);
      toast.success(enabled ? 'DigiLocker is ON for DSA KYC' : 'DigiLocker is OFF: applicants see only the document upload');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" aria-label="DSA KYC settings" title="DSA KYC settings"><Settings size={16} /></Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3">
        <div className="text-sm font-semibold text-foreground">DSA KYC settings</div>
        {!d ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 size={14} className="animate-spin" />Loading…</div>
        ) : (
          <>
            <label className="flex items-start justify-between gap-3">
              <span>
                <span className="block text-sm font-medium text-foreground">KYC by DigiLocker</span>
                <span className="block text-[11px] text-muted-foreground">
                  {d.enabled ? 'Applicants can verify with DigiLocker or upload their Aadhaar and PAN.' : 'OFF: applicants see only the Aadhaar and PAN upload.'}
                </span>
              </span>
              <Switch checked={d.enabled} disabled={!isAdmin || saving} onCheckedChange={change} aria-label="KYC by DigiLocker" />
            </label>
            <p className="text-[11px] text-muted-foreground">Switch it off when DigiLocker verification is not working. A DigiLocker login already started still finishes.</p>
            {d.updated_at && <p className="text-[11px] text-muted-foreground">Last changed by {d.updated_by_name || 'an admin'} on {new Date(d.updated_at).toLocaleString('en-IN')}</p>}
            {!isAdmin && <p className="text-[11px] text-amber-700 dark:text-amber-300">Only an admin can change this.</p>}
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

// ── List ─────────────────────────────────────────────────────────────

function List() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[]>([]);
  const [limited, setLimited] = useState(false);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (status) qs.set('status', status);
      if (q.trim()) qs.set('q', q.trim());
      const res = await api.get(`/dsa-applications${qs.toString() ? `?${qs}` : ''}`);
      setRows(res.applications || []);
      setLimited(res.limited === true);
    } catch (e: any) {
      toast.error(e.message || 'Could not load applications');
    } finally {
      setLoading(false);
    }
  }, [status, q]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  return (
    <div className="copyable mx-auto max-w-5xl p-4 sm:p-6">
      <div className="mb-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-bold text-foreground">DSA Applications</h1>
          {!limited && <KycSettingsButton />}
        </div>
        <p className="text-xs text-muted-foreground">
          {limited
            ? 'These are the DSA invites you sent. You can see the status only. Details and approval are with the admin and sales manager.'
            : 'To invite someone, open Users and set their role to DSA. They get the application link in their notifications. The role changes only after you approve.'}
        </p>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {!limited && FILTERS.map((f) => (
          <button key={f.key} type="button" onClick={() => setStatus(f.key)}
            className={`rounded-full border px-3 py-1 text-xs font-medium ${status === f.key ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:bg-muted'}`}>{f.label}</button>
        ))}
        <Input className="ml-auto w-full sm:w-64" placeholder="Search name, phone or application no." value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {loading ? (
          <div className="p-8 text-center text-muted-foreground"><Loader2 className="mx-auto animate-spin" /></div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">No applications found.</div>
        ) : (
          <div className="divide-y divide-border">
            {rows.map((r) => (
              <button key={r.id} type="button" disabled={limited} onClick={() => !limited && navigate(`/dsa-applications/${r.id}`)} className={`flex w-full flex-wrap items-center gap-x-4 gap-y-1 p-4 text-left ${limited ? 'cursor-default' : 'hover:bg-muted/40'}`}>
                <div className="min-w-[160px] flex-1">
                  <div className="text-sm font-semibold text-foreground">{r.firm_name || r.full_name}</div>
                  {r.firm_name && <div className="text-xs text-foreground">Applicant: {r.full_name}</div>}
                  <div className="text-xs text-muted-foreground">{r.phone} · {r.user_code} · {r.application_no}</div>
                </div>
                {!limited && <div className="text-xs text-muted-foreground">Invited by {r.requested_by_name || '—'}</div>}
                <div className="text-xs text-muted-foreground">Updated {fmt(r.updated_at)}</div>
                {r.flags > 0 && r.status === 'submitted' && <span className="flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300"><AlertTriangle size={12} />{r.flags} flag{r.flags > 1 ? 's' : ''}</span>}
                <StatusPill status={r.status} asExecutive={r.intended?.approved_as === 'executive'} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Detail ───────────────────────────────────────────────────────────

function StepEditor({ step, app, onSave, onCancel }: { step: string; app: any; onSave: (data: any) => Promise<void>; onCancel: () => void }) {
  const cur = app.data?.[step] || {};
  // An Individual's Office / Freelancer choice is only kept for an application that already saved an office; any other
  // Individual is always saved without an office (see the server), so the choice is not offered here.
  const fields: Field[] = (STEP_FIELDS[step] || []).filter((f) => !(step === 'work_setup' && f.key === 'work_type' && cur.work_type !== 'office'));
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, f.key === 'account_number' ? '' : String(cur[f.key] ?? '')])));
  const [saving, setSaving] = useState(false);
  return (
    <form className="mt-2 space-y-2" onSubmit={async (e) => { e.preventDefault(); setSaving(true); try { await onSave(vals); } finally { setSaving(false); } }}>
      {fields.map((f) => (
        <label key={f.key} className="block">
          <span className="text-[11px] font-medium text-muted-foreground">{f.label}</span>
          {f.type === 'select' ? (
            <select className="mt-0.5 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm" value={vals[f.key]} onChange={(e) => setVals((p) => ({ ...p, [f.key]: e.target.value }))}>
              <option value="">Select</option>{f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          ) : (
            <Input className="mt-0.5" type={f.type === 'date' ? 'date' : 'text'} value={vals[f.key]} placeholder={f.placeholder}
              onChange={(e) => setVals((p) => ({ ...p, [f.key]: f.upper ? e.target.value.toUpperCase() : e.target.value }))} />
          )}
        </label>
      ))}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={saving}>{saving ? 'Saving…' : 'Save change'}</Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

// One document slot in the reviewer's editor: see the current file (opened privately) or replace it.
function ProofSlot({ label, kind, appId, file, onUploaded }: { label: string; kind: 'registration' | 'authority'; appId: string; file: any; onUploaded: (f: any) => void }) {
  const [uploading, setUploading] = useState(false);
  return (
    <div className="space-y-1">
      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2 rounded-md border border-border p-2 text-xs">
        <span className="min-w-0 flex-1 truncate text-foreground">{file ? file.name : 'No file'}</span>
        {file && (
          <button type="button" className="inline-flex items-center gap-1 text-primary" onClick={() => openDsaFile(file.id, label).catch((e) => toast.error(e.message))}>
            <ExternalLink size={12} />View
          </button>
        )}
        <label className="cursor-pointer text-primary">
          {uploading ? 'Uploading…' : file ? 'Replace' : 'Upload'}
          <input type="file" className="hidden" accept=".pdf,image/jpeg,image/png,image/webp" data-testid={`reviewer-file-${kind}`}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setUploading(true);
              try { onUploaded(await uploadDsaFile(`/dsa-applications/${appId}/upload-proof`, kind, f)); toast.success('Uploaded'); }
              catch (err: any) { toast.error(err.message || 'Upload failed'); }
              finally { setUploading(false); e.target.value = ''; }
            }} />
        </label>
      </div>
    </div>
  );
}

function ProofEditor({ appId, app, onSave, onCancel }: { appId: string; app: any; onSave: (data: any) => Promise<void>; onCancel: () => void }) {
  const d = app.data?.business_proof || {};
  const docs = proofRuleOf(app.data?.business_details?.business_type);
  const rule = docs.registration;
  const saved = regDocsOf(d);
  const asFile = (r: any) => ({ id: r.file_id, name: r.file_name });
  // pick 'one': a dropdown and one file. pick 'each': one file per document, held by document name.
  const [oneType, setOneType] = useState(rule.pick === 'one' && rule.docs.includes(saved[0]?.type) ? saved[0].type : '');
  const [oneFile, setOneFile] = useState<any>(rule.pick === 'one' && saved[0] ? asFile(saved[0]) : null);
  const [eachFiles, setEachFiles] = useState<Record<string, any>>(Object.fromEntries(
    (rule.pick === 'each' ? saved : []).filter((r) => rule.docs.includes(r.type)).map((r) => [r.type, asFile(r)])));
  const [regNumber, setRegNumber] = useState(d.reg_doc_number ?? '');
  const [authType, setAuthType] = useState(docs.authority.includes(d.authority_doc_type) ? d.authority_doc_type : '');
  const [auth, setAuth] = useState<any>(d.authority_doc_file_id ? { id: d.authority_doc_file_id, name: d.authority_doc_file_name } : null);
  const [saving, setSaving] = useState(false);
  const picks = rule.pick === 'one' ? (oneType && oneFile ? [{ type: oneType, file: oneFile }] : [])
    : rule.docs.filter((t) => eachFiles[t]).map((t) => ({ type: t, file: eachFiles[t] }));
  // An optional document may be left out, but a document type and its file go together.
  const regOk = regComplete(rule, picks.map((r) => r.type)) && !(rule.pick === 'one' && oneFile && !oneType);
  const authOk = docs.authorityRequired ? Boolean(auth && authType) : Boolean(auth) === Boolean(authType);
  const canSave = !saving && regOk && authOk;
  const selectCls = 'mt-0.5 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm';
  return (
    <div className="mt-2 space-y-2">
      {rule.pick === 'one' ? (
        <>
          <label className="block">
            <span className="text-[11px] font-medium text-muted-foreground">Registration document type</span>
            <select className={selectCls} value={oneType} onChange={(e) => setOneType(e.target.value)}>
              <option value="">{rule.required === false ? 'Select (optional)' : 'Select'}</option>{rule.docs.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </label>
          <ProofSlot label="Registration document" kind="registration" appId={appId} file={oneFile} onUploaded={setOneFile} />
        </>
      ) : (
        rule.docs.map((t) => (
          <ProofSlot key={t} label={rule.optional.includes(t) ? `${t} (optional)` : t} kind="registration" appId={appId} file={eachFiles[t]}
            onUploaded={(f) => setEachFiles((p) => ({ ...p, [t]: f }))} />
        ))
      )}
      <label className="block">
        <span className="text-[11px] font-medium text-muted-foreground">Registration number</span>
        <Input className="mt-0.5" value={regNumber} onChange={(e) => setRegNumber(e.target.value)} />
      </label>
      <label className="block">
        <span className="text-[11px] font-medium text-muted-foreground">Authority proof type</span>
        <select className={selectCls} value={authType} onChange={(e) => setAuthType(e.target.value)}>
          <option value="">{docs.authorityRequired ? 'Select' : 'Select (optional)'}</option>{docs.authority.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      </label>
      <ProofSlot label="Authority proof" kind="authority" appId={appId} file={auth} onUploaded={setAuth} />
      <div className="flex gap-2">
        <Button size="sm" disabled={!canSave}
          onClick={async () => { setSaving(true); try { await onSave({ reg_docs: picks.map((r) => ({ type: r.type, file_id: r.file.id })), reg_doc_number: regNumber, authority_doc_type: authType, authority_doc_file_id: auth ? auth.id : null }); } finally { setSaving(false); } }}>
          {saving ? 'Saving…' : 'Save change'}
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

// Searchable list of active sales managers, like the manager pick on the Add user screen.
function SalesManagerPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [managers, setManagers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.get('/dsa-applications/sales-managers')
      .then((r: any) => setManagers(r?.managers || []))
      .catch(() => toast.error('Could not load the sales managers'))
      .finally(() => setLoading(false));
  }, []);
  const picked = managers.find((m) => String(m.id) === String(value));
  const initials = (n: string) => (n || '?').split(/\s+/).slice(0, 2).map((x) => x[0]?.toUpperCase()).join('');
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-foreground">Reports to (Sales Manager) <span className="text-red-500">*</span></label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2 text-left text-sm transition hover:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/30 ${picked ? 'border-primary/50' : 'border-border'}`}>
            {picked ? (
              <span className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">{initials(picked.full_name)}</span>
                <span className="min-w-0"><span className="block truncate font-medium text-foreground">{picked.full_name}</span><span className="block truncate text-[11px] text-muted-foreground">{picked.phone || picked.user_id}</span></span>
              </span>
            ) : (
              <span className="flex items-center gap-2 text-muted-foreground"><UserRound size={16} />{loading ? 'Loading sales managers…' : 'Select a sales manager'}</span>
            )}
            <ChevronsUpDown size={14} className="shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[--radix-popover-trigger-width] p-0">
          <Command>
            <CommandInput placeholder="Search by name or phone…" />
            <CommandList className="max-h-60">
              <CommandEmpty>No sales manager found.</CommandEmpty>
              <CommandGroup>
                {managers.map((m) => (
                  <CommandItem key={m.id} value={`${m.full_name} ${m.phone || ''} ${m.user_id || ''}`} onSelect={() => { onChange(String(m.id)); setOpen(false); }} className="gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">{initials(m.full_name)}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm">{m.full_name}</span><span className="block truncate text-[11px] text-muted-foreground">{[m.phone, m.user_id].filter(Boolean).join(' · ')}</span></span>
                    {String(m.id) === String(value) && <Check size={14} className="text-primary" />}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function Detail({ id }: { id: string }) {
  const navigate = useNavigate();
  const [res, setRes] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [fixSteps, setFixSteps] = useState<string[]>([]);
  const [ack, setAck] = useState(false);
  const [showAgreement, setShowAgreement] = useState(false);
  const [showOffline, setShowOffline] = useState(false);
  const [managerId, setManagerId] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await api.get(`/dsa-applications/${id}`);
      setRes(r);
      setManagerId((cur) => cur || (r?.application?.intended?.reporting_to ? String(r.application.intended.reporting_to) : ''));
    } catch (e: any) {
      toast.error(e.message || 'Could not load the application');
    } finally {
      setLoading(false);
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const act = async (fn: () => Promise<any>, okMsg: string) => {
    setBusy(true);
    try { await fn(); toast.success(okMsg); setNote(''); setFixSteps([]); setAck(false); await load(); }
    catch (e: any) { toast.error(e.message || 'Action failed'); }
    finally { setBusy(false); }
  };

  if (loading) return <div className="p-8 text-center text-muted-foreground"><Loader2 className="mx-auto animate-spin" /></div>;
  if (!res?.application) return <div className="p-8 text-center text-sm text-muted-foreground">Application not found.</div>;

  const app = res.application;
  const user = res.user || {};
  const status = app.status as string;
  // The server says when a send-back is possible: submitted, or filled in and waiting only for the agreement / eSign.
  const canCorrect = res.can_request_correction ?? status === 'submitted';
  const beforeAgreement = canCorrect && status !== 'submitted';
  const flags: any[] = app.checks || [];
  const canEdit = ['draft', 'submitted', 'correction_needed'].includes(status);
  const lane = laneOf(app);
  const firmName = firmNameOf(app, user.full_name);
  const sections = LANE_SECTIONS[lane];
  const files: any[] = res.files || [];
  // The applicant signs only after the team sends the agreement (Send Agreement for eSign), and a DSA is approved only once signed.
  const agreementSigned = !!app.agreement?.accepted_at && app.esign?.state === 'completed';
  // Signed on paper instead (Signed Offline). One recorded without its scanned copy has nothing to open yet.
  const offline: OfflineAgreementInfo | null = res.offline_agreement || null;
  const signedOffline = agreementSigned && app.agreement.method === 'offline';
  const copyMissing = signedOffline && !app.agreement.file_id;
  const agreementSentAt: string | null = app.data?.agreement_request?.sent_at || null;
  // The agreement's name in its version: signed or started ones keep theirs (older: v1), a new one is the current version.
  const docTitle = agreementTitle(app.agreement?.accepted_at ? (app.agreement.version || 'v1')
    : app.esign?.state === 'pending' ? (app.esign.version || 'v1') : CURRENT_AGREEMENT_VERSION);
  const sendAgreement = () => act(() => api.post(`/dsa-applications/${app.id}/agreement/send`, {}),
    agreementSentAt ? 'Agreement sent to the applicant again' : 'Agreement sent to the applicant for eSign');

  return (
    <div className="copyable mx-auto max-w-4xl p-4 sm:p-6">
      <button type="button" onClick={() => navigate('/dsa-applications')} className="mb-3 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft size={14} />All applications</button>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">{firmName || user.full_name}</h1>
          {firmName && <p className="text-sm text-foreground">Applicant: {user.full_name}</p>}
          <p className="text-xs text-muted-foreground">{user.phone} · {user.user_code} · current role {user.role} · {app.application_no}</p>
          <TypeTags app={app} />
        </div>
        <StatusPill status={status} asExecutive={app.intended?.approved_as === 'executive'} />
      </div>

      {flags.length > 0 && (
        <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-900/20">
          <div className="mb-1 flex items-center gap-1 text-sm font-semibold text-amber-900 dark:text-amber-100"><AlertTriangle size={14} />Verification flags</div>
          <ul className="list-disc pl-5 text-xs text-amber-900 dark:text-amber-100">{flags.map((f) => <li key={f.code}>{f.message}</li>)}</ul>
        </div>
      )}

      {app.correction && status === 'correction_needed' && (
        <div className="mb-4 rounded-lg border border-orange-300 bg-orange-50 p-3 text-sm text-orange-900 dark:border-orange-800 dark:bg-orange-900/20 dark:text-orange-100">
          Waiting for the applicant to fix: {(app.correction.steps || []).map((s: string) => STEP_LABELS[s]).join(', ')}. Note sent: “{app.correction.note}”
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          {sections.map((s) => (
            <div key={s} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <b className="text-sm text-foreground">{STEP_LABELS[s]}</b>
                {canEdit && LANE_EDITABLE[lane].includes(s) && editing !== s && !(s === 'kyc' && ['digilocker', 'aadhaar_otp'].includes(app.data?.kyc?.source)) && (
                  <button type="button" className="text-xs text-primary" onClick={() => setEditing(s)}>{app.data?.[s] ? 'Edit' : 'Add'}</button>
                )}
              </div>
              {editing === s ? (
                s === 'business_proof' ? (
                  <ProofEditor appId={id} app={app} onCancel={() => setEditing(null)}
                    onSave={async (data) => {
                      try {
                        await api.put(`/dsa-applications/${id}/details`, { step: s, data });
                        toast.success('Saved');
                        setEditing(null);
                        await load();
                      } catch (e: any) { toast.error(e.message || 'Could not save'); }
                    }} />
                ) : (
                  <StepEditor step={s} app={app} onCancel={() => setEditing(null)}
                    onSave={async (data) => {
                      try {
                        await api.put(`/dsa-applications/${id}/details`, { step: s, data });
                        toast.success('Saved');
                        setEditing(null);
                        await load();
                      } catch (e: any) {
                        // The bank check is down: the reviewer may save the account as not verified (flagged, not the payout account).
                        if (s === 'bank' && e.data?.can_save_unverified) {
                          if (!window.confirm('The bank check is not available right now.\n\nSave this account as NOT verified? The holder name you typed is used for now. It will not become the payout account until you re-verify it with the bank.')) return;
                          try {
                            await api.put(`/dsa-applications/${id}/details`, { step: s, data: { ...data, save_unverified: true } });
                            toast.success('Saved as not verified. Use Re-verify bank later.');
                            setEditing(null);
                            await load();
                          } catch (e2: any) { toast.error(e2.message || 'Could not save'); }
                          return;
                        }
                        toast.error(e.message || 'Could not save');
                      }
                    }} />
                )
              ) : app.data?.[s] ? (
                <div className="mt-2 space-y-1">
                  {summaryRows(s, app.data[s]).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3 text-xs"><span className="text-muted-foreground">{k}</span><span className="text-right text-foreground">{v}</span></div>
                  ))}
                  {s === 'bank' && (app.data.bank?.ifsc_details || app.data.bank?.verification_status) && (
                    <details className="pt-1 text-xs">
                      <summary className="cursor-pointer font-medium text-primary">Everything the bank check returned</summary>
                      <div className="mt-2 space-y-1 rounded-lg bg-muted/40 p-3">
                        {recordRows({
                          verification_status: app.data.bank.verification_status, bank_remark: app.data.bank.bank_response, bank_reference_no: app.data.bank.bank_rrn,
                          name_match: app.data.bank.name_match, penny_drop: app.data.bank.is_penny_drop, ifsc_details: app.data.bank.ifsc_details, verified_at: app.data.bank.verified_at,
                        }).map(([k, v]) => (
                          <div key={k} className="flex justify-between gap-3"><span className="text-muted-foreground">{k}</span><span className="max-w-[60%] break-words text-right text-foreground">{v}</span></div>
                        ))}
                      </div>
                    </details>
                  )}
                  {((s === 'pan' && app.data.pan?.manual) || (s === 'business_details' && app.data.business_details?.entity_pan_verified?.manual)) && (
                    <div className="flex justify-between gap-3 text-xs">
                      <span className="text-muted-foreground">Verified by</span>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">api-manual</span>
                    </div>
                  )}
                  {s === 'business_details' && app.data.business_details?.entity_pan_verified?.card_file_id && (
                    <div className="flex flex-wrap gap-3 pt-1">
                      <button type="button" className="inline-flex items-center gap-1 text-xs text-primary"
                        onClick={() => openDsaFile(app.data.business_details.entity_pan_verified.card_file_id, FILE_KIND_LABELS.business_pan_card).catch((e) => toast.error(e.message))}>
                        <ExternalLink size={12} />View the business PAN card
                      </button>
                    </div>
                  )}
                  {s === 'gst_udyam' && app.data.gst_udyam?.udyam_verified?.via && (
                    <div className="flex justify-between gap-3 text-xs">
                      <span className="text-muted-foreground">Verified by</span>
                      <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${app.data.gst_udyam.udyam_verified.via === 'otp' ? 'bg-green-100 text-green-800 dark:bg-green-950/40 dark:text-green-200' : 'bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200'}`}>
                        {app.data.gst_udyam.udyam_verified.via === 'otp' ? 'api-otp' : 'api-otpless'}
                      </span>
                    </div>
                  )}
                  {s === 'gst_udyam' && (app.data.gst_udyam?.gst || app.data.gst_udyam?.udyam) && (
                    <details className="pt-1 text-xs">
                      <summary className="cursor-pointer font-medium text-primary">
                        Everything the {app.data.gst_udyam.gst ? 'GST' : 'Udyam'} record returned
                      </summary>
                      <div className="mt-2 space-y-1 rounded-lg bg-muted/40 p-3">
                        {recordRows(app.data.gst_udyam.gst || app.data.gst_udyam.udyam).map(([k, v]) => (
                          <div key={k} className="flex justify-between gap-3"><span className="text-muted-foreground">{k}</span><span className="max-w-[60%] break-words text-right text-foreground">{v}</span></div>
                        ))}
                      </div>
                    </details>
                  )}
                  {s === 'gst_udyam' && app.data.gst_udyam?.document_file_id && (
                    <div className="flex flex-wrap gap-3 pt-1">
                      <button type="button" className="inline-flex items-center gap-1 text-xs text-primary"
                        onClick={() => openDsaFile(app.data.gst_udyam.document_file_id, app.data.gst_udyam.gst_choice === 'Has GST' ? 'GST document' : 'Udyam document').catch((e) => toast.error(e.message))}>
                        <ExternalLink size={12} />View the {app.data.gst_udyam.gst_choice === 'Has GST' ? 'GST' : 'Udyam'} document
                      </button>
                    </div>
                  )}
                  {s === 'gst_udyam' && app.data.gst_udyam?.udyam_certificate_file_id && (
                    <div className="flex flex-wrap gap-3 pt-1">
                      <button type="button" className="inline-flex items-center gap-1 text-xs text-primary"
                        onClick={() => openDsaFile(app.data.gst_udyam.udyam_certificate_file_id, FILE_KIND_LABELS.udyam_certificate).catch((e) => toast.error(e.message))}>
                        <ExternalLink size={12} />View the Udyam certificate (from the Udyam portal)
                      </button>
                    </div>
                  )}
                  {s === 'bank' && app.data.bank?.source === 'new' && app.data.bank.verified === false && ['draft', 'submitted', 'correction_needed', 'approved'].includes(status) && (
                    <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                      Not verified with the bank. It is not the payout account until it is verified.
                      <Button type="button" size="sm" variant="outline" className="mt-2 w-full" disabled={busy}
                        onClick={() => act(async () => {
                          try {
                            await api.post(`/dsa-applications/${id}/bank/reverify`, {});
                          } catch (e: any) {
                            if (!e.data?.name_mismatch) throw e;
                            if (!window.confirm(`${e.message}\n\nName at the bank: ${e.data.holder_name}`)) throw new Error('Not changed');
                            await api.post(`/dsa-applications/${id}/bank/reverify`, { accept_name_mismatch: true });
                          }
                        }, 'Bank account verified')}>
                        Re-verify bank
                      </Button>
                    </div>
                  )}
                  {s === 'kyc' && app.data.kyc?.source === 'digilocker' && (
                    <div className="flex flex-wrap gap-3 pt-1">
                      {files.filter((f) => f.kind === 'aadhaar_digilocker' || f.kind === 'pan_digilocker').map((f) => (
                        <button key={f.id} type="button" className="inline-flex items-center gap-1 text-xs text-primary"
                          onClick={() => openDsaFile(f.id, FILE_KIND_LABELS[f.kind]).catch((e) => toast.error(e.message))}>
                          <ExternalLink size={12} />View {FILE_KIND_LABELS[f.kind].toLowerCase()}
                        </button>
                      ))}
                    </div>
                  )}
                  {s === 'kyc' && app.data.kyc?.source === 'upload' && (
                    <div className="flex flex-wrap gap-3 pt-1">
                      {([['aadhaar_front', 'Aadhaar front'], ['aadhaar_back', 'Aadhaar back'], ['pan_front', 'PAN front'], ['pan_back', 'PAN back']] as [string, string][])
                        .filter(([k]) => app.data.kyc.files?.[k]).map(([k, label]) => (
                          <button key={k} type="button" className="inline-flex items-center gap-1 text-xs text-primary"
                            onClick={() => openDsaFile(app.data.kyc.files[k], label).catch((e) => toast.error(e.message))}>
                            <ExternalLink size={12} />View {label.toLowerCase()}
                          </button>
                        ))}
                    </div>
                  )}
                  {s === 'work_setup' && (app.data.work_setup?.office_photos || []).length > 0 && (
                    <div className="flex flex-wrap gap-3 pt-1">
                      {(app.data.work_setup.office_photos as any[]).map((ph, i) => (
                        <button key={ph.id} type="button" className="inline-flex items-center gap-1 text-xs text-primary"
                          onClick={() => openDsaFile(ph.id, `Office photo ${i + 1}`).catch((e) => toast.error(e.message))}>
                          <ExternalLink size={12} />View office photo {i + 1} ({officePhotoNote(ph, app.data.location)})
                        </button>
                      ))}
                    </div>
                  )}
                  {s === 'location' && app.data.location?.mode === 'gps' && (
                    <div className="pt-1">
                      <a className="inline-flex items-center gap-1 text-xs text-primary" target="_blank" rel="noopener noreferrer"
                        href={`https://www.openstreetmap.org/?mlat=${app.data.location.lat}&mlon=${app.data.location.lng}#map=18/${app.data.location.lat}/${app.data.location.lng}`}>
                        <ExternalLink size={12} />Open the location on a map
                      </a>
                    </div>
                  )}
                  {s === 'business_proof' && (
                    <div className="flex flex-wrap gap-3 pt-1">
                      {[...regDocsOf(app.data.business_proof).map((r) => [r.type, r.file_id]), ['Authority proof', app.data.business_proof.authority_doc_file_id],
                        ...((app.data.business_proof.office_photos || []) as any[]).map((ph, i) => [`${photoSlotTitle(ph, i)} (${officePhotoNote(ph, app.data.firm_address)})`, ph.id])].map(([label, fid]) => (
                        fid ? (
                          <button key={`${label}-${fid}`} type="button" className="inline-flex items-center gap-1 text-xs text-primary"
                            onClick={() => openDsaFile(fid as number, String(label)).catch((e) => toast.error(e.message))}>
                            <ExternalLink size={12} />View {String(label).toLowerCase()}
                          </button>
                        ) : null
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">Not filled yet.</p>
              )}
            </div>
          ))}
          <div className="rounded-xl border border-border bg-card p-4">
            <b className="text-sm text-foreground">All documents ({files.length})</b>
            <p className="mt-0.5 text-[11px] text-muted-foreground">Every file the applicant (or a reviewer) uploaded for this application.</p>
            {files.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">No documents uploaded.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {files.map((f, i) => {
                  const same = files.filter((x) => x.kind === f.kind);
                  // A firm's office photo is named by its slot (inside, building / gate, other) when it has one.
                  const slotted = f.kind === 'office_photo' ? ((app.data?.business_proof?.office_photos || []) as any[]).find((x) => x.id === f.id && x.slot) : null;
                  const label = slotted ? photoSlotTitle(slotted, 0) : (FILE_KIND_LABELS[f.kind] || f.kind) + (same.length > 1 ? ` ${same.indexOf(f) + 1}` : '');
                  return (
                    <li key={f.id ?? i} className="flex items-center justify-between gap-3 py-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-foreground">{label}</div>
                        <div className="truncate text-muted-foreground">{f.name}{f.size ? ` · ${f.size < 1048576 ? `${Math.round(f.size / 1024)} KB` : `${(f.size / 1048576).toFixed(1)} MB`}` : ''}</div>
                      </div>
                      <button type="button" className="inline-flex shrink-0 items-center gap-1 text-primary"
                        onClick={() => openDsaFile(f.id, label).catch((e) => toast.error(e.message))}>
                        <ExternalLink size={12} />View
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {app.data?.kyc && !files.some((f) => ['aadhaar_front', 'aadhaar_digilocker'].includes(f.kind)) && (
              <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                No Aadhaar document is stored for this application (KYC done with {KYC_SOURCE_LABELS[app.data.kyc.source] || 'the details given'}).
                {app.data.kyc.source === 'digilocker' ? ' DigiLocker verified the details above; the document itself was not saved for this application.' : ' Ask the applicant to verify again with DigiLocker or upload the documents if you need them.'}
              </p>
            )}
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <b className="text-sm text-foreground">{docTitle}</b>
              {app.agreement?.accepted_at ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <CheckCircle2 size={12} />
                  {signedOffline ? 'Signed offline' : 'eSigned via Aadhaar'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                  <Clock size={12} />
                  {agreementSentAt ? 'Sent, pending signature' : 'Not sent'}
                </span>
              )}
            </div>

            <div className="mt-2 space-y-1 text-xs text-muted-foreground">
              <div>Mobile verified: <span className="font-medium text-foreground">{app.otp_verified ? 'Yes' : 'No'}</span></div>
              <div>Consent: <span className="font-medium text-foreground">{app.consent ? `Accepted on ${fmt(app.consent.accepted_at)}` : 'Not yet'}</span></div>
              <div>
                Agreement Status:{' '}
                <span className="font-medium text-foreground">
                  {app.agreement?.accepted_at
                    ? `Signed by ${app.agreement.signed_name} on ${signedOffline ? new Date(app.agreement.accepted_at).toLocaleDateString() : fmt(app.agreement.accepted_at)}`
                    : agreementSentAt
                      ? `Sent for eSign on ${fmt(agreementSentAt)}, applicant has not signed yet`
                      : status === 'submitted' ? 'Not sent yet. Review the application, then send the agreement.' : 'Not sent yet'}
                </span>
              </div>
              {copyMissing && <div className="text-amber-700 dark:text-amber-300">The signed copy is not uploaded yet.</div>}
              {signedOffline && offline?.saved && ([
                ['Signer', `${offline.saved.signer_name}, ${offline.saved.signer_role}`],
                ['Place', offline.saved.place],
                ['Finonest signatory', `${offline.saved.finonest_signatory.name}, ${offline.saved.finonest_signatory.role}`],
                ['Stamp', `${offline.saved.stamp.number} · ₹${offline.saved.stamp.amount} · ${new Date(`${offline.saved.stamp.date}T00:00:00`).toLocaleDateString()}`],
                ['Reason', offline.saved.reason],
                ['Original kept at', offline.saved.original_location],
                ...(offline.saved.witnesses.length ? [['Witnesses', offline.saved.witnesses.join(', ')]] : []),
                ['Recorded by', `${offline.saved.recorded_by_name || '-'} on ${fmt(offline.saved.recorded_at)}`],
              ].map(([label, value]) => <div key={label}>{label}: <span className="break-words font-medium text-foreground">{value}</span></div>))}
              {app.esign?.mail_status && (
                <div>
                  Email copy:{' '}
                  <span className={`font-medium ${app.esign.mail_status === 'sent' ? 'text-foreground' : 'text-amber-700 dark:text-amber-300'}`}>
                    {app.esign.mail_status === 'sent' ? `Sent on ${fmt(app.esign.mail_at)}` : app.esign.mail_status === 'no_email' ? 'Not sent (no email on file)' : 'Not sent'}
                  </span>
                </div>
              )}
              {app.agreement?.accepted_at && app.esign?.provider === 'signcare' && (
                <div>
                  Audit trail: <span className="font-medium text-foreground">{app.agreement.audit_file_id ? 'Available' : 'Not received yet'}</span>
                </div>
              )}
              {app.esign?.estamp && (
                <div>
                  E-stamp:{' '}
                  <span className="font-medium text-foreground">
                    ₹{app.esign.estamp.amount ?? '-'} · {app.esign.estamp.state_code || '-'} · certificate {app.esign.estamp.certificate_no || app.esign.estamp.e_stamp_id || '-'}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-2 pt-2 border-t border-border">
              {!copyMissing && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs gap-1.5"
                  onClick={() => setShowAgreement(true)}
                >
                  <ExternalLink size={12} />
                  {app.agreement?.accepted_at ? 'View Signed Agreement' : 'Preview Agreement'}
                </Button>
              )}
              {app.agreement?.accepted_at && !copyMissing && (
                <Button
                  type="button"
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
                  onClick={() => downloadAgreementPdf(app.id, app.agreement?.file_id, `Signed_Agreement_${app.application_no || app.id}.pdf`).catch((e) => toast.error(e.message))}
                >
                  <Download size={12} />
                  Download Signed Agreement
                </Button>
              )}
              {app.agreement?.audit_file_id && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs gap-1.5"
                    onClick={() => openDsaFile(app.agreement.audit_file_id, FILE_KIND_LABELS.agreement_audit_trail).catch((e) => toast.error(e.message))}
                  >
                    <ExternalLink size={12} />
                    View Audit Trail
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs gap-1.5"
                    onClick={() => downloadAgreementPdf(app.id, app.agreement.audit_file_id, `Agreement_Audit_Trail_${app.application_no || app.id}.pdf`).catch((e) => toast.error(e.message))}
                  >
                    <Download size={12} />
                    Download Audit Trail
                  </Button>
                </>
              )}
              {status === 'submitted' && !agreementSigned && (
                <Button
                  type="button"
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(agreementSentAt
                      ? `Send the agreement to ${user.full_name || 'the applicant'} again as a reminder?`
                      : `Send the ${agreementTitle(CURRENT_AGREEMENT_VERSION)} to ${user.full_name || 'the applicant'} for Aadhaar eSign?`)) sendAgreement();
                  }}
                >
                  {agreementSentAt ? 'Send Agreement Again' : 'Send Agreement for eSign'}
                </Button>
              )}
              {offline?.saved?.board_resolution_file_id && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs gap-1.5"
                  onClick={() => openDsaFile(offline.saved!.board_resolution_file_id!, FILE_KIND_LABELS.agreement_board_resolution).catch((e) => toast.error(e.message))}
                >
                  <ExternalLink size={12} />
                  View Board Resolution
                </Button>
              )}
              {offline?.mode && (
                <Button type="button" variant="outline" size="sm" className="text-xs" disabled={busy} onClick={() => setShowOffline(true)}>
                  {{ new: 'Signed Offline', edit: 'Edit Offline Details', complete: 'Add Signed Copy' }[offline.mode]}
                </Button>
              )}
              {app.agreement?.accepted_at && !copyMissing && app.esign?.mail_status && app.esign.mail_status !== 'sent' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  disabled={busy}
                  onClick={() => act(() => api.post(`/dsa-applications/${app.id}/agreement/resend-email`, {}), 'Signed agreement emailed')}
                >
                  Resend Email
                </Button>
              )}
            </div>
            {offline && <OfflineAgreementDialog open={showOffline} onOpenChange={setShowOffline} app={app} info={offline} onSaved={load} />}
            <AgreementPdfViewer open={showAgreement} onOpenChange={setShowAgreement} appId={app.id} offline={signedOffline}
              fileId={app.agreement?.accepted_at ? app.agreement?.file_id : null}
              title={app.agreement?.accepted_at ? `Signed ${docTitle} · ${app.application_no || app.id}` : `${docTitle} (preview)`}
              filename={`${app.agreement?.accepted_at ? 'Signed_' : ''}Channel_Partner_Agreement_${app.application_no || app.id}.pdf`} />
          </div>
        </div>

        <div className="space-y-3">
          {status === 'submitted' && (
            <div className="space-y-3 rounded-xl border border-border bg-card p-4">
              <b className="text-sm text-foreground">Make this user a DSA</b>
              <p className="text-xs text-muted-foreground">Every DSA or Executive must report to a sales manager. Branch and other assignments can be changed later from the user's page.</p>
              <SalesManagerPicker value={managerId} onChange={setManagerId} />
              {flags.length > 0 && (
                <label className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5" checked={ack} onChange={(e) => setAck(e.target.checked)} /><span>I have checked the verification flags above.</span></label>
              )}
              {!agreementSigned && (
                <p className="text-[11px] text-amber-700 dark:text-amber-400">
                  {agreementSentAt ? 'Waiting for the applicant to eSign the agreement. A DSA can be approved once it is signed.' : 'Send the agreement for eSign, or add the copy signed offline. A DSA can be approved once it is signed.'}
                </p>
              )}
              <Button className="w-full" disabled={busy || !managerId || (flags.length > 0 && !ack) || !agreementSigned}
                onClick={() => { if (window.confirm(`Approve ${user.full_name} as a DSA? Their role changes to DSA now.`)) act(() => api.post(`/dsa-applications/${id}/approve`, { ack_checks: ack, note, reporting_to: Number(managerId) }), 'Approved. The user is now a DSA'); }}>
                Approve and make DSA
              </Button>
              <Button variant="outline" className="w-full" disabled={busy || !managerId || (flags.length > 0 && !ack)}
                onClick={() => { if (window.confirm(`Approve ${user.full_name} as an Executive? Their role changes to Executive now, reporting to the selected sales manager.`)) act(() => api.post(`/dsa-applications/${id}/approve`, { ack_checks: ack, note, reporting_to: Number(managerId), approve_as: 'executive' }), 'Approved. The user is now an Executive'); }}>
                Approve as Executive
              </Button>
              {!managerId && <p className="text-center text-[11px] text-amber-700 dark:text-amber-400">Select a sales manager to enable approval.</p>}
            </div>
          )}

          {(canCorrect || ['submitted', 'correction_needed'].includes(status)) && (
            <div className="space-y-3 rounded-xl border border-border bg-card p-4">
              {canCorrect && (
                <>
                  <b className="text-sm text-foreground">Send back for correction</b>
                  {beforeAgreement && (
                    <p className="text-xs text-muted-foreground">The applicant has not submitted yet. They fix the chosen steps, check the review and submit.</p>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {LANE_CORRECTABLE[lane].map((s) => (
                      <button key={s} type="button" onClick={() => setFixSteps((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]))}
                        className={`rounded-full border px-2.5 py-1 text-[11px] ${fixSteps.includes(s) ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground'}`}>{STEP_LABELS[s]}</button>
                    ))}
                  </div>
                </>
              )}
              <Input placeholder={canCorrect ? 'Note for the applicant (required)' : 'Reason for rejection'} value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="flex gap-2">
                {canCorrect && (
                  <Button variant="outline" className="flex-1" disabled={busy || fixSteps.length === 0 || note.trim().length < 3}
                    onClick={() => act(() => api.post(`/dsa-applications/${id}/request-correction`, { steps: fixSteps, note }), 'Sent back for correction')}>Request correction</Button>
                )}
                {['submitted', 'correction_needed'].includes(status) && (
                  <Button variant="destructive" className="flex-1" disabled={busy || note.trim().length < 3}
                    onClick={() => { if (window.confirm('Reject this application? The user stays in their current role.')) act(() => api.post(`/dsa-applications/${id}/reject`, { note }), 'Application rejected'); }}>Reject</Button>
                )}
              </div>
            </div>
          )}

          {['invited', 'draft', 'correction_needed'].includes(status) && (
            <div className="rounded-xl border border-border bg-card p-4">
              <Button variant="outline" className="w-full" disabled={busy}
                onClick={() => { if (window.confirm('Cancel this DSA invite?')) act(() => api.post(`/dsa-applications/${id}/cancel`, {}), 'Invite cancelled'); }}>Cancel invite</Button>
            </div>
          )}

          <div className="rounded-xl border border-border bg-card p-4">
            <b className="text-sm text-foreground">History</b>
            <ul className="mt-2 space-y-1.5">
              {res.events.map((e: any) => (
                <li key={e.id} className="text-xs"><span className="font-medium text-foreground">{e.action.replace(/_/g, ' ')}</span>
                  <span className="text-muted-foreground"> · {e.actor_name || 'system'} · {fmt(e.created_at)}</span></li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
