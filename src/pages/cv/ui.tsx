import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, XCircle } from 'lucide-react';

// Form parts of the CV loan steps, in the look of the Used Car Add Lead.

const field = 'w-full min-w-0 rounded-[14px] border bg-[#F9F9F7] px-4 py-[13px] text-[15px] text-[#191816] outline-none placeholder:text-[#9AA0A6] focus:border-[#01BED9] focus:bg-white focus:ring-2 focus:ring-[#01BED9]/25 disabled:opacity-60';
const border = (error?: string) => (error ? 'border-[#D92D20]' : 'border-transparent');
export const smallButton = 'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-[#161514] px-5 text-[13px] font-medium text-white hover:bg-[#2B2A28] disabled:opacity-40';
export const lightButton = 'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-[#DFE7EF] bg-white px-5 text-[13px] font-medium text-[#191816] hover:bg-[#F4F8FD] disabled:opacity-40';

export const Card = ({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) => (
  <section className="rounded-[24px] border border-[#DFE7EF] bg-white p-4 md:p-6">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[18px] font-semibold tracking-[-0.3px] text-[#191816]">{title}</h2>
        {hint && <p className="mt-0.5 text-[13px] text-[#696A67]">{hint}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);
export const Grid = ({ children }: { children: ReactNode }) => <div className="grid gap-4 sm:grid-cols-2">{children}</div>;

const ErrorText = ({ id, children }: { id?: string; children?: string }) => (children ? <p id={id} data-cv-error className="mt-1.5 text-[12px] font-medium text-[#B42318]">{children}</p> : null);
/** The field name, and below it the question to ask the customer, in the words a new team member can read out. */
const Label = ({ htmlFor, id, ask, children }: { htmlFor?: string; id?: string; ask?: string; children: ReactNode }) => (
  <div className="mb-1.5">
    <label htmlFor={htmlFor} id={id} className="block text-[13px] font-medium text-[#3D4650]">{children}</label>
    {ask && <p lang="hi-Latn" className="mt-0.5 text-[13px] leading-snug text-[#126878]">&ldquo;{ask}&rdquo;</p>}
  </div>
);

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { label: string; value: string; onChange: (v: string) => void; error?: string; hint?: ReactNode; wide?: boolean; ask?: string };
export function Input({ label, ask, value, onChange, error, hint, wide, className = '', ...rest }: InputProps) {
  const id = useId();
  return (
    <div className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
      <Label htmlFor={id} ask={ask}>{label}</Label>
      <input id={id} value={value} onChange={e => onChange(e.target.value)} aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} autoComplete="off" className={`${field} ${border(error)} ${className}`} {...rest} />
      {hint && !error && <div className="mt-1.5 text-[12px] text-[#696A67]">{hint}</div>}
      <ErrorText id={`${id}-e`}>{error}</ErrorText>
    </div>
  );
}

const withCommas = (v: string) => { const [whole, part] = v.split('.'); return (whole ? Number(whole).toLocaleString('en-IN') : '') + (part !== undefined ? `.${part}` : ''); };
/** Rupees: shown with Indian commas, kept as plain digits. */
export const Money = ({ onChange, value, ...rest }: InputProps) => <Input {...rest} inputMode="numeric" placeholder="₹" value={value && `₹${withCommas(value)}`} onChange={v => onChange(v.replace(/\D/g, '').slice(0, 10))} />;
export const Decimal = ({ onChange, ...rest }: InputProps) => <Input {...rest} inputMode="decimal" onChange={v => { if (/^\d{0,5}(\.\d{0,2})?$/.test(v)) onChange(v); }} />;

export type Option = { value: string; label: string };
export function Select({ label, ask, value, onChange, options, error, placeholder = 'Select', wide }: { label: string; ask?: string; value: string; onChange: (v: string) => void; options: Option[]; error?: string; placeholder?: string; wide?: boolean }) {
  const id = useId();
  return (
    <div className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
      <Label htmlFor={id} ask={ask}>{label}</Label>
      <select id={id} value={value} onChange={e => onChange(e.target.value)} aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} className={`${field} ${border(error)}`}>
        <option value="">{placeholder}</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ErrorText id={`${id}-e`}>{error}</ErrorText>
    </div>
  );
}

/** One or many choices as buttons. */
export function Choice({ label, ask, options, value, onChange, error, wide }: { label: string; ask?: string; options: (Option & { hint?: string })[]; value: string | string[]; onChange: (v: string) => void; error?: string; wide?: boolean }) {
  const id = useId();
  const many = Array.isArray(value);
  const cards = options.some(o => o.hint);
  return (
    <div className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
      <Label id={id} ask={ask}>{label}</Label>
      <div role={many ? 'group' : 'radiogroup'} aria-labelledby={id} className={cards ? 'grid gap-2.5 sm:grid-cols-2' : 'flex flex-wrap gap-2'}>
        {options.map(o => {
          const on = many ? value.includes(o.value) : value === o.value;
          return (
            <button key={o.value} type="button" role={many ? 'checkbox' : 'radio'} aria-checked={on} onClick={() => onChange(o.value)}
              className={`border text-left text-[14px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#01BED9] ${cards ? 'rounded-[16px] px-4 py-3' : 'h-11 rounded-full px-5'} ${on ? 'border-[#01BED9] bg-[#DFF6FA] text-[#0F2338]' : `bg-white text-[#191816] hover:bg-[#F4F8FD] ${error ? 'border-[#F3B8B2]' : 'border-[#DFE7EF]'}`}`}>
              {o.label}
              {o.hint && <span className="mt-0.5 block text-[12px] font-normal text-[#696A67]">{o.hint}</span>}
            </button>
          );
        })}
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

const TONES = {
  ok: { box: 'bg-[#DCF5E5] text-[#18744B]', Icon: CheckCircle2 },
  info: { box: 'bg-[#DFF6FA] text-[#126878]', Icon: Info },
  warn: { box: 'bg-[#FFF4E5] text-[#8A4B08]', Icon: AlertTriangle },
  stop: { box: 'bg-[#FEECEA] text-[#B42318]', Icon: XCircle },
};
export type Tone = keyof typeof TONES;
export function Note({ tone, children, action }: { tone: Tone; children: ReactNode; action?: ReactNode }) {
  const { box, Icon } = TONES[tone];
  return (
    <div role={tone === 'stop' ? 'alert' : 'status'} data-cv-error={tone === 'stop' ? true : undefined} className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] px-4 py-3 text-[13px] font-medium ${box}`}>
      <Icon size={17} className="shrink-0" />
      <div className="min-w-0 flex-1 basis-[200px]">{children}</div>
      {action}
    </div>
  );
}
export const Busy = ({ children }: { children: ReactNode }) => <p role="status" className="flex items-center gap-2 text-[13px] text-[#696A67]"><Loader2 size={15} className="animate-spin" />{children}</p>;

/** Read-only facts. A missing one says so instead of being left out. */
export const Facts = ({ rows }: { rows: [string, string | number | null | undefined][] }) => (
  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-3">
    {rows.map(([label, value]) => {
      const missing = value === '' || value == null;
      return (
        <div key={label} className="min-w-0">
          <dt className="text-[12px] text-[#696A67]">{label}</dt>
          <dd className={`mt-0.5 break-words text-[14px] font-medium ${missing ? 'text-[#8A97A5]' : 'text-[#191816]'}`}>{missing ? 'Not available' : value}</dd>
        </div>
      );
    })}
  </dl>
);

export const rupees = (n: number | null | undefined) => (n == null || isNaN(n) ? '' : `₹${Math.round(n).toLocaleString('en-IN')}`);
export const percent = (n: number | null | undefined) => (n == null ? '' : `${Math.round(n * 100) / 100}%`);
