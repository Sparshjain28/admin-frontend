import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import CustomerVerificationAside, { type VerificationRow } from '@/components/CustomerVerificationAside';
import JourneyRoad from '@/components/add-lead-mobile/JourneyRoad';
import { PartnerCardHeading, PartnerPageHeader } from '@/components/PartnerLeadPages';
import { StepProgress } from '@/components/VehicleVerificationCard';

// The page frame of the Add Lead flows that are built outside the Used Car page (Commercial Vehicle, Tractor),
// drawn exactly like the Used Car Add Lead: on laptops the "Add lead" title, the customer verification card on
// the left and one main card with the step bar on the right; on phones and tablets the blue header band with
// the road, and the step in one white card. Display only: the flow keeps every check and save.

export type LeadStepLayoutProps = {
  /** Page title on laptops, header title on phones ("Customer verification"). */
  title: string;
  /** Small teal line above the phone header title; the Used Car page shows none. */
  eyebrow?: string;
  /** Phone header title: "Add lead" on every step, as the Used Car page. */
  phoneTitle?: string;
  step: number;
  /** One road stop per step, for the phone header. */
  stops: readonly string[];
  onBack: () => void;
  /** The left card on laptops. */
  aside: { name: string; mobile: string; caseLabel: string; rows: VerificationRow[] };
  /** Status chip beside the step bar ("Details pending" / "Details ready"). */
  chip: string;
  chipDone: boolean;
  isDesktop: boolean;
  /** What stays above the step card (a notice, the sourcing picker). */
  top?: ReactNode;
  children: ReactNode;
  /** What follows the step card (still-needed list, buttons). */
  bottom?: ReactNode;
};

export default function LeadStepLayout({ title, eyebrow, phoneTitle = 'Add lead', step, stops, onBack, aside, chip, chipDone, isDesktop, top, children, bottom }: LeadStepLayoutProps) {
  if (isDesktop) {
    return (
      <div className="pb-24">
        <PartnerPageHeader title={title} />
        {top && <div className="mb-[14px] space-y-[14px]">{top}</div>}
        <div className="md:max-lg:space-y-[14px] lg:grid lg:grid-cols-[454fr_920fr] lg:items-start lg:gap-[14px]">
          <CustomerVerificationAside name={aside.name} mobile={aside.mobile} caseLabel={aside.caseLabel} rows={aside.rows} />
          <div className="min-w-0 space-y-6 rounded-[28px] border border-[#DFE7EF] bg-white px-8 py-6">
            {step === 1 ? <StepProgress current={1} /> : <PartnerCardHeading chip={chip} chipDone={chipDone} step={step} />}
            {children}
          </div>
        </div>
        {bottom && <div className="mt-[14px] space-y-[14px]">{bottom}</div>}
      </div>
    );
  }
  return (
    <div className="relative min-h-screen w-full bg-[#F4F7FB] pb-28 sm:-mx-6 sm:-mt-6 sm:w-[calc(100%+3rem)]">
      <div className="rounded-b-[28px] bg-[#E2ECF8] px-4 pt-4 pb-4 md:rounded-b-[32px] md:px-6 md:pt-6 md:pb-5">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack} aria-label="Back" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-white text-[#0B1E36] shadow-sm transition-transform active:scale-95">
            <ChevronLeft size={20} strokeWidth={2.5} />
          </button>
          <div className="min-w-0">
            {eyebrow && <p className="truncate text-[11px] font-bold uppercase tracking-[0.16em] text-[#0E7490]">{eyebrow}</p>}
            <h1 className="truncate text-lg font-extrabold uppercase tracking-wide text-[#0B1E36] md:text-xl">{phoneTitle}</h1>
          </div>
        </div>
        <div className="mt-4"><JourneyRoad progress={(step - 1) / stops.length} stops={stops} /></div>
      </div>
      <div className="space-y-3 px-4 pt-4 md:space-y-4 md:px-6">
        {top}
        <div className="min-w-0 space-y-5 rounded-[20px] border border-[#E2E8F0] bg-white p-4 md:p-5">{children}</div>
        {bottom}
      </div>
    </div>
  );
}
