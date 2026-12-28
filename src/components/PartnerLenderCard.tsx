import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, Info, Share2, Sparkles } from 'lucide-react';
import { resolveImageUrl } from '@/lib/api';
import { APPROVAL_LEVELS } from '@/lib/approvalChance';

export type PartnerLenderData = {
  name: string;
  logoUrl?: string;
  emi: string;
  roi: string;
  loanAmount: string;
  tenure: string;
  scheme?: string;
  tags: string[];
  ineligible: boolean;
  reasons: string[];
  nonStp: string[];
  notes: string[];
  /** Figures worked out from this lender's own policy (marked with a star). */
  fromPolicy: boolean;
  /** Approval chance, 0 = Very Low … 4 = Very High (lib/approvalChance). Not shown when missing. */
  approval?: number;
};

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0">
    <p className="text-[13px] text-[#696A67]">{label}</p>
    <p className="mt-0.5 text-[15px] font-medium leading-6 text-[#191816]">{value}</p>
  </div>
);

// Lender brand: a logo kept in the app (same files as finonest.com) and the lender's own colour.
// Names are matched on whole words, so "AU" does not match "Bajaj Auto".
const BRANDS: { key: string; logo?: string; color: string }[] = [
  { key: 'hdfc', logo: 'hdfc-bank', color: '#004C8F' },
  { key: 'icici', logo: 'icici-bank', color: '#AE282E' },
  { key: 'axis', logo: 'axis-bank', color: '#97144D' },
  { key: 'kotak', logo: 'kotak-mahindra-prime', color: '#ED1C24' },
  { key: 'mahindra', logo: 'mahindra-finance', color: '#C8102E' },
  { key: 'hero', logo: 'hero-fincorp', color: '#E4002B' },
  { key: 'tata', logo: 'tata-capital', color: '#1E5AA8' },
  { key: 'bajaj', logo: 'bajaj-finserv', color: '#0072BC' },
  { key: 'au', logo: 'au-small-finance-bank', color: '#6D2077' },
  { key: 'chola|cholamandalam', logo: 'cholamandalam-finance', color: '#0B6E4F' },
  { key: 'poonawalla', logo: 'poonawalla-fincorp', color: '#1D3E8A' },
  { key: 'idfc', logo: 'idfc-first-bank', color: '#9C1D27' },
  { key: 'indusind', logo: 'indusind-bank', color: '#8B1D41' },
  { key: 'yes', logo: 'yes-bank', color: '#00518F' },
  { key: 'federal', logo: 'federal-bank', color: '#F7A800' },
  { key: 'equitas', logo: 'equitas-small-finance-bank', color: '#F58220' },
  { key: 'bandhan', logo: 'bandhan-bank', color: '#E2231A' },
  { key: 'hdb', logo: 'hdb-financial-services', color: '#004C8F' },
  { key: 'jana', logo: 'jana-small-finance-bank', color: '#00A651' },
  { key: 'kogta', logo: 'kogta-financial', color: '#E31E24' },
  { key: 'muthoot', logo: 'muthoot-capital', color: '#D71920' },
  { key: 'piramal', logo: 'piramal-finance', color: '#5C2D91' },
  { key: 'rbl', logo: 'rbl-bank', color: '#21409A' },
  { key: 'saraswat', logo: 'saraswat-bank', color: '#E2001A' },
  { key: 'toyota', logo: 'toyota-financial-services-india', color: '#EB0A1E' },
  { key: 'vastu', logo: 'vastu-finserve', color: '#F26522' },
  { key: 'indostar', logo: 'indostar-capital', color: '#0C4DA2' },
  { key: 'shriram', color: '#00529C' },
  { key: 'sbi|state bank', color: '#22409A' },
];
// Lenders without a brand entry get one of these, always the same one for the same name.
const SPARE_COLORS = ['#0E7C86', '#5B4BC4', '#C2410C', '#047857', '#B91C5C', '#1D4ED8', '#A16207', '#7C3AED'];

export function lenderBrand(name: string) {
  const n = name.toLowerCase();
  const brand = BRANDS.find(b => new RegExp(`\\b(${b.key})\\b`).test(n));
  const hash = [...n].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return {
    color: brand?.color ?? SPARE_COLORS[hash % SPARE_COLORS.length],
    localLogo: brand?.logo ? `/assets/banking-partners/${brand.logo}.png` : undefined,
  };
}

/** Lender logo: its uploaded logo first, then the copy kept in the app, then initials. */
export function LenderLogo({ name, logoUrl, className, fallbackClassName }: { name: string; logoUrl?: string | null; className: string; fallbackClassName: string }) {
  const logos = [logoUrl ? resolveImageUrl(logoUrl) : undefined, lenderBrand(name).localLogo].filter((x): x is string => !!x);
  const [index, setIndex] = useState(0);
  const logo = logos[index];
  return logo
    ? <img key={logo} src={logo} alt="" onError={() => setIndex(n => n + 1)} className={className} />
    : <span className={fallbackClassName}>{name.slice(0, 2).toUpperCase()}</span>;
}

// Tag colours, as on finonest.com: green for highly recommended, amber for recommended.
const TAG_STYLES: Record<string, string> = {
  'Highly recommended': 'bg-[#DCF5E5] text-[#0F6B3E]',
  Recommended: 'bg-[#FFF4D6] text-[#8A5A00]',
  'Lowest EMI': 'bg-[#E3F0FF] text-[#1E56D8]',
};

const iconButton = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#191816] hover:bg-[#F7F7F5]';

/**
 * One lender in the laptop list (two to a row). The top band takes the lender's colour.
 * A click picks it, which shows its buttons. In compare mode a tick adds it to the comparison.
 */
export default function PartnerLenderCard({ data, selected, onSelect, onApply, onCharges, onShare, onCopy, compareMode, compared, compareFull, onToggleCompare, children }: {
  data: PartnerLenderData;
  selected: boolean;
  onSelect: () => void;
  onApply: () => void;
  onCharges: () => void;
  onShare: () => void;
  onCopy: () => void;
  compareMode: boolean;
  compared: boolean;
  /** The comparison already holds the most lenders it takes. */
  compareFull: boolean;
  onToggleCompare: () => void;
  children?: ReactNode;
}) {
  const brand = lenderBrand(data.name);
  return (
    <article
      onClick={onSelect}
      // The whole card is tinted with the lender's colour; the top band a little stronger.
      style={{ background: `linear-gradient(180deg, ${brand.color}14, ${brand.color}08)`, borderColor: selected ? undefined : `${brand.color}40` }}
      className={`flex cursor-pointer flex-col overflow-hidden rounded-[20px] border transition-shadow hover:shadow-md ${selected ? 'border-[#01BED9] ring-2 ring-[#01BED9]/30' : ''}`}
    >
      <div className="flex items-start gap-3 px-4 pb-3 pt-4" style={{ background: `linear-gradient(135deg, ${brand.color}2E, ${brand.color}12)`, borderTop: `4px solid ${brand.color}` }}>
        <span className="flex h-11 w-[64px] shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-white bg-white text-sm font-semibold shadow-sm" style={{ color: brand.color }}>
          <LenderLogo name={data.name} logoUrl={data.logoUrl} className="h-full w-full object-contain p-1.5" fallbackClassName="" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-medium leading-snug text-[#191816]">
            {/* Its click is handled by the card, so keyboards can pick a lender too. */}
            <button type="button" aria-pressed={selected} title={data.name} className="block max-w-full truncate rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-[#01BED9]">{data.name}{data.fromPolicy && <span className="ml-0.5 text-[#C0392B]">*</span>}</button>
          </h3>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {data.tags.map(tag => (
              <span key={tag} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${TAG_STYLES[tag] ?? 'bg-[#DCF5E5] text-[#18744B]'}`}>
                {tag === 'Highly recommended' && <Sparkles size={11} />}{tag}
              </span>
            ))}
            {data.ineligible && <span className="rounded-full bg-[#F0F2F4] px-2.5 py-0.5 text-[11px] font-medium text-[#5B6B7C]">Not eligible</span>}
            {selected && <span className="rounded-full bg-[#DFF6FA] px-2.5 py-0.5 text-[11px] font-medium text-[#126878]">Selected</span>}
          </div>
        </div>
        {compareMode && !data.ineligible ? (
          <label onClick={e => e.stopPropagation()} className={`flex shrink-0 items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-[#191816] shadow-sm ${!compared && compareFull ? 'opacity-50' : 'cursor-pointer'}`}>
            <input type="checkbox" checked={compared} disabled={!compared && compareFull} onChange={onToggleCompare} className="h-3.5 w-3.5 accent-[#01BED9]" />
            Compare
          </label>
        ) : (
          <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-white ${selected ? 'border-[#01BED9] bg-[#01BED9] text-white' : 'border-[#B9C8D6]'}`}>{selected && <Check size={14} strokeWidth={3} />}</span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-4 pb-4">
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 rounded-[14px] bg-white/75 px-3 py-3">
          <Fact label="Loan amount" value={data.loanAmount} />
          <Fact label="Interest rate" value={data.roi} />
          <Fact label="Tenure" value={data.tenure} />
          <Fact label="EMI" value={data.emi} />
        </div>
        {data.approval !== undefined && !data.ineligible && <ApprovalMeter level={data.approval} />}
        {data.scheme && <p className="mt-3 text-[13px] text-[#696A67]">Scheme: {data.scheme}</p>}

        {data.reasons.length > 0 && (
          <div className="mt-2 flex gap-2 rounded-[14px] bg-[#F7F7F5] px-3 py-2.5 text-xs text-[#5B6B7C]">
            <Info size={14} className="mt-px shrink-0" />
            <ul className="space-y-1">{data.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
          </div>
        )}
        {data.nonStp.length > 0 && (
          <div className="mt-2 rounded-[14px] bg-[#FFF1E6] px-3 py-2.5 text-xs text-[#C2570C]">
            <p className="font-semibold">Non-STP case</p>
            <ul className="mt-0.5 list-disc pl-4">{data.nonStp.map(text => <li key={text}>{text}</li>)}</ul>
          </div>
        )}
        {data.notes.map(note => <p key={note} className="mt-2 text-[11px] leading-snug text-[#8A97A5]">{note}</p>)}

        {(selected || data.ineligible) && <div className="mt-auto flex items-center gap-2 pt-4">
          <button type="button" onClick={e => { e.stopPropagation(); onCharges(); }} className="h-10 shrink-0 rounded-full bg-white px-4 text-sm font-medium text-[#191816] hover:bg-[#F7F7F5]">View charges</button>
          <button type="button" aria-label={`Share ${data.name}`} onClick={e => { e.stopPropagation(); onShare(); }} className={iconButton}><Share2 size={15} /></button>
          <button type="button" aria-label={`Copy ${data.name}`} onClick={e => { e.stopPropagation(); onCopy(); }} className={iconButton}><Copy size={15} /></button>
          <button
            type="button"
            onClick={e => { e.stopPropagation(); onApply(); }}
            className={`ml-auto h-10 min-w-0 truncate rounded-full px-5 text-sm font-medium ${selected ? 'bg-[#161514] text-white hover:bg-[#2B2A28]' : 'border border-[#161514] text-[#161514] hover:bg-[#F7F7F5]'}`}
          >
            {selected ? 'Continue' : 'Select'}
          </button>
        </div>}
        {children}
      </div>
    </article>
  );
}

// Same colours and wording as the approval meter on finonest.com.
const APPROVAL_COLORS = ['#EF4444', '#F59E0B', '#FACC15', '#4ADE80', '#16A34A'];
const APPROVAL_TEXT = ['text-red-600', 'text-amber-600', 'text-yellow-600', 'text-green-600', 'text-green-700'];

function ApprovalMeter({ level }: { level: number }) {
  const [tip, setTip] = useState(false);
  return (
    <div className="relative mt-3 flex items-center gap-3 rounded-[14px] bg-white/75 px-3 py-2.5">
      <span className="flex shrink-0 items-center gap-1 text-[13px] text-[#696A67]">
        Approval chance
        <button
          type="button"
          aria-label="About approval chance"
          aria-expanded={tip}
          onClick={e => { e.stopPropagation(); setTip(t => !t); }}
          onBlur={() => setTip(false)}
          className="rounded-full text-[#1E56D8] outline-none focus-visible:ring-2 focus-visible:ring-[#01BED9]"
        >
          <Info size={13} />
        </button>
      </span>
      <span className="flex flex-1 gap-[3px]" aria-hidden="true">
        {APPROVAL_COLORS.map((color, i) => (
          <span key={color} className={`h-[7px] flex-1 rounded-full ${i === level ? 'ring-2 ring-[#191816]/70 ring-offset-1' : ''}`} style={{ background: color, opacity: i === level ? 1 : 0.45 }} />
        ))}
      </span>
      <span className={`shrink-0 text-[13px] font-semibold ${APPROVAL_TEXT[level]}`}>{APPROVAL_LEVELS[level]}</span>
      {tip && (
        <span role="tooltip" onClick={e => e.stopPropagation()} className="absolute bottom-full left-0 z-20 mb-2 w-60 rounded-xl bg-[#191816] p-3 text-[11px] leading-relaxed text-white shadow-xl">
          An estimate from the customer's credit score and the lender's rules. It is not a guarantee: the lender decides after checking the documents.
        </span>
      )}
    </div>
  );
}

/**
 * Not-eligible lenders on the laptop: one row of small cards that moves on its own and can be
 * scrolled by hand (arrows, wheel, drag). It stops while the pointer or keyboard is on it.
 * No reasons are shown here. A click opens that lender's full card below the row.
 */
export function PartnerIneligibleRow({ lenders, openName, onOpen }: {
  lenders: { name: string; logoUrl?: string | null; selected: boolean }[];
  openName: string | null;
  onOpen: (name: string) => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const step = (dir: 1 | -1) => {
    const row = rowRef.current;
    if (!row) return;
    const card = row.querySelector<HTMLElement>('[data-slide]');
    const by = (card?.offsetWidth ?? 200) + 12;
    const atEnd = row.scrollLeft + row.clientWidth >= row.scrollWidth - 4;
    if (dir === 1 && atEnd) row.scrollTo({ left: 0, behavior: 'smooth' });
    else row.scrollBy({ left: dir * by, behavior: 'smooth' });
  };
  useEffect(() => {
    if (paused || lenders.length < 3 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => step(1), 2600);
    return () => window.clearInterval(timer);
  }, [paused, lenders.length]);
  const arrow = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#191816] shadow-sm ring-1 ring-[#E9E9E6] hover:bg-[#F7F7F5]';
  return (
    <div
      className="flex items-center gap-2"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
    >
      <button type="button" aria-label="Previous lenders" onClick={() => step(-1)} className={arrow}><ChevronLeft size={16} /></button>
      <div ref={rowRef} className="flex min-w-0 flex-1 snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {lenders.map(lender => {
          const color = lenderBrand(lender.name).color;
          const open = openName === lender.name;
          return (
            <button
              key={lender.name}
              type="button"
              data-slide
              aria-expanded={open}
              onClick={() => onOpen(lender.name)}
              style={{ background: `linear-gradient(135deg, ${color}1F, ${color}08)`, borderColor: open ? '#01BED9' : `${color}40` }}
              className={`flex w-[200px] shrink-0 snap-start items-center gap-2.5 rounded-[16px] border p-3 text-left outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-[#01BED9] ${open ? 'ring-2 ring-[#01BED9]/30' : ''}`}
            >
              <span className="flex h-9 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white text-xs font-semibold shadow-sm" style={{ color }}>
                <LenderLogo name={lender.name} logoUrl={lender.logoUrl} className="h-full w-full object-contain p-1" fallbackClassName="" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium text-[#191816]" title={lender.name}>{lender.name}</span>
                <span className="mt-0.5 block text-[11px] text-[#696A67]">{lender.selected ? 'Selected' : 'Not eligible'}</span>
              </span>
            </button>
          );
        })}
      </div>
      <button type="button" aria-label="Next lenders" onClick={() => step(1)} className={arrow}><ChevronRight size={16} /></button>
    </div>
  );
}
