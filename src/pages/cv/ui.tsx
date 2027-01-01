import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Info, Loader2, XCircle } from 'lucide-react';

// Form parts of the Commercial Vehicle loan steps, in the Used Car Add Lead look:
// phones and tablets: outlined box whose label sits on its top border (Auto Partner app);
// laptops (md and up): small grey label above a plain grey box (Figma partner screens).

export const smallButton = 'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-[#161514] px-5 text-[13px] font-medium text-white hover:bg-[#2B2A28] disabled:cursor-not-allowed disabled:opacity-40';
export const lightButton = 'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-5 text-[13px] font-medium text-[#191816] hover:bg-[#F4F8FD] disabled:cursor-not-allowed disabled:opacity-40';

/** One part of a step, inside the step's main card: title, then its fields. */
export const Card = ({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) => (
  <section className="min-w-0 border-b border-[#EEF2F6] pb-5 last:border-b-0 last:pb-0 md:pb-6">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold text-[#0B1E36] md:text-lg md:font-medium md:text-[#0F2338]">{title}</h3>
        {hint && <p className="mt-0.5 text-[13px] text-[#64748B] md:text-[#5B6B7C]">{hint}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

export const Grid = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-1 gap-x-4 gap-y-5 md:grid-cols-2 md:gap-y-4">{children}</div>;

const ErrorText = ({ id, children }: { id?: string; children?: string }) => (children ? <p id={id} data-cv-error className="mt-1.5 text-[12px] font-medium text-[#B42318]">{children}</p> : null);
const Hint = ({ children }: { children?: ReactNode }) => (children ? <div className="mt-1.5 text-[12px] text-[#64748B] md:text-[#5B6B7C]">{children}</div> : null);

// Box: phones outlined white (h-11), laptops plain grey (h-12), as the Used Car fields.
const box = (error?: string) => `peer h-11 w-full min-w-0 rounded-[10px] border bg-white px-3 text-sm font-semibold text-[#0B1E36] outline-none transition-colors placeholder:text-transparent focus:placeholder:text-[#94A3B8] focus:border-[#01BED9] focus:ring-2 focus:ring-[#01BED9]/15 disabled:opacity-60 md:h-12 md:rounded-[12px] md:bg-[#F5F5F5] md:px-4 md:font-medium md:text-[#0F2338] md:placeholder:text-[#8A97A5] md:focus:bg-white md:focus:ring-[#01BED9]/20 ${error ? 'border-red-400 md:border-red-400 md:bg-red-50/40' : 'border-[#CBD5E1] md:border-transparent'}`;
// Label: on the box's top border once filled or focused (phones), above the box (laptops).
const labelFloatingAt = (floatLeft: string) => `pointer-events-none absolute ${floatLeft} top-0 z-10 max-w-[calc(100%-1.5rem)] -translate-y-1/2 truncate bg-white px-1 text-[11px] font-semibold leading-4 text-[#64748B] transition-all duration-150 md:static md:order-first md:mb-1.5 md:block md:h-[18px] md:max-w-none md:translate-y-0 md:bg-transparent md:px-0 md:text-xs md:font-normal md:leading-[18px] md:text-[#5B6B7C]`;
const labelFloating = labelFloatingAt('left-2.5');
// While empty and not focused, the phone label sits inside the box.
const labelInsideAt = (insideLeft: string, floatLeft: string) => `peer-placeholder-shown:${insideLeft} peer-placeholder-shown:top-[22px] peer-placeholder-shown:bg-transparent peer-placeholder-shown:px-0 peer-placeholder-shown:text-sm peer-placeholder-shown:font-normal peer-focus:${floatLeft} peer-focus:top-0 peer-focus:bg-white peer-focus:px-1 peer-focus:text-[11px] peer-focus:font-semibold peer-focus:text-[#0E7490] md:peer-placeholder-shown:bg-transparent md:peer-placeholder-shown:px-0 md:peer-placeholder-shown:text-xs md:peer-focus:bg-transparent md:peer-focus:px-0 md:peer-focus:text-xs md:peer-focus:font-normal md:peer-focus:text-[#5B6B7C]`;
const fixedLabel = 'mb-1.5 block text-xs font-semibold text-[#475569] md:h-[18px] md:font-normal md:leading-[18px] md:text-[#5B6B7C]';

// Number plate / PAN tag at the start of the box on phones, as the Used Car page.
const TAGS = { IND: 'bg-[#1B4A9C]', PAN: 'bg-[#0B1E36]' } as const;
// Tailwind reads classes from the text, so the ones built above are named here in full:
// left-2.5 left-[50px] peer-placeholder-shown:left-3 peer-placeholder-shown:left-[60px] peer-focus:left-2.5 peer-focus:left-[50px]
const LABEL_PLAIN = `${labelFloatingAt('left-2.5')} ${labelInsideAt('left-3', 'left-2.5')}`;
const LABEL_TAGGED = `${labelFloatingAt('left-[50px]')} ${labelInsideAt('left-[60px]', 'left-[50px]')} md:left-auto`;

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { label: string; value: string; onChange: (v: string) => void; error?: string; hint?: ReactNode; wide?: boolean; tag?: keyof typeof TAGS };
export function Input({ label, value, onChange, error, hint, wide, tag, className = '', placeholder, ...rest }: InputProps) {
  const id = useId();
  return (
    <div className={`min-w-0 ${wide ? 'md:col-span-2' : ''}`}>
      <div className="relative flex flex-col">
        <input id={id} value={value} placeholder={placeholder || ' '} onChange={e => onChange(e.target.value)} aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} autoComplete="off"
          className={`${box(error)} ${tag ? `max-md:border-2 max-md:pl-[60px] max-md:font-extrabold max-md:uppercase max-md:tracking-[0.12em] ${error ? 'max-md:border-red-500' : 'max-md:border-[#0B1E36]'}` : ''} ${className}`} {...rest} />
        <label htmlFor={id} className={tag ? LABEL_TAGGED : LABEL_PLAIN}>{label}</label>
        {tag && <span aria-hidden className={`absolute left-0 top-0 flex h-11 items-center rounded-l-[10px] px-2.5 text-[11px] font-extrabold tracking-wide text-white md:hidden ${TAGS[tag]}`}>{tag}</span>}
      </div>
      {!error && <Hint>{hint}</Hint>}
      <ErrorText id={`${id}-e`}>{error}</ErrorText>
    </div>
  );
}

const withCommas = (v: string) => { const [whole, part] = v.split('.'); return (whole ? Number(whole).toLocaleString('en-IN') : '') + (part !== undefined ? `.${part}` : ''); };
/** Rupees: shown with Indian commas, kept as plain digits. */
export const Money = ({ onChange, value, ...rest }: InputProps) => <Input {...rest} inputMode="numeric" placeholder="₹" value={value && `₹${withCommas(value)}`} onChange={v => onChange(v.replace(/\D/g, '').slice(0, 10))} />;
export const Decimal = ({ onChange, ...rest }: InputProps) => <Input {...rest} inputMode="decimal" onChange={v => { if (/^\d{0,5}(\.\d{0,2})?$/.test(v)) onChange(v); }} />;

export type Option = { value: string; label: string };
export function Select({ label, value, onChange, options, error, placeholder = 'Select', wide, hint }: { label: string; value: string; onChange: (v: string) => void; options: Option[]; error?: string; placeholder?: string; wide?: boolean; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className={`min-w-0 ${wide ? 'md:col-span-2' : ''}`}>
      <div className="relative flex flex-col">
        <select id={id} value={value} onChange={e => onChange(e.target.value)} aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} className={`${box(error)} cursor-pointer appearance-none pr-9 ${value ? '' : '!text-[#64748B] md:!text-[#8A97A5]'}`}>
          <option value="">{placeholder}</option>
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {/* A select has no empty placeholder: its label always sits on the border (phones) or above (laptops). */}
        <label htmlFor={id} className={labelFloating}>{label}</label>
        <ChevronDown aria-hidden className="pointer-events-none absolute bottom-3.5 right-3 h-4 w-4 text-[#64748B] md:bottom-4 md:right-4" />
      </div>
      {!error && <Hint>{hint}</Hint>}
      <ErrorText id={`${id}-e`}>{error}</ErrorText>
    </div>
  );
}

/** A dropdown where more than one answer can be ticked, with a short line under each answer. */
export function MultiSelect({ label, options, value, onToggle, error, wide }: { label: string; options: (Option & { hint?: string })[]; value: string[]; onToggle: (v: string) => void; error?: string; wide?: boolean }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent | TouchEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('touchstart', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('touchstart', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const text = options.filter(o => value.includes(o.value)).map(o => o.label).join(', ');
  return (
    <div ref={ref} className={`relative min-w-0 ${wide ? 'md:col-span-2' : ''}`}>
      <div className="relative flex flex-col">
        <button id={id} type="button" aria-haspopup="listbox" aria-expanded={open} aria-invalid={!!error} onClick={() => setOpen(o => !o)}
          className={`${box(error)} flex cursor-pointer items-center pr-9 text-left ${text ? '' : '!text-[#64748B] md:!text-[#8A97A5]'}`}>
          <span className="truncate">{text || 'Select'}</span>
        </button>
        <label htmlFor={id} className={labelFloating}>{label}</label>
        <ChevronDown aria-hidden className={`pointer-events-none absolute bottom-3.5 right-3 h-4 w-4 text-[#64748B] transition-transform md:bottom-4 md:right-4 ${open ? 'rotate-180' : ''}`} />
      </div>
      {open && (
        <div role="listbox" aria-multiselectable="true" aria-label={label} className="absolute left-0 right-0 z-30 mt-1 rounded-[12px] border border-[#DFE7EF] bg-white p-1 shadow-[0_8px_24px_rgba(15,35,56,0.12)]">
          {options.map(o => {
            const on = value.includes(o.value);
            return (
              <label key={o.value} role="option" aria-selected={on} className="flex cursor-pointer items-start gap-3 rounded-[10px] px-3 py-2.5 hover:bg-[#F4F8FD]">
                <input type="checkbox" checked={on} onChange={() => onToggle(o.value)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#01BED9]" />
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold text-[#0B1E36]">{o.label}</span>
                  {o.hint && <span className="block text-[12px] text-[#64748B]">{o.hint}</span>}
                </span>
              </label>
            );
          })}
          <button type="button" onClick={() => setOpen(false)} className="mt-1 w-full rounded-[10px] py-2 text-[13px] font-semibold text-[#0E7490] hover:bg-[#F4F8FD]">Done</button>
        </div>
      )}
      <ErrorText id={`${id}-e`}>{error}</ErrorText>
    </div>
  );
}

const OTHER = '__other__';
/**
 * The Used Car email and address fields: a dropdown of what the credit report has, with "Other (Manual Entry)"
 * opening a box to type. With nothing from the report it is only the box.
 */
export function PickOrType({ label, typeLabel, value, options, onPick, onType, error, type, wide }: { label: string; typeLabel: string; value: string; options: string[]; onPick: (v: string) => void; onType: (v: string) => void; error?: string; type?: string; wide?: boolean }) {
  const listed = options.includes(value);
  const [other, setOther] = useState(!!value && !listed);
  if (!options.length) return <Input wide={wide} label={label} type={type} value={value} error={error} onChange={onType} />;
  const chosen = listed ? value : other ? OTHER : '';
  return (
    <>
      <Select wide={wide} label={label} value={chosen} error={chosen === OTHER ? undefined : error} options={[...options.map(o => ({ value: o, label: o })), { value: OTHER, label: 'Other (Manual Entry)' }]}
        onChange={v => { if (v === OTHER) { setOther(true); onType(''); } else { setOther(false); if (v) onPick(v); else onType(''); } }} />
      {chosen === OTHER && <Input wide={wide} label={typeLabel} type={type} value={value} error={error} onChange={onType} />}
    </>
  );
}

/** One or many choices: pills as on the Used Car page, or cards when a choice has a line under it. */
export function Choice({ label, options, value, onChange, error, wide }: { label: string; options: (Option & { hint?: string })[]; value: string | string[]; onChange: (v: string) => void; error?: string; wide?: boolean }) {
  const id = useId();
  const many = Array.isArray(value);
  const cards = options.some(o => o.hint);
  return (
    <div className={`min-w-0 ${wide ? 'md:col-span-2' : ''}`}>
      <span id={id} className={fixedLabel}>{label}</span>
      <div role={many ? 'group' : 'radiogroup'} aria-labelledby={id} className={cards ? 'grid gap-2.5 sm:grid-cols-2' : 'flex flex-wrap gap-2'}>
        {options.map(o => {
          const on = many ? value.includes(o.value) : value === o.value;
          return (
            <button key={o.value} type="button" role={many ? 'checkbox' : 'radio'} aria-checked={on} onClick={() => onChange(o.value)}
              className={`border text-left font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#01BED9] ${cards ? 'rounded-[14px] px-4 py-3 text-[14px]' : 'h-9 rounded-full px-4 text-[13px] md:h-10'} ${on ? 'border-[#0B1E36] bg-[#0B1E36] text-white' : 'border-[#E2E8F0] bg-white text-[#0B1E36] hover:border-[#94A3B8]'}`}>
              {o.label}
              {o.hint && <span className={`mt-0.5 block text-[12px] font-normal ${on ? 'text-white/75' : 'text-[#64748B]'}`}>{o.hint}</span>}
            </button>
          );
        })}
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

const TONES = {
  ok: { cls: 'bg-[#E3F5EA] text-[#18744B]', Icon: CheckCircle2 },
  info: { cls: 'bg-[#EEF5FB] text-[#1F5F99]', Icon: Info },
  warn: { cls: 'bg-[#FFF6EE] text-[#C2570C]', Icon: AlertTriangle },
  stop: { cls: 'bg-[#FEECEA] text-[#B42318]', Icon: XCircle },
};
export type Tone = keyof typeof TONES;
export function Note({ tone, children, action }: { tone: Tone; children: ReactNode; action?: ReactNode }) {
  const { cls, Icon } = TONES[tone];
  return (
    <div role={tone === 'stop' ? 'alert' : 'status'} data-cv-error={tone === 'stop' ? true : undefined} className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[12px] px-3.5 py-2.5 text-[13px] font-medium ${cls}`}>
      <Icon size={16} className="shrink-0" />
      <div className="min-w-0 flex-1 basis-[200px]">{children}</div>
      {action}
    </div>
  );
}
export const Busy = ({ children }: { children: ReactNode }) => <p role="status" className="flex items-center gap-2 text-[13px] text-[#64748B]"><Loader2 size={15} className="animate-spin" />{children}</p>;

/** Read-only facts, as the Used Car review fields. A missing one says so instead of being left out. */
export const Facts = ({ rows }: { rows: [string, string | number | null | undefined][] }) => (
  <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
    {rows.map(([label, value]) => {
      const missing = value === '' || value == null;
      return (
        <div key={label} className="min-w-0">
          <dt className="mb-1 text-[12px] text-[#64748B] md:mb-1.5 md:text-[13px] md:text-[#696A67]">{label}</dt>
          <dd className={`break-words rounded-[12px] bg-[#F8FAFC] px-3 py-2.5 text-[14px] font-semibold md:rounded-[14px] md:bg-[#F9F9F7] md:px-4 md:py-3 md:font-medium ${missing ? 'text-[#8A97A5]' : 'text-[#191816]'}`}>{missing ? 'Not available' : value}</dd>
        </div>
      );
    })}
  </dl>
);

export const rupees = (n: number | null | undefined) => (n == null || isNaN(n) ? '' : `₹${Math.round(n).toLocaleString('en-IN')}`);
export const percent = (n: number | null | undefined) => (n == null ? '' : `${Math.round(n * 100) / 100}%`);
