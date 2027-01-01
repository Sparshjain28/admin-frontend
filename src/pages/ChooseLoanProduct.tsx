import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowRight, Calculator, Car, ClipboardCheck, Landmark, type LucideIcon } from 'lucide-react';
import { RIDE_TYPES } from '@/components/mobile-home/rides';
import { ds, dsFont } from '@/components/mobile-home/tokens';
import otherLoanArt from '@/assets/home/card_other_loan.svg';

const artOf = (title: string) => RIDE_TYPES.find(ride => ride.title === title)?.art;

type Product = { title: string; tagline: string; tint: string; art?: string; query?: string };

// Figma "Create lead / Choose a loan product". A product without `query` has no form yet.
const PRODUCTS: Product[] = [
  { title: 'New car Loan', tagline: 'Drive your dream car', tint: '#AEEDE8', art: artOf('New Car'), query: 'case_type=new_car_purchase' },
  { title: 'Used car Loan', tagline: 'Buy it pre-owned', tint: '#FDC8B2', art: artOf('Used Car'), query: 'car=used' },
  { title: 'Construction Eqp. Loan', tagline: 'Build bigger', tint: '#FFDF99', art: artOf('Construction Eqp.') },
  { title: 'Commercial vehicle Loan', tagline: 'Grow your business', tint: '#E8BCC4', art: artOf('Commercial Vehicle'), query: 'car=cv' },
  { title: 'Tractor Loan', tagline: 'Power your farm', tint: '#BDE6C3', art: artOf('Tractor'), query: 'car=tractor' },
  { title: 'Other Loan', tagline: 'More loan options', tint: '#DCD3FF', art: otherLoanArt },
];

type Tool = { label: string; icon: LucideIcon; tint: string; path?: string; newTab?: boolean };

const TOOLS: Tool[] = [
  { label: 'Resale value', icon: Car, tint: '#DDF5E8', path: '/find-car-value' },
  { label: 'Challan check', icon: ClipboardCheck, tint: '#FFE6CC' },
  { label: 'EMI calc', icon: Calculator, tint: '#E9E1FD', path: '/tools/emi-calculator', newTab: true },
  { label: 'Find lender', icon: Landmark, tint: '#DEEAFF', path: '/find-lender' },
];

const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E7490]';

const openTab = (path: string) => window.open(path, '_blank', 'noopener');

// Shared id: another tap replaces the message instead of adding one more.
const comingSoon = (name: string) => toast.info(`${name}: coming soon`, { id: 'product-coming-soon' });

/** Desktop first page of a new lead: the partner picks the loan product, then its form opens. */
export default function ChooseLoanProduct() {
  const navigate = useNavigate();
  const { state } = useLocation();
  // The page Add Lead was opened from; carried through the form so Back still returns there.
  const from: string = state?.from || '/dashboard';

  return (
    <div style={{ color: ds.ink }}>
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-[14px] text-[15px] text-[#696A67]">
            <button type="button" onClick={() => navigate(from)} className={`h-7 rounded-full bg-white px-[18px] text-[13px] text-[#191816] hover:bg-gray-50 ${focusRing}`}>Back</button>
            <span>Create lead</span>
          </div>
          <h1 className="mt-2 text-[33px] font-bold leading-[42px] tracking-[-1.5px]" style={{ fontFamily: dsFont }}>Choose a loan product</h1>
        </div>
        <button
          type="button"
          onClick={() => openTab('/leads-list')}
          className={`flex h-12 w-[224px] items-center justify-center gap-2 rounded-full bg-[#161514] text-[15px] font-medium text-white hover:bg-[#2B2A28] ${focusRing}`}
        >
          Saved drafts <ArrowRight size={15} aria-hidden />
        </button>
      </div>

      {/* Rows are 290px as in the design and get shorter on low screens, so the page fits without scrolling. */}
      <div className="mt-8 grid auto-rows-[clamp(180px,calc((100vh-424px)/2),290px)] grid-cols-3 gap-4 [@media(max-height:780px)]:mt-4 [@media(max-height:780px)]:auto-rows-[clamp(146px,calc((100vh-354px)/2),290px)]">
        {PRODUCTS.map(product => (
          <button
            key={product.title}
            type="button"
            onClick={() => (product.query ? navigate(`/add-lead?${product.query}`, { state: { from, newLead: Date.now() } }) : comingSoon(product.title))}
            aria-label={`${product.title}. ${product.tagline}`}
            className={`group relative overflow-hidden rounded-[20px] border border-[#DFE7EF] text-left ${focusRing}`}
            style={{ background: `linear-gradient(150deg, #ffffff 8%, ${product.tint} 100%)`, fontFamily: dsFont }}
          >
            <img
              src={product.art}
              alt=""
              className="absolute bottom-[4%] right-[2%] h-[62%] w-[54%] xl:h-[72%] xl:w-[58%] object-contain object-right-bottom transition-transform duration-300 group-hover:-translate-x-1.5 motion-reduce:transition-none"
            />
            <span className="absolute left-6 top-[22px] [@media(max-height:780px)]:top-[14px]">
              <span className="block text-[clamp(21px,1.9vw,27px)] font-bold leading-[34px] tracking-[-0.8px]">{product.title}</span>
              <span className="block text-[clamp(14px,1.2vw,17px)] font-medium leading-7 text-[#56677A]">{product.tagline}</span>
            </span>
            <span className="absolute bottom-6 left-6 flex h-[47px] w-[47px] items-center [@media(max-height:780px)]:bottom-4 [@media(max-height:780px)]:h-10 [@media(max-height:780px)]:w-10 justify-center rounded-full" style={{ background: '#22BCD4' }} aria-hidden>
              <ArrowRight size={22} strokeWidth={2.5} />
            </span>
          </button>
        ))}
      </div>

      <section aria-labelledby="pit-stop-tools" className="mt-5 flex min-h-[148px] items-center gap-6 rounded-[24px] border border-[#DFE7EF] bg-white px-[29px] py-6 xl:pr-10 [@media(max-height:780px)]:mt-4 [@media(max-height:780px)]:min-h-0 [@media(max-height:780px)]:py-3">
        <h2 id="pit-stop-tools" className="w-[160px] shrink-0 text-[26px] font-bold leading-8 tracking-[-0.9px] xl:w-[202px]" style={{ fontFamily: dsFont }}>Pit stop tools</h2>
        <div className="grid flex-1 grid-cols-4 gap-[14px]">
          {TOOLS.map(({ label, icon: Icon, tint, path, newTab }) => (
            <button
              key={label}
              type="button"
              onClick={() => (!path ? comingSoon(label) : newTab ? openTab(path) : navigate(path))}
              className={`flex h-[98px] items-center gap-3 [@media(max-height:780px)]:h-[78px] rounded-[20px] bg-[#F4F8FF] px-3 text-left text-[15px] font-bold leading-tight hover:bg-[#EAF2FF] xl:gap-4 xl:px-4 xl:text-[17px] ${focusRing}`}
              style={{ fontFamily: dsFont }}
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full xl:h-16 xl:w-16" style={{ background: tint }} aria-hidden>
                <Icon className="h-6 w-6 xl:h-[30px] xl:w-[30px]" strokeWidth={2} />
              </span>
              {label}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
