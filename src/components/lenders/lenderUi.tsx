// Building blocks of the Lender → Product → Branch admin screens, in the Figma
// "Finonest — Lender, Products & Serviceability" layout. Colours come from the app theme
// (src/index.css): primary (Ocean Blue), foreground, muted-foreground, border, destructive;
// emerald is kept only for the Active status.
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export const ink = 'text-foreground';
export const muted = 'text-muted-foreground';

export function LenderPage({ children }: { children: ReactNode }) {
  return <div className={cn('mx-auto w-full max-w-[1080px] space-y-6 pb-10 font-sans', ink)}>{children}</div>;
}

export function PageHeader({ title, subtitle, badge, actions }: { title: ReactNode; subtitle?: ReactNode; badge?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0 space-y-1.5">
        <h1 className="text-2xl font-bold leading-tight">{title}</h1>
        {subtitle && <p className={cn('text-sm', muted)}>{subtitle}</p>}
      </div>
      {badge}
      {actions && <div className="flex items-center gap-3">{actions}</div>}
    </div>
  );
}

/** "AU Small Finance Bank  /  Used Car Loan  /  New branch", with the earlier parts clickable. */
export function Crumbs({ items }: { items: { label: string; onClick?: () => void }[] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {items.map((item, i) => (
        <span key={i} className="inline-flex items-center gap-2">
          {i > 0 && <span aria-hidden>/</span>}
          {item.onClick ? <button type="button" onClick={item.onClick} className="hover:underline">{item.label}</button> : <span>{item.label}</span>}
        </span>
      ))}
    </span>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn('rounded-xl border border-border bg-white p-6', className)}>{children}</section>;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean };

export function PrimaryButton({ className, busy, children, disabled, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} disabled={disabled || busy}
      className={cn('inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-primary/40', className)}>
      {busy && <Loader2 size={15} className="animate-spin" />}{children}
    </button>
  );
}

export function SecondaryButton({ className, busy, children, disabled, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} disabled={disabled || busy}
      className={cn('inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-white px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-50', className)}>
      {busy && <Loader2 size={15} className="animate-spin" />}{children}
    </button>
  );
}

/** Selectable chip: products, subproducts, vehicle categories, Yes / No. */
export function Chip({ selected, onClick, children, tone = 'brand', disabled }: { selected?: boolean; onClick?: () => void; children: ReactNode; tone?: 'brand' | 'green'; disabled?: boolean }) {
  const on = tone === 'green'
    ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm hover:bg-emerald-700'
    : 'border-primary bg-primary text-primary-foreground shadow-sm hover:bg-primary/90';
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={Boolean(selected)}
      className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50',
        selected ? on : 'border-border bg-white text-foreground hover:border-primary/50 hover:bg-primary/5 hover:text-primary')}>
      {selected && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}
      {children}
    </button>
  );
}

export function StatusBadge({ status }: { status: string | null | undefined }) {
  const active = (status || 'active').toLowerCase() === 'active';
  return (
    <span className={cn('inline-flex h-9 shrink-0 items-center rounded-lg px-3 text-[13px] font-semibold',
      active ? 'bg-emerald-50 text-emerald-700' : 'bg-muted text-muted-foreground')}>
      {active ? 'Active' : 'Inactive'}
    </span>
  );
}

/** Small teal tag, e.g. "Geolimit: 50 km" or the coverage summary. */
export function Tag({ children }: { children: ReactNode }) {
  return <span className="inline-flex min-h-9 items-center rounded-lg bg-primary/10 px-3 py-1.5 text-[13px] font-semibold text-primary">{children}</span>;
}

export function Note({ children, tone = 'info', className }: { children: ReactNode; tone?: 'info' | 'error'; className?: string }) {
  return (
    <div role={tone === 'error' ? 'alert' : undefined}
      className={cn('rounded-lg px-4 py-3 text-[13px]', tone === 'error' ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary', className)}>
      {children}
    </div>
  );
}

export function SectionTitle({ children, size = 'lg' }: { children: ReactNode; size?: 'md' | 'lg' }) {
  return <h2 className={cn('font-semibold leading-snug', size === 'lg' ? 'text-xl' : 'text-[18px]')}>{children}</h2>;
}

export function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return <label htmlFor={htmlFor} className={cn('block text-[13px] font-semibold', muted)}>{children}</label>;
}

export function TextField({ label, id, error, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; id: string; error?: string | null }) {
  return (
    <div className={cn('space-y-2', className)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <input id={id} {...rest} aria-invalid={Boolean(error)}
        className={cn('h-[46px] w-full rounded-lg border bg-white px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/15',
          error ? 'border-destructive/60' : 'border-border')} />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function Loading({ text = 'Loading…' }: { text?: string }) {
  return <div className={cn('flex items-center gap-2 py-10 text-sm', muted)}><Loader2 size={16} className="animate-spin" /> {text}</div>;
}

export function EmptyState({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="space-y-2 py-10">
      <p className="text-2xl font-semibold">{title}</p>
      {lines.map(l => <p key={l} className={cn('text-[13px]', muted)}>{l}</p>)}
    </div>
  );
}
