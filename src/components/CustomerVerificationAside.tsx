import { Link } from 'react-router-dom';
import { Check, ChevronRight, Clock, LifeBuoy, UserRound, type LucideIcon } from 'lucide-react';

// Figma "Customer verification" parts the website does not have yet.
// They are shown for the design only: nothing here is saved or sent anywhere.
export const ExtraTag = () => (
  <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-amber-700">
    extra
  </span>
);

const maskMobile = (mobile: string) => (/^\d{10}$/.test(mobile) ? `+91 •••••• ${mobile.slice(-4)}` : '+91 •••••• ••••');

/** One line of "Verification status". Every line reports something that really happened on the form. */
export type VerificationRow = { label: string; status: string; tone: 'done' | 'attention' | 'pending' };
const TONE_CLS: Record<VerificationRow['tone'], string> = {
  done: 'bg-[#E3F5EA] text-[#18744B]',
  attention: 'bg-[#FFF1E6] text-[#C2570C]',
  pending: 'bg-[#F0F2F4] text-[#5B6B7C]',
};

const ShortcutCard = ({ icon: Icon, title, hint, to }: { icon: LucideIcon; title: string; hint: string; to?: string }) => {
  const body = (
    <>
      <span className="w-[42px] h-[42px] rounded-full bg-white flex items-center justify-center text-[#191816] shrink-0">
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[15px] font-medium text-[#191816]">
          {title}
          {!to && <ExtraTag />}
        </span>
        <span className="block text-[13px] text-[#696A67] truncate">{hint}</span>
      </span>
      <ChevronRight size={17} className="shrink-0 text-[#696A67]" />
    </>
  );
  const cls = 'flex items-center gap-3 rounded-[18px] bg-[#F7F7F5] px-3 py-3';
  return to ? (
    // A new tab, so the lead being filled stays open.
    <Link to={to} target="_blank" className={`${cls} hover:bg-[#EDEDED] transition-colors`}>{body}</Link>
  ) : (
    <div className={`${cls} opacity-70`} aria-disabled="true">{body}</div>
  );
};

type Props = { name: string; mobile: string; caseLabel: string; rows: VerificationRow[] };

// Left column of the Add Lead first page (desktop only), as in the Figma "Customer verification" screen.
export default function CustomerVerificationAside({ name, mobile, caseLabel, rows }: Props) {
  return (
    // As tall as the form beside it; stops growing when the form gets longer (email and address fields).
    <aside className="max-md:hidden flex flex-col rounded-[28px] bg-white border border-[#DFE7EF] p-5 lg:max-h-[880px]">
      <div className="rounded-[22px] bg-[#F7F7F5] p-5">
        <div className="flex items-center gap-4">
          <span className="w-12 h-12 rounded-full bg-[#DFF6FA] text-[#126878] flex items-center justify-center shrink-0">
            <UserRound size={21} />
          </span>
          <div className="min-w-0">
            <p className="text-[21px] leading-tight tracking-[-0.4px] font-medium text-[#191816] truncate">{name || 'New customer'}</p>
            <p className="mt-1 text-sm text-[#696A67]">{maskMobile(mobile)}</p>
          </div>
        </div>
        <div className="mt-5 pt-5 border-t border-[#E9E9E6] flex items-center justify-between gap-3 text-[15px]">
          <span className="font-medium text-[#191816]">{caseLabel || 'Loan type not chosen'}</span>
          <span className="text-[#696A67]">Draft</span>
        </div>
      </div>

      <div className="flex flex-1 flex-col px-2 pt-8 pb-7">
        <h3 className="mb-6 text-[25px] leading-tight tracking-[-0.5px] text-[#191816]">Verification status</h3>
        <ul aria-live="polite" className="flex flex-1 flex-col justify-between gap-6">
          {rows.map(({ label, status, tone }) => (
            <li key={label} className="flex items-center justify-between gap-3 text-[15px] text-[#191816]">
              <span>{label}</span>
              <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${TONE_CLS[tone]}`}>
                {tone === 'done' && <Check size={12} strokeWidth={2.5} />}
                {status}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-3 border-t border-[#E9E9E6] pt-5">
        <ShortcutCard icon={Clock} title="Saved drafts" hint="Resume an unfinished application" to="/leads-list" />
        <ShortcutCard icon={LifeBuoy} title="Partner support" hint="Request assistance" />
      </div>
    </aside>
  );
}
