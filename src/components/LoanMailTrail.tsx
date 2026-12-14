import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Mail, Paperclip, RefreshCw, Send, X } from 'lucide-react';
import { api } from '@/lib/api';

// Mail Trail of a loan: the Outlook thread with the lender. The thread starts when the application is
// sent to the bank's Sales Manager (an admin can also start one by hand); replies from the bank land
// in the same thread.

interface TrailAttachment { id: string; name: string; contentType?: string; contentBytes?: string; size?: number }
interface TrailMessage { id: string; subject: string; from?: string; receivedDateTime?: string; bodyPreview?: string; body?: string; attachments?: TrailAttachment[] }
interface Trail { hasThread: boolean; conversationId: string | null; messages: TrailMessage[] }
interface LoanDoc { id: number; file_name?: string; document_type?: string }

interface Props {
  loanId: string | number;
  documents: LoanDoc[];
  /** Admin only: start a free-form mail, or add people to a thread. */
  canStartThread: boolean;
}

const API_URL = import.meta.env.VITE_API_URL || '/api';
const field = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15';

/** Plain text typed by the admin → safe HTML for the mail body. */
const toHtml = (text: string) => text
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  .replace(/\n/g, '<br/>');

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e || 'Something went wrong'));

function downloadAttachment(a: TrailAttachment) {
  if (!a.contentBytes) return;
  const bytes = Uint8Array.from(atob(a.contentBytes), c => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: a.contentType || 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url; link.download = a.name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export default function LoanMailTrail({ loanId, documents, canStartThread }: Props) {
  const [trail, setTrail] = useState<Trail | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [docIds, setDocIds] = useState<number[]>([]);

  const load = async () => {
    setLoading(true);
    try {
      setTrail(await api.get(`/loans/${loanId}/mail-trail`));
    } catch (e) {
      toast.error(`Could not load the mail trail: ${errText(e)}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [loanId]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => { setTo(''); setCc(''); setSubject(''); setBody(''); setFiles([]); setDocIds([]); };

  const sendNew = async () => {
    if (!to.trim() || !subject.trim() || !body.trim()) { toast.error('To, subject and message are required.'); return; }
    setSending(true);
    try {
      await api.post(`/loans/${loanId}/mail-trail`, { to: to.trim(), cc: cc.trim() || undefined, subject: subject.trim(), html: toHtml(body.trim()) });
      toast.success('Mail sent.');
      reset();
      await load();
    } catch (e) {
      toast.error(`Could not send the mail: ${errText(e)}`);
    } finally {
      setSending(false);
    }
  };

  const reply = async () => {
    if (!body.trim()) { toast.error('Write a reply first.'); return; }
    setSending(true);
    try {
      const form = new FormData();
      form.append('text', toHtml(body.trim()));
      form.append('cc', cc.trim());
      form.append('documentIds', JSON.stringify(docIds));
      files.forEach(f => form.append('documents', f));
      const token = localStorage.getItem('auth_token');
      const res = await fetch(`${API_URL}/loans/${loanId}/mail-trail/reply`, {
        method: 'POST', body: form, headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(typeof data.error === 'string' ? data.error : data.message || res.statusText);
      }
      toast.success('Reply sent.');
      reset();
      await load();
    } catch (e) {
      toast.error(`Could not send the reply: ${errText(e)}`);
    } finally {
      setSending(false);
    }
  };

  const hasThread = Boolean(trail?.hasThread);
  const messages = [...(trail?.messages || [])].sort((a, b) => String(a.receivedDateTime).localeCompare(String(b.receivedDateTime)));

  return (
    <div className="stat-card flex flex-col gap-4">
        <div>
          <h3 className="flex items-center gap-2 font-semibold text-foreground"><Mail size={18} className="text-primary" /> Mail trail</h3>
          <p className="text-sm text-muted-foreground">Email thread with the lender for this application.</p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {hasThread ? `${messages.length} message${messages.length === 1 ? '' : 's'}` : 'No thread yet'}
            </p>
            <button type="button" onClick={load} disabled={loading} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline disabled:opacity-50">
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>

          {loading && !trail ? (
            <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 size={14} className="animate-spin" /> Loading mails…</p>
          ) : !hasThread ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">
              No mail has gone to the lender for this loan yet. {canStartThread ? 'Send it to the Sales Manager from Loan Info, or start one below.' : 'Send it to the Sales Manager from Loan Info.'}
            </p>
          ) : (
            messages.map(m => (
              <div key={m.id} className="rounded-lg border border-border bg-card p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">{m.from || 'Unknown sender'}</p>
                  <p className="text-[11px] text-muted-foreground">{m.receivedDateTime ? new Date(m.receivedDateTime).toLocaleString('en-IN') : ''}</p>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{m.subject}</p>
                {(m.body || m.bodyPreview) && <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{(m.body || m.bodyPreview || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim()}</p>}
                {(m.attachments || []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.attachments!.map(a => (
                      <button key={a.id} type="button" onClick={() => downloadAttachment(a)} disabled={!a.contentBytes}
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] font-medium hover:bg-muted disabled:opacity-50">
                        <Paperclip size={11} /> {a.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {(hasThread || canStartThread) && <div className="space-y-2 border-t border-border pt-3">
          <p className="text-sm font-semibold">{hasThread ? 'Reply to all' : 'Start a mail'}</p>
          {!hasThread && (
            <>
              <input className={field} placeholder="To (comma-separated emails)" value={to} onChange={e => setTo(e.target.value)} />
              <input className={field} placeholder="Subject" value={subject} onChange={e => setSubject(e.target.value)} />
            </>
          )}
          {canStartThread && <input className={field} placeholder={hasThread ? 'Add CC (optional, comma-separated)' : 'CC (optional, comma-separated)'} value={cc} onChange={e => setCc(e.target.value)} />}
          <textarea className={`${field} min-h-[90px] resize-y`} placeholder="Message" value={body} onChange={e => setBody(e.target.value)} />

          {hasThread && (
            <div className="space-y-2">
              {documents.length > 0 && (
                <details className="rounded-lg border border-border px-3 py-2 text-sm">
                  <summary className="cursor-pointer font-medium">Attach loan documents ({docIds.length} selected)</summary>
                  <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                    {documents.map(d => (
                      <label key={d.id} className="flex items-center gap-2 text-xs">
                        <input type="checkbox" checked={docIds.includes(d.id)}
                          onChange={e => setDocIds(v => (e.target.checked ? [...v, d.id] : v.filter(x => x !== d.id)))} />
                        <span className="truncate">{d.file_name || d.document_type || `Document ${d.id}`}</span>
                      </label>
                    ))}
                  </div>
                </details>
              )}
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
                <Paperclip size={12} /> Attach files
                <input type="file" multiple className="hidden" onChange={e => { setFiles(v => [...v, ...Array.from(e.target.files || [])].slice(0, 10)); e.target.value = ''; }} />
              </label>
              {files.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {files.map((f, i) => (
                    <span key={`${f.name}-${i}`} className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-[11px]">
                      {f.name}
                      <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(v => v.filter((_, j) => j !== i))}><X size={11} /></button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <button type="button" onClick={hasThread ? reply : sendNew} disabled={sending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} {hasThread ? 'Send reply' : 'Send mail'}
            </button>
          </div>
        </div>}
    </div>
  );
}
