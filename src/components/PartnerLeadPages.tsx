import { createContext, useContext, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Calculator, Check, CheckCircle2, Clock, FileText, LifeBuoy, ListChecks, Pencil } from 'lucide-react';
import { ExtraTag } from '@/components/CustomerVerificationAside';
import { StepProgress } from '@/components/VehicleVerificationCard';
import tyre from '@/assets/home/alloy_wheel.webp';
import { LenderLogo, lenderBrand } from '@/components/PartnerLenderCard';

// Shared parts of the Add Lead steps on tablets and desktops, as in the Figma partner screens.
// Display only: every save, check and lookup stays in AddLead.

const rupees = (amount: number) => `₹${Math.round(amount).toLocaleString('en-IN')}`;
const pillDark = 'flex h-12 items-center justify-center gap-2 rounded-full bg-[#161514] px-9 text-sm font-medium text-white hover:bg-[#2B2A28] disabled:cursor-not-allowed disabled:opacity-40';
const pillGrey = 'flex h-12 items-center justify-center gap-2 rounded-full bg-[#F7F7F5] px-9 text-sm font-medium text-[#191816] hover:bg-[#EDEDEA] disabled:cursor-not-allowed disabled:opacity-50';
// White pill for the step buttons that float over the page.
const pillLight = 'flex h-12 items-center justify-center gap-2 rounded-full bg-white px-9 text-sm font-medium text-[#191816] hover:bg-[#F4F8FD] disabled:cursor-not-allowed disabled:opacity-50';

/** "Add lead" and the page title (Back only when `onBack` is given); `children` are the buttons on the right. */
export const PartnerPageHeader = ({ title, onBack, children }: { title: string; onBack?: () => void; children?: ReactNode }) => (
  <div className="max-md:hidden pb-5 flex items-end justify-between gap-4">
    <div>
      <div className="flex items-center gap-3 text-sm text-[#5B6B7C]">
        {onBack && <button type="button" onClick={onBack} className="rounded-full bg-white border border-[#E7EEF5] px-3.5 py-1 text-xs font-medium text-[#0F2338] hover:bg-gray-50">Back</button>}
        <span>Add lead</span>
      </div>
      <h1 className="mt-3 text-[28px] font-semibold tracking-tight text-[#0F2338]">{title}</h1>
    </div>
    {children && <div className="flex items-center gap-2">{children}</div>}
  </div>
);

/** Small line, title, status chip and progress strips at the top of a step's main card. */
export const PartnerCardHeading = ({ eyebrow, title, chip, chipDone = true, step }: { eyebrow: string; title: string; chip: string; chipDone?: boolean; step: number }) => (
  <div className="max-md:hidden">
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="text-sm text-[#696A67]">{eyebrow}</p>
        <h2 className="mt-1 text-[27px] leading-tight tracking-[-0.6px] text-[#191816]">{title}</h2>
      </div>
      <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${chipDone ? 'bg-[#DCF5E5] text-[#18744B]' : 'bg-[#FFF1E6] text-[#C2570C]'}`}>{chip}</span>
    </div>
    <StepProgress current={step} />
  </div>
);

export const PartnerField = ({ label, value, extra = false }: { label: string; value: string; extra?: boolean }) => (
  <div className="min-w-0">
    <p className="mb-2 flex items-center gap-2 text-[13px] text-[#696A67]">{label}{extra && <ExtraTag />}</p>
    <p title={value} className={`truncate rounded-[14px] bg-[#F9F9F7] px-4 py-[15px] text-[15px] font-medium ${extra ? 'text-[#8A97A5]' : 'text-[#191816]'}`}>{value}</p>
  </div>
);

export const PartnerNotice = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="max-md:hidden flex gap-3 rounded-[18px] bg-[#DFF6FA] p-4">
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#126878]"><CheckCircle2 size={17} /></span>
    <div>
      <p className="text-[15px] font-medium text-[#191816]">{title}</p>
      <p className="text-[13px] text-[#126878]">{children}</p>
    </div>
  </div>
);

/** Save draft for every step footer; the Add Lead page provides it once. */
export const PartnerSaveDraftContext = createContext<{ onSave: () => void; saving: boolean } | null>(null);

/** Step buttons that float over the whole page, no bar behind them: Back at the bottom left, Save draft and Next at the bottom right. */
export const partnerFloatBar = 'max-md:hidden pointer-events-none fixed inset-x-0 bottom-6 z-40 flex items-center justify-between gap-3 px-8 [&_button]:pointer-events-auto [&_button]:shadow-[0_8px_24px_rgba(15,35,56,0.18)]';

export const PartnerFooter = ({ backLabel = 'Back', onBack, nextLabel, onNext, nextDisabled }: { backLabel?: string; onBack: () => void; nextLabel: ReactNode; onNext: () => void; nextDisabled?: boolean }) => {
  const save = useContext(PartnerSaveDraftContext);
  return (
    <div className={partnerFloatBar}>
      <button type="button" onClick={onBack} className={pillLight}>{backLabel}</button>
      <div className="flex items-center gap-2">
        {save && (
          <button type="button" onClick={save.onSave} disabled={save.saving} className={pillLight}>{save.saving ? 'Saving...' : 'Save draft'}</button>
        )}
        <button type="button" onClick={onNext} disabled={nextDisabled} className={pillDark}>{nextLabel}</button>
      </div>
    </div>
  );
};

const Row = ({ label, value, extra = false }: { label: string; value: string; extra?: boolean }) => (
  <div className="flex items-center justify-between gap-3 border-t border-[#E9E9E6] py-3 text-sm">
    <span className="flex items-center gap-2 text-[#696A67]">{label}{extra && <ExtraTag />}</span>
    <span className={`min-w-0 truncate text-right font-medium ${extra ? 'text-[#8A97A5]' : 'text-[#191816]'}`}>{value}</span>
  </div>
);

const scoreWord = (score: number) => (score >= 750 ? 'Excellent' : score >= 650 ? 'Good' : score >= 550 ? 'Fair' : 'Poor');

/** Dark CIBIL card: a 300–900 gauge of bars, filled up to the score, with a needle. */
export const CibilScoreCard = ({ score, emptyText = 'CIBIL check not done' }: { score: number; emptyText?: string }) => {
  const share = Math.min(Math.max((score - 300) / 600, 0), 1);
  const cx = 150, cy = 150, bars = 56;
  const at = (t: number, r: number) => {
    const a = Math.PI * (1 - t);
    return { x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) };
  };
  const needleIn = at(share, 70), needleOut = at(share, 140), dot = at(share, 124);
  return (
    <section className="rounded-[28px] bg-gradient-to-br from-[#0F1E2B] to-[#234556] p-6 text-white">
      <h2 className="text-[22px] tracking-[-0.4px]">CIBIL score</h2>
      {score > 0 ? (
        <>
          <div className="relative mt-5 rounded-[20px] border border-white/60 px-3 pb-3 pt-4">
            <svg viewBox="0 0 300 160" className="w-full" aria-hidden="true">
              {Array.from({ length: bars }, (_, i) => {
                const t = i / (bars - 1);
                const a = at(t, 112), b = at(t, 140);
                return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth="5" strokeLinecap="round" stroke={t <= share ? '#4FBDD8' : '#3B3634'} />;
              })}
              {Array.from({ length: 17 }, (_, i) => {
                const t = i / 16, major = i % 4 === 0;
                const a = at(t, major ? 90 : 95), b = at(t, 102);
                return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth="1.5" stroke="rgba(255,255,255,0.55)" />;
              })}
              <line x1={needleIn.x} y1={needleIn.y} x2={needleOut.x} y2={needleOut.y} stroke="white" strokeWidth="3" strokeLinecap="round" />
              <circle cx={dot.x} cy={dot.y} r="7" fill="#F0783C" stroke="white" strokeWidth="3" />
            </svg>
            <div className="absolute inset-x-0 bottom-4 text-center">
              <p className="text-[46px] font-medium leading-none tracking-[-1px]">{score}</p>
              <p className="mt-1 text-sm text-white/75">out of 900</p>
            </div>
          </div>
          <div className="mt-2 flex justify-between px-4 font-mono text-sm text-white/80"><span>300</span><span>900</span></div>
          <p className="mt-3 text-center text-sm font-medium text-white/85">{scoreWord(score)}</p>
        </>
      ) : (
        <p className="mt-4 rounded-[14px] bg-white/10 px-4 py-6 text-center text-sm text-white/75">{emptyText}</p>
      )}
    </section>
  );
};

/** Net income, existing EMIs, what is left, and FOIR consumed (existing EMIs / net income). */
export const MonthlyObligationsCard = ({ monthlyIncome, existingEmis, children }: { monthlyIncome?: number; existingEmis?: number; children?: ReactNode }) => {
  const leftOver = monthlyIncome != null && existingEmis != null ? monthlyIncome - existingEmis : undefined;
  const foir = monthlyIncome && monthlyIncome > 0 && existingEmis != null ? Math.round((existingEmis / monthlyIncome) * 100) : undefined;
  const foirTone = foir == null ? 'text-[#191816]' : foir <= 40 ? 'text-[#18744B]' : foir <= 60 ? 'text-[#B5650D]' : 'text-[#B42318]';
  return (
    <section className="rounded-[24px] border border-[#DFE7EF] bg-[#F3F6F9] p-6">
      <h2 className="mb-3 text-[20px] font-semibold tracking-[-0.3px] text-[#0F2338]">Monthly obligations</h2>
      <div className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="text-[#5B6B7C]">Net income</span><span className="font-medium text-[#0F2338]">{monthlyIncome != null ? rupees(monthlyIncome) : 'Not available'}</span></div>
      <div className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="text-[#5B6B7C]">Existing EMIs</span><span className="font-medium text-[#0F2338]">{existingEmis != null ? rupees(existingEmis) : 'Not available'}</span></div>
      <div className="mt-2 flex items-center justify-between gap-3 border-t border-[#E1E8EF] pt-4 pb-2.5 text-sm"><span className="text-[#5B6B7C]">Income after existing EMIs</span><span className="font-medium text-[#0F2338]">{leftOver != null ? rupees(leftOver) : 'Not available'}</span></div>
      <div className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="text-[#5B6B7C]">FOIR consumed</span><span className={`font-semibold ${foirTone}`}>{foir != null ? `${foir}%` : 'Not available'}</span></div>
      {children}
    </section>
  );
};

/** Right column of the profile step: CIBIL score and monthly obligations. */
/** Customer profile step (laptop): the lender picked, beside the form. */
export function CustomerLenderAside({ lender, onViewReport, onViewVehicle, onChangeLender }: {
  /** Empty until a lender is picked on the lenders step. */
  lender?: { name: string; logoUrl?: string | null; loanAmount?: string; roi?: string; tenure?: string; emi?: string };
  onViewReport: () => void;
  onViewVehicle: () => void;
  onChangeLender: () => void;
}) {
  const color = lender ? lenderBrand(lender.name).color : '#01BED9';
  const facts = lender ? [
    { label: 'Loan amount', value: lender.loanAmount },
    { label: 'Interest rate', value: lender.roi },
    { label: 'Tenure', value: lender.tenure },
    { label: 'EMI', value: lender.emi },
  ] : [];
  return (
    <aside className="max-md:hidden space-y-[14px]">
      <div className="overflow-hidden rounded-[28px] border p-6" style={{ borderColor: `${color}40`, background: `linear-gradient(180deg, ${color}14, ${color}06)` }}>
        <p className="text-sm text-[#696A67]">Selected lender</p>
        {lender ? (
          <>
            <div className="mt-2 flex items-center gap-3">
              <span className="flex h-11 w-[64px] shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-white text-sm font-semibold shadow-sm" style={{ color }}>
                <LenderLogo name={lender.name} logoUrl={lender.logoUrl} className="h-full w-full object-contain p-1.5" fallbackClassName="" />
              </span>
              <h3 className="min-w-0 truncate text-[18px] font-medium text-[#191816]" title={lender.name}>{lender.name}</h3>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-[16px] bg-white/80 p-4">
              {facts.map(fact => (
                <div key={fact.label} className="min-w-0">
                  <p className="text-[13px] text-[#696A67]">{fact.label}</p>
                  <p className="mt-0.5 text-[15px] font-medium leading-6 text-[#191816]">{fact.value || 'Not available'}</p>
                </div>
              ))}
            </div>
          </>
        ) : <p className="mt-2 text-[15px] text-[#191816]">No lender picked yet.</p>}
        <button type="button" onClick={onChangeLender} className="mt-4 h-11 w-full rounded-full bg-white text-sm font-medium text-[#191816] hover:bg-[#F7F7F5]">{lender ? 'Change lender' : 'Pick a lender'}</button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onViewReport} className="h-11 rounded-full border border-[#DFE7EF] bg-white text-sm font-medium text-[#191816] hover:bg-[#F7F7F5]">Credit report</button>
        <button type="button" onClick={onViewVehicle} className="h-11 rounded-full border border-[#DFE7EF] bg-white text-sm font-medium text-[#191816] hover:bg-[#F7F7F5]">Vehicle value</button>
      </div>
    </aside>
  );
}

const shortcut = 'flex w-full items-center gap-3 rounded-[16px] bg-[#F7F7F5] px-3 py-2.5 text-left text-sm font-medium text-[#191816] hover:bg-[#EDEDEA]';
const shortcutIcon = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white';

/** Summary card beside the documents and review steps. */
export function LeadSummaryAside({ caseLabel, name, vehicle, plate, imageUrl, maxLoanAmount, tenure, lender, onEdit }: {
  caseLabel: string;
  name: string;
  vehicle: string;
  /** Empty for a new car, which has no number yet. */
  plate: string;
  imageUrl?: string;
  maxLoanAmount?: string;
  tenure?: string;
  lender: string;
  onEdit: () => void;
}) {
  return (
    <aside className="max-md:hidden rounded-[28px] border border-[#DFE7EF] bg-white p-6">
      <p className="text-sm text-[#696A67]">{caseLabel}</p>
      <h2 className="mt-1 text-[26px] leading-tight tracking-[-0.5px] text-[#191816]">{name || 'New customer'}</h2>
      <div className="my-5 flex items-center gap-4 rounded-[20px] bg-[#161514] p-4 text-white">
        <img src={imageUrl || tyre} alt="" className={`h-14 w-14 shrink-0 ${imageUrl ? 'rounded-[10px] bg-white object-contain' : 'rounded-full object-cover'}`} />
        <div className="min-w-0">
          {plate && <p className="font-mono text-[19px] font-semibold tracking-wide">{plate}</p>}
          <p className="truncate text-sm text-white/70" title={vehicle}>{vehicle}</p>
        </div>
      </div>
      <Row label="Requested amount" value="Not captured" extra />
      <Row label="Max loan amount" value={maxLoanAmount || 'Not available'} />
      <Row label="Loan tenure" value={tenure ? `Up to ${tenure}` : 'Not available'} />
      <Row label="Selected lender" value={lender || 'Not selected'} />
      <div className="mt-4 space-y-2">
        <button type="button" onClick={onEdit} className={shortcut}><span className={shortcutIcon}><Pencil size={15} /></span>Edit lead</button>
        {/* New tab, so the files picked on this page are not lost. */}
        <Link to="/tools/emi-calculator" target="_blank" className={shortcut}><span className={shortcutIcon}><Calculator size={15} /></span>EMI calculator</Link>
        <Link to="/leads-list" target="_blank" className={shortcut}><span className={shortcutIcon}><Clock size={15} /></span>Saved drafts</Link>
      </div>
    </aside>
  );
}

/** Shown after the final submit. */
export function LeadSubmittedReceipt({ reference, caseLabel, applicant, vehicle, lender, loanPath, onAddAnother }: {
  reference?: string;
  caseLabel: string;
  applicant: string;
  vehicle: string;
  lender: string;
  loanPath: string;
  onAddAnother: () => void;
}) {
  const cards = [
    { icon: FileText, title: 'Lead details', hint: 'Open the application', to: loanPath },
    { icon: ListChecks, title: 'All applications', hint: 'See every loan file', to: '/loans' },
    { icon: LifeBuoy, title: 'Raise a request', hint: 'Request assistance' },
  ];
  return (
    <div className="space-y-[14px]">
      <section className="grid gap-8 rounded-[28px] border border-[#DFE7EF] bg-white p-8 lg:grid-cols-[1fr_420px] lg:items-center lg:p-12">
        <div>
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#DCF5E5] text-[#18744B]"><Check size={30} strokeWidth={2.5} /></span>
          <h1 className="mt-6 text-[36px] leading-tight tracking-[-1px] text-[#191816]">Lead submitted{lender ? ` for ${lender}` : ''}</h1>
          <p className="mt-3 max-w-[460px] text-[15px] text-[#696A67]">The loan application and its documents are saved. Follow its progress from the application page.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={onAddAnother} className={pillGrey}>Create another lead</button>
            <Link to={loanPath} className={pillDark}>Track lead &rarr;</Link>
          </div>
        </div>
        <div className="rounded-[24px] bg-[#F4F8FD] p-7">
          <p className="text-xs font-semibold tracking-[0.16em] text-[#191816]">FINONEST</p>
          <p className="mt-1 text-xs uppercase tracking-wide text-[#696A67]">{caseLabel}</p>
          <p className="mt-6 text-sm text-[#696A67]">Reference</p>
          <p className="mb-5 text-[26px] font-medium tracking-[-0.5px] text-[#191816]">{reference || 'Will show in your loans'}</p>
          <Row label="Applicant" value={applicant} />
          <Row label="Vehicle" value={vehicle} />
          <Row label="Lender" value={lender || 'Not selected'} />
          <Row label="Requested" value="Not captured" extra />
        </div>
      </section>
      <div className="grid gap-[14px] md:grid-cols-3">
        {cards.map(({ icon: Icon, title, hint, to }) => {
          const body = (
            <>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F7F7F5] text-[#191816]"><Icon size={17} /></span>
              <span>
                <span className="flex items-center gap-2 text-[15px] font-medium text-[#191816]">{title}{!to && <ExtraTag />}</span>
                <span className="block text-[13px] text-[#696A67]">{hint}</span>
              </span>
            </>
          );
          const cls = 'flex items-center gap-3 rounded-[24px] border border-[#DFE7EF] bg-white p-5';
          return to
            ? <Link key={title} to={to} className={`${cls} hover:bg-[#FCFBF9]`}>{body}</Link>
            : <div key={title} aria-disabled="true" className={`${cls} opacity-70`}>{body}</div>;
        })}
      </div>
    </div>
  );
}
