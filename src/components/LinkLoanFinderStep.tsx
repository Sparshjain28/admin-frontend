import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Star, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { API_URL, getAuthHeaders, getAuthToken, WEB_COOKIE_AUTH_ENABLED } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import LenderChargesDialog from './LenderChargesDialog';
import { approvalLevel } from '@/lib/approvalChance';
import PartnerLenderCard, { PartnerIneligibleRow, useLenderColors } from '@/components/PartnerLenderCard';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PartnerCardHeading, PartnerFooter } from '@/components/PartnerLeadPages';
import { sumExistingMonthlyObligations } from '@/lib/existingObligations';

// Sort chips on the phone "Lender line-up" and on the tablet and desktop list. "Recommended" keeps the website's own order.
const SORT_MODES = [
  { key: 'recommended', label: 'Recommended' },
  { key: 'rate', label: 'Lowest rate' },
  { key: 'emi', label: 'Lowest EMI' },
  { key: 'amount', label: 'Highest amount' },
] as const;
type SortMode = (typeof SORT_MODES)[number]['key'];

const SCHEME_LABELS: Record<string, string> = { MAX_REFINANCE_120: '120% funding', MAX_REFINANCE_140: '140% funding', STANDARD_PURCHASE: 'Standard purchase', STANDARD_REFINANCE: 'Standard refinance', INTERNAL_BT_MULTIPLIER: 'Internal BT multiplier' };

interface Props {
  onBack: () => void;
  onNext: () => void;
  onSubmit: () => void;
  onApply: (bankId: string, details?: any, autoNavigate?: boolean) => void;
  onSnapshotUpdate?: (snapshot: any[]) => void;
  isSubmitting: boolean;
  selectedLoanId: string | null;
  autoLoans: any[];
  creditScore?: number;
  rcData?: any;
  caseType?: string;
  address?: string;
  rcNumber?: string;
  prefetchedIdvData?: any;
  prefetchedIdvLoading?: boolean;
  incomeSource?: string;
  monthlyIncome?: string;
  profile?: string;
  dob?: string;
  existingAccounts?: any[];
  panData?: { dob?: string };
  annualIncomeItr?: string;
  incomeProof?: boolean;
  businessVintageYears?: string;
  salaryPaymentMode?: string;
  /** Mobile only: header shown above the list, and the action that replaces the Back/Next row. */
  mobileTop?: React.ReactNode;
  mobileAction?: React.ReactNode;
  // New Car: on-road price stands in for the IDV, plus fuel (EV) and employer type for the policy.
  onRoadPrice?: number;
  newCarFuel?: string;
  employerType?: string;
  /** Tablet and desktop: the Figma page. Draws the page header around the button it is given. */
  partnerHeader: (action: React.ReactNode) => React.ReactNode;
  /** Vehicle name and number for the Figma summary strip. */
  vehicleTitle?: string;
  caseLabel?: string;
  /** Phone/tablet look of the Used Car flow: the laptop list (with compare and charges) in smaller cards, `compactTop` as the header and `compactFooter` as the step buttons. */
  compactLook?: boolean;
  compactTop?: React.ReactNode;
  compactFooter?: (onNext: () => void) => React.ReactNode;
}

// Same credit-card-5%/EMI-full-amount logic the backend's
// findEligibilityController.js uses — active (non-closed) accounts only,
// so Piramal's native FOIR rule (loanData.existing_monthly_obligations)
// actually has real data to check instead of permanently gapping out.
// IDFC Rural reads loanData.age directly (a plain number) rather than
// falling back from loanData.dob the way Urban/Hero do — without this it
// silently defaults to age 30 for every applicant. Computed here so both
// fields go out together.
function ageFromDob(dob?: string): number | undefined {
  if (!dob) return undefined;
  const d = new Date(dob);
  if (isNaN(d.getTime())) return undefined;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const hasHadBirthdayThisYear = now.getMonth() > d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() >= d.getDate());
  if (!hasHadBirthdayThisYear) age -= 1;
  return age;
}

// Plain wording for the policy's Non-STP reason codes (IDFC Urban / Rural).
const NON_STP_TRIGGER_LABELS: Record<string, string> = {
  NON_STP_SINGLE_ACTIVE_SMALL_LOAN: 'Only one active loan (consumer durable, two-wheeler, gold, or personal loan under ₹1 lakh)',
  NON_STP_NO_NEW_ACCOUNT_36M: 'No new loan or card opened in 36 months',
  NON_STP_ENQUIRIES_GT_10_3M: 'More than 10 credit enquiries in 3 months',
  NON_STP_FREQUENT_PERSONAL_LOANS: 'Frequent personal loans (2 in 1 month, 4 in 3 months or 6 in 6 months)',
  NON_STP_SMALL_PL_GT_4_6M: 'More than 4 personal loans of up to ₹50,000 in 6 months',
  NON_STP_NEW_LOAN_GT_50L_6M: 'New loan above ₹50 lakh in 6 months',
  NON_STP_NEW_ACCOUNTS_GT_6_3M: 'More than 6 new accounts opened in 3 months',
  NON_STP_KCC_OVERDUE_GT_5000: 'KCC overdue above ₹5,000',
  NON_STP_BT_RECENT_PL_GT_100000: 'Personal loan above ₹1 lakh taken in 3 months',
  NON_STP_CALCULATED_AMOUNT_GT_20L: 'Loan amount above ₹20 lakh',
  NON_STP_BT_AUTO_LOAN_OVERDUE_LT_5000: 'Auto loan overdue below ₹5,000',
  NON_STP_BT_OTHER_CREDIT_OVERDUE: 'Overdue on another loan or card',
};

// Plain wording for ineligible reason codes; codes not listed are shown as sent.
const INELIGIBLE_REASON_LABELS: Record<string, string> = {
  ACTIVE_CAR_LOAN_SAME_BANK: 'Active Car loan from the same bank',
};
const reasonLabel = (reason: string) => INELIGIBLE_REASON_LABELS[reason] || reason;

// Lender searches already answered in this tab, keyed by the exact request. Going back and
// forward with the same details shows the same lenders without a new call.
// Lender rows as the search returns them; the screen reads them loosely, like serviceableBanks.
type LenderRow = Record<string, unknown>;
const lenderSearches = new Map<string, LenderRow[]>();
const LENDER_SEARCH_FAILED = 'Could not load lenders right now. Please try again.';
class LenderSearchError extends Error {
  constructor(message: string, readonly retry: boolean) { super(message); }
}
// One search. A network failure or a server error is tried once more after 2 seconds: the search
// only reads, so a second try is safe. Our own 4xx messages (e.g. address not found) are shown.
async function searchLenders(body: string, signal: AbortSignal, attempt = 1): Promise<LenderRow[]> {
  try {
    const res = await fetch(`${API_URL}/find-lender/search-by-address`, {
      signal,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body,
    });
    const data = await res.json().catch(() => null);
    if (res.ok && Array.isArray(data?.lenders)) return data.lenders;
    if (res.status >= 400 && res.status < 500 && typeof data?.error === 'string') throw new LenderSearchError(data.error, false);
    throw new LenderSearchError(LENDER_SEARCH_FAILED, true);
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    const retry = !(err instanceof LenderSearchError) || err.retry;
    if (retry && attempt === 1) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, 2000);
        signal.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
      });
      return searchLenders(body, signal, 2);
    }
    throw err instanceof LenderSearchError ? err : new LenderSearchError(LENDER_SEARCH_FAILED, true);
  }
}

export default function LinkLoanFinderStep({ onBack, onNext, onSubmit, onApply, onSnapshotUpdate, isSubmitting, selectedLoanId, autoLoans, creditScore, rcData, caseType, address, rcNumber, prefetchedIdvData, prefetchedIdvLoading, incomeSource, monthlyIncome, profile, dob, existingAccounts, panData, annualIncomeItr, incomeProof, businessVintageYears, salaryPaymentMode, mobileTop, mobileAction, onRoadPrice, newCarFuel, employerType, partnerHeader, vehicleTitle, caseLabel , compactLook = false, compactTop, compactFooter }: Props) {
  const { user } = useAuth();
  // Admin portal: wait for the signed-in staff user before any lender or vehicle lookup.
  const sessionReady = Boolean(user);
  const [serviceableBanks, setServiceableBanks] = useState<any[]>([]);
  
  // Tablet in the Used Car flow: the laptop page, with the flow's header and buttons (the tablet has a bottom nav, so no floating bar).
  const tabletLaptop = !compactLook && !!compactTop;
  // Laptop compare: tick up to 3 eligible lenders, then see them side by side.
  const [compare, setCompare] = useState(false);
  const [compareNames, setCompareNames] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const MAX_COMPARE = 3;
  // Colours for the compare table, taken from each lender's logo.
  const compareColors = useLenderColors(compareNames.map(name => ({ name, logoUrl: serviceableBanks.find(b => b.bank_name === name)?.logo_url })));
  // Which not-eligible lenders are opened. Kept here, because the cards are drawn by plain
  // functions (not components) so a redraw does not rebuild them and reload every logo.
  const [openIneligible, setOpenIneligible] = useState<Record<string, boolean>>({});
  const [sortMode, setSortMode] = useState<SortMode>('recommended');
  // Lender whose "Charges View" popup is open. Held here, not in BankCard,
  // because BankCard is re-created on every render of this component.
  const [detailsBankName, setDetailsBankName] = useState<string | null>(null);
  const isNewCarCase = /new/i.test(caseType || '') && /car/i.test(caseType || '');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Bumped by the Retry button to run the lender search again.
  const [searchTry, setSearchTry] = useState(0);

  const effectiveAddress = address ||
    rcData?.full_rc_data?.present_address ||
    rcData?.full_rc_data?.permanent_address ||
    rcData?.present_address ||
    rcData?.permanent_address ||
    '';

  // API IDV state
  const [apiIdv, setApiIdv] = useState<number | null>(null);
  const [apiIdvLoading, setApiIdvLoading] = useState(false);

  // Use prefetched IDV data
  const idvData = prefetchedIdvData;
  const idvLoading = prefetchedIdvLoading;

  // Fetch API IDV through backend (which tries n8n first, then Surepass)
  useEffect(() => {
    if (!rcNumber || !sessionReady) return;
    setApiIdvLoading(true);
    fetch(`${API_URL}/find-lender/idv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ id_number: rcNumber })
    })
      .then(res => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.json();
      })
      .then(rawData => {
        let data = rawData;
        if (Array.isArray(data) && data.length > 0) {
          const first = data[0];
          data = first?.json || first?.output || first?.data || first;
        }
        // Handle both response formats
        const val = data?.data?.fair_market_retail_value || data?.fair_market_retail_value || data?.data?.book_value || data?.book_value || data?.data?.dealer_purchase_price || data?.dealer_purchase_price || data?.data?.idv_value || data?.idv_value || data?.idv || data?.vehicle_value;
        if (val && Number(val) > 0) {
          setApiIdv(Number(val));
        } else {
        }
      })
      .catch(err => console.error('Error fetching IDV:', err.message))
      .finally(() => setApiIdvLoading(false));
  }, [rcNumber, sessionReady]);

  // Use existing layout effects
  useEffect(() => {
    // Fetch find my lender
    // On a page refresh/direct-load landing straight on this step (e.g. a
    // draft resumed via ?step=4 in the URL), `address` already has a
    // fallback default and fires immediately, but `caseType` starts out
    // empty until the lead's saved data finishes loading asynchronously.
    // Without this guard, that gap sends an empty case_type to the BRE,
    // which correctly (but confusingly) comes back CASE_TYPE_NOT_SUPPORTED
    // for an instant before the real case type loads and the effect reruns.
    const effectiveAddress = address ||
      rcData?.full_rc_data?.present_address ||
      rcData?.full_rc_data?.permanent_address ||
      rcData?.present_address ||
      rcData?.permanent_address ||
      '';

    if (sessionReady && effectiveAddress && caseType) {
      setLoading(true);

      // Tenure still isn't collected until later, so the BRE still defaults
      // that — but income source/profile/salary/DOB/existing obligations
      // are all captured up front in step 1 (DOB via the PAN lookup,
      // obligations via the CIBIL report already pulled for the credit
      // score), so they're available here instead of being left blank for
      // this preliminary check.
      const vehicleData = {
        maker_name: rcData?.maker_name || rcData?.full_rc_data?.maker_name || '',
        maker_model: rcData?.model_name || rcData?.full_rc_data?.model_name || '',
        fuel_type: newCarFuel || rcData?.fuel_type || rcData?.full_rc_data?.fuel_type || '',
        ...(onRoadPrice ? { on_road_price: onRoadPrice } : {}),
        ...(apiIdv != null ? { idv_value: apiIdv } : {}),
        manufacturing_date: rcData?.manufacturing_date_formatted || rcData?.full_rc_data?.manufacturing_date_formatted || rcData?.manufacturing_date || rcData?.full_rc_data?.manufacturing_date || '',
        owner_number: rcData?.owner_number || rcData?.full_rc_data?.owner_number || '',
        ownership_type: rcData?.ownership_type || rcData?.full_rc_data?.ownership_type || '',
      };
      const creditReportData = creditScore ? { credit_score: creditScore, auto_loans: autoLoans || [], ...(Array.isArray(existingAccounts) ? { full_report: { accounts: existingAccounts } } : {}) } : undefined;
      const existingMonthlyObligations = sumExistingMonthlyObligations(existingAccounts);
      const loanData = (incomeSource || dob || existingMonthlyObligations != null || employerType)
        ? {
            ...((rcData?.financer || rcData?.full_rc_data?.financer) ? {
              existing_financier: rcData?.financer || rcData?.full_rc_data?.financer,
            } : {}),
            ...(autoLoans.some(a => String(a.account_number) === String(selectedLoanId)) ? {
              existing_loan_account_number: selectedLoanId,
            } : {}),
            ...(incomeSource ? {
              income_source: incomeSource,
              applicant_profile: incomeSource === 'Self Employed' && profile ? profile : incomeSource,
            } : {}),
            ...(monthlyIncome ? { monthly_income: monthlyIncome, net_monthly_salary: monthlyIncome } : {}),
            ...(annualIncomeItr ? { annual_income: annualIncomeItr } : {}),
            ...(incomeProof != null ? { income_proof: incomeProof } : {}),
            ...(businessVintageYears ? { business_vintage_months: Number(businessVintageYears) * 12 } : {}),
            ...(salaryPaymentMode ? { salary_payment_mode: salaryPaymentMode } : {}),
            ...(employerType ? { employer_type: employerType } : {}),
            ...(dob ? { dob, age: ageFromDob(dob) } : {}),
            ...(existingMonthlyObligations != null ? { existing_monthly_obligations: existingMonthlyObligations } : {}),
          }
        : undefined;

      const body = JSON.stringify({
        address: effectiveAddress,
        case_type: caseType,
        radius: 50,
        vehicleData,
        creditReportData,
        panData: panData || (dob ? { dob } : undefined),
        loanData
      });
      const known = lenderSearches.get(body);
      if (known) {
        setErrorMessage(null);
        setServiceableBanks(known);
        setLoading(false);
        return;
      }
      setErrorMessage(null);
      const controller = new AbortController();
      searchLenders(body, controller.signal)
        .then(lenders => {
          if (controller.signal.aborted) return;
          lenderSearches.set(body, lenders);
          // Sorting (by loan amount, which needs the vehicle IDV) happens
          // separately in the `sortedBanks` memo below, not here — the IDV
          // fetch is a completely independent effect (keyed on rcNumber)
          // that can still be loading when this response arrives.
          setServiceableBanks(lenders);
        })
        .catch(err => {
          if (err.name !== 'AbortError') setErrorMessage(err.message || LENDER_SEARCH_FAILED);
        })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
      return () => controller.abort();
    } else {
      setLoading(false);
    }
  }, [sessionReady, address, caseType, apiIdv, creditScore, autoLoans, existingAccounts, incomeSource, monthlyIncome, profile, dob, panData, annualIncomeItr, incomeProof, businessVintageYears, salaryPaymentMode, rcData, selectedLoanId, onRoadPrice, newCarFuel, employerType, searchTry]);

  const getMatchingRate = (rates: any[]) => {
    if (!rates || rates.length === 0) return null;
    if (caseType) {
      const normalize = (s: string) => (s || '').toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
      const normCase = normalize(caseType);
      const match = rates.find(r => r.product_name && normalize(r.product_name).includes(normCase));
      if (match) return match;
    }
    return rates[0];
  };

  const extractIdvAmount = () => {
    // New Car: the on-road price is the vehicle value. Otherwise prefer the
    // API IDV value if available, then fallback to prefetched data.
    if (onRoadPrice && onRoadPrice > 0) return onRoadPrice;
    if (apiIdv && apiIdv > 0) return apiIdv;
    if (!idvData) return null;
    const searchObj = (obj: any): number | null => {
      if (!obj || typeof obj !== 'object') return null;
      if (obj.idv || obj.idv_value || obj.tentative_idv || obj.vehicle_value) {
        const val = Number(obj.idv || obj.idv_value || obj.tentative_idv || obj.vehicle_value);
        return val > 0 ? val : null;
      }
      for (const key in obj) {
        if (typeof obj[key] === 'number' && obj[key] > 0 && (key.toLowerCase().includes('idv') || key.toLowerCase().includes('value'))) return obj[key];
        const res = searchObj(obj[key]);
        if (res && res > 0) return res;
      }
      return null;
    };
    const result = searchObj(idvData);
    return result && result > 0 ? result : null;
  };

  const formattedIdv = () => {
    const amount = extractIdvAmount();
    if (amount) {
      if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)} lacs`;
      return `₹${amount.toLocaleString('en-IN')}`;
    }
    if (apiIdvLoading || idvLoading) return 'Calculating...';
    return 'Value not found';
  };




  // `breLtv`: when this lender has a matched BRE policy (bank.bre.offer.ltv),
  // use that exact, lender-specific LTV instead of the generic case-type
  // estimate below — the generic range was never lender-specific and didn't
  // reflect model/case-type overrides (e.g. IDFC Bolero 70%, Alto BT 150%
  // Rural) that the BRE now computes.
  const getLoanParameters = (breLtv?: number) => {
    if (breLtv && breLtv > 0) {
      return { minPct: breLtv, maxPct: breLtv };
    }
    let minPct = 80;
    let maxPct = 90;
    const normCase = (caseType || '').toLowerCase();
    if (normCase.includes('refinance')) {
      minPct = 80; maxPct = 120;
    } else if (normCase.includes('bt')) {
      minPct = 120; maxPct = 160;
    } else if (normCase.includes('top')) {
      minPct = 100; maxPct = 120;
    } else {
      minPct = 80; maxPct = 90; // purchase
    }
    return { minPct, maxPct };
  };

  // `breMaxAmount`: an absolute loan-amount cap from the BRE offer
  // (max_loan_amount) — e.g. IDFC BT's Rs 50L/30L/20L caps, or Hero FinCorp's
  // Eeco-BT multiplier amount. Final loan = min(LTV x IDV, this cap). The
  // BRE's harmless 1-crore default rarely binds.
  const capByBre = (v: number, breMaxAmount?: number) =>
    (breMaxAmount && breMaxAmount > 0) ? Math.min(v, breMaxAmount) : v;

  // Loan amounts should always land on a round, lender-friendly figure
  // (nearest Rs 5,000) rather than an odd IDV x LTV% product like Rs 11,06,432.
  const roundTo5000 = (v: number, cap?: number) => {
    const rounded = Math.round(v / 5000) * 5000;
    return cap != null ? Math.min(rounded, Math.max(0, cap)) : rounded;
  };

  // Re-derived on every render (not sorted once when the lender list first
  // arrives) so the order stays correct once the IDV finishes loading — the
  // IDV fetch is a separate effect and can resolve after the lender list does.
  const sortedBanks = useMemo(() => {
    //   -1 = BRE evaluated & eligible (highest priority)
    //   0 = serviceable & not deprioritized (no BRE)
    //   1 = serviceable but deprioritized (BRE Rule 6/8 — show lower)
    //   2 = not serviceable / ineligible (bottom)
    const tierOf = (x: any) => {
      if (!x.is_serviceable) return 2;
      if (x.deprioritize) return 1;
      if (x.bre && x.bre.eligible) return -1;
      return 0;
    };
    // Within the same eligibility tier, the lender offering the higher loan
    // amount should show first — same IDV x LTV% (capped at the BRE's offer
    // cap) math used for the displayed "Loan Amount" figure, so the ordering
    // always matches what's on screen.
    const idvForSort = extractIdvAmount() || 0;
    const amountOf = (x: any) => {
      const { maxPct } = getLoanParameters(x.bre?.offer?.ltv);
      return roundTo5000(capByBre(idvForSort * (maxPct / 100), x.bre?.offer?.max_loan_amount), x.bre?.offer?.max_loan_amount);
    };
    return [...serviceableBanks].sort((a, b) => {
      const tierA = tierOf(a), tierB = tierOf(b);
      if (tierA !== tierB) return tierA - tierB;

      const amountA = amountOf(a);
      const amountB = amountOf(b);
      if (amountA !== amountB) return amountB - amountA; // higher loan amount first

      const matchA = getMatchingRate(a.rates);
      const matchB = getMatchingRate(b.rates);

      const aRate = matchA?.racc_rate ? parseFloat(matchA.racc_rate) : 999;
      const bRate = matchB?.racc_rate ? parseFloat(matchB.racc_rate) : 999;

      if (aRate !== bRate) return aRate - bRate; // lowest ROI first

      const aTenure = matchA?.max_tenure ? parseInt(matchA.max_tenure) : 0;
      const bTenure = matchB?.max_tenure ? parseInt(matchB.max_tenure) : 0;

      return bTenure - aTenure; // highest tenure first
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceableBanks, apiIdv, idvData, onRoadPrice]);

  // Ineligible lenders get their own "Unmatched Offers" slider below the main
  // list instead of being interleaved into it — sortedBanks already pushes
  // them to the bottom via tierOf, so splitting on is_serviceable here keeps
  // the same relative order within each group.
  const eligibleSortedBanks = useMemo(() => sortedBanks.filter(b => b.is_serviceable), [sortedBanks]);
  const ineligibleSortedBanks = useMemo(() => sortedBanks.filter(b => !b.is_serviceable), [sortedBanks]);

  const getLoanRangeText = (breLtv?: number, breMaxAmount?: number) => {
    if (idvLoading && apiIdvLoading) return 'Calculating...';
    const amount = extractIdvAmount();
    if (!amount) {
      if (idvLoading || apiIdvLoading) return 'Calculating...';
      return 'Value not found';
    }

    const { minPct, maxPct } = getLoanParameters(breLtv);
    const minL = roundTo5000(capByBre(amount * (minPct / 100), breMaxAmount), breMaxAmount);
    const maxL = roundTo5000(capByBre(amount * (maxPct / 100), breMaxAmount), breMaxAmount);

    const fmt = (v: number) => v >= 100000 ? `₹${(v / 100000).toFixed(2)}L` : `₹${Math.round(v).toLocaleString('en-IN')}`;
    return minL === maxL ? fmt(minL) : `${fmt(minL)} - ${fmt(maxL)}`;
  };

  const calcEmi = (principal: number, annualRate: number, months: number) => {
    if (!principal || !annualRate || !months) return 0;
    const r = (annualRate / 12) / 100;
    const emi = principal * r * Math.pow(1 + r, months) / (Math.pow(1 + r, months) - 1);
    return Math.round(emi);
  };

  const getEmiRangeText = (rateStr: string, tenureStr: string, breLtv?: number, breMaxAmount?: number) => {
    if (idvLoading && apiIdvLoading) return 'Calculating...';
    const amount = extractIdvAmount();
    if (!amount) {
      if (idvLoading || apiIdvLoading) return 'Calculating...';
      return 'N/A';
    }

    let rate = parseFloat(String(rateStr).replace(/[^0-9.]/g, '')) || 15;
    let months = parseInt(String(tenureStr).replace(/[^0-9]/g, '')) || 48;

    const { minPct, maxPct } = getLoanParameters(breLtv);
    const minL = roundTo5000(capByBre(amount * (minPct / 100), breMaxAmount), breMaxAmount);
    const maxL = roundTo5000(capByBre(amount * (maxPct / 100), breMaxAmount), breMaxAmount);

    const minEmi = calcEmi(minL, rate, months);
    const maxEmi = calcEmi(maxL, rate, months);

    return minEmi === maxEmi ? `₹${minEmi.toLocaleString('en-IN')}` : `₹${minEmi.toLocaleString('en-IN')} - ₹${maxEmi.toLocaleString('en-IN')}`;
  };

  // A lender's displayed and numeric figures — the exact rate/tenure/loan/EMI
  // math the card and its Apply button always used, kept in one place.
  const bankFigures = (bank: (typeof serviceableBanks)[number]) => {
    const isBreEvaluated = !!bank.bre;
    const rate = getMatchingRate(bank.rates);
    const interestRate = bank.bre?.offer?.roi ? `${bank.bre.offer.roi}% p.a.` : (rate?.racc_rate ? `${rate.racc_rate}% p.a.` : '15% p.a.');
    const tenure = bank.bre?.offer?.max_tenure ? `${bank.bre.offer.max_tenure} months` : (rate?.max_tenure ? `${rate.max_tenure} months` : '48 months');
    const roiDisplay = isBreEvaluated ? interestRate.replace(/\s*p\.a\.?$/i, '') : `Starting from ${interestRate}`;
    const tenureDisplay = isBreEvaluated ? tenure.replace(/\s*months?$/i, '') : `Upto ${tenure}`;
    const emiSuffix = isBreEvaluated ? '' : '/Mo onwards';
    const idvAmount = extractIdvAmount();
    const { minPct, maxPct } = getLoanParameters(bank.bre?.offer?.ltv);
    const minLoanNumeric = idvAmount ? roundTo5000(capByBre(idvAmount * (minPct / 100), bank.bre?.offer?.max_loan_amount), bank.bre?.offer?.max_loan_amount) : null;
    const maxLoanNumeric = idvAmount ? roundTo5000(capByBre(idvAmount * (maxPct / 100), bank.bre?.offer?.max_loan_amount), bank.bre?.offer?.max_loan_amount) : null;
    const rateNumeric = parseFloat(String(interestRate).replace(/[^0-9.]/g, '')) || null;
    const tenureNumeric = parseInt(String(tenure).replace(/[^0-9]/g, '')) || null;
    const minEmiNumeric = (minLoanNumeric && rateNumeric && tenureNumeric) ? calcEmi(minLoanNumeric, rateNumeric, tenureNumeric) : null;
    const maxEmiNumeric = (maxLoanNumeric && rateNumeric && tenureNumeric) ? calcEmi(maxLoanNumeric, rateNumeric, tenureNumeric) : null;
    return { isBreEvaluated, interestRate, tenure, roiDisplay, tenureDisplay, emiSuffix, idvAmount, minLoanNumeric, maxLoanNumeric, rateNumeric, tenureNumeric, minEmiNumeric, maxEmiNumeric };
  };

  // The chosen sort chip re-orders the eligible list for display;
  // each lender keeps its website position (used for the "Recommended" tag).
  const displayEligible = (() => {
    const withIndex = eligibleSortedBanks.map((bank, index) => ({ bank, index, f: bankFigures(bank) }));
    const big = Number.MAX_SAFE_INTEGER;
    if (sortMode === 'rate') withIndex.sort((a, b) => (a.f.rateNumeric ?? big) - (b.f.rateNumeric ?? big));
    if (sortMode === 'emi') withIndex.sort((a, b) => (a.f.maxEmiNumeric ?? big) - (b.f.maxEmiNumeric ?? big));
    if (sortMode === 'amount') withIndex.sort((a, b) => (b.f.maxLoanNumeric ?? 0) - (a.f.maxLoanNumeric ?? 0));
    return withIndex;
  })();

  // Figma "Lowest EMI" chip: only when the lenders' EMIs really differ.
  const lowestEmiBank = (() => {
    const known = eligibleSortedBanks.map(bank => ({ name: bank.bank_name, emi: bankFigures(bank).maxEmiNumeric })).filter(x => x.emi);
    if (new Set(known.map(x => x.emi)).size < 2) return null;
    return known.reduce((best, x) => (x.emi < best.emi ? x : best)).name;
  })();

  const buildLenderSnapshot = (banks: any[]) => {
    return banks.map((bank, index) => {
      const rate = getMatchingRate(bank.rates);
      const interestRate = bank.bre?.offer?.roi ? `${bank.bre.offer.roi}% p.a.` : (rate?.racc_rate ? `${rate.racc_rate}% p.a.` : '15% p.a.');
      const tenure = bank.bre?.offer?.max_tenure ? `${bank.bre.offer.max_tenure} months` : (rate?.max_tenure ? `${rate.max_tenure} months` : '48 months');
      const activeBranch = bank.branches && (bank.branches.find((br: any) => br.is_serviceable) || bank.branches?.[0]);
      return {
        position: index + 1,
        bank_name: bank.bank_name,
        bank_id: bank.bank_id || bank.id || null,
        is_serviceable: !!bank.is_serviceable,
        is_recommended: !!(bank.is_serviceable && index < 2),
        loan_amount_display: getLoanRangeText(bank.bre?.offer?.ltv, bank.bre?.offer?.max_loan_amount),
        roi_display: interestRate,
        tenure_display: tenure,
        emi_display: getEmiRangeText(interestRate, tenure, bank.bre?.offer?.ltv, bank.bre?.offer?.max_loan_amount),
        bre_status: bank.bre ? (bank.bre.eligible ? 'eligible' : 'rejected') : 'no_policy',
        bre_reasons: bank.bre?.reasons || [],
        selected_scheme: bank.bre?.selectedScheme || null,
        scheme_results: bank.bre?.schemeResults || [],
        deprioritize: !!bank.deprioritize,
        deprioritize_reasons: bank.deprioritize_reasons || [],
        decision_route: bank.bre?.decisionRoute || null,
        non_stp_triggers: bank.bre?.nonStpTriggers || [],
        branch_name: activeBranch?.branch_name || null,
        distance_km: activeBranch?.distance != null ? activeBranch.distance : null,
        logo_url: bank.logo_url || null
      };
    });
  };

  useEffect(() => {
    if (sortedBanks && sortedBanks.length > 0 && onSnapshotUpdate) {
      onSnapshotUpdate(buildLenderSnapshot(sortedBanks));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortedBanks, apiIdv, idvData, onRoadPrice]);

  // Picks a lender and carries its figures forward (cards and the compare table both use it).
  const applyBank = (bank: (typeof serviceableBanks)[number], autoNavigate: boolean) => {
    const { interestRate, tenure } = bankFigures(bank);
    const activeBranch = bank.branches && (bank.branches.find((br: any) => br.is_serviceable) || bank.branches?.[0]);
    // This lender's own BRE LTV/cap (same as the card's display), so the amount
    // carried forward on Apply always matches what was shown.
    const { idvAmount, minLoanNumeric, maxLoanNumeric, rateNumeric, tenureNumeric, minEmiNumeric, maxEmiNumeric } = bankFigures(bank);

    onApply(bank.bank_name, {
      maxLoanAmount: getLoanRangeText(bank.bre?.offer?.ltv, bank.bre?.offer?.max_loan_amount),
      roi: interestRate,
      maxTenure: tenure,
      loanEmi: getEmiRangeText(interestRate, tenure, bank.bre?.offer?.ltv, bank.bre?.offer?.max_loan_amount),
      logoUrl: bank.logo_url,
      branchName: activeBranch?.branch_name,
      salesManagerName: activeBranch?.sales_manager_name,
      salesManagerMobile: activeBranch?.sales_manager_mobile,
      areaManagerName: activeBranch?.area_sales_manager_name,
      areaManagerMobile: activeBranch?.area_sales_manager_mobile,
      tentativeValue: idvAmount,
      minLoanAmountNumeric: minLoanNumeric,
      maxLoanAmountNumeric: maxLoanNumeric,
      loanAmountNumeric: maxLoanNumeric,
      roiNumeric: rateNumeric,
      tenureNumeric: tenureNumeric,
      minEmiNumeric: minEmiNumeric,
      maxEmiNumeric: maxEmiNumeric,
      emiNumeric: maxEmiNumeric,
      is_serviceable: bank.is_serviceable,
      selectedScheme: bank.bre?.selectedScheme || null,
      schemeResults: bank.bre?.schemeResults || [],
      decisionRoute: bank.bre?.decisionRoute || null,
      nonStpTriggers: bank.bre?.nonStpTriggers || [],
      presented_lenders: buildLenderSnapshot(sortedBanks),
    }, autoNavigate);
  };

  const BankCard = ({ bank, index }: { bank: any, index: number }) => {
    // Cards this policy actually evaluated (IDFC Urban, Hero FinCorp, ...)
    // show plain numbers with a footnote instead of "Starting from X% p.a."
    // / "Upto X months" / "X/Mo onwards" — those phrasings were written for
    // the generic, non-BRE estimate and read oddly on a real calculated figure.
    // ROI and tenure prefer the BRE's own computed figures (IDFC's amount-slab
    // rates, Hero's per-case-type rates, IDFC Urban's 32-60 month window…) over
    // the generic bank_product_rates row, falling back to 15% p.a. / 48 months;
    // see bankFigures.
    const figures = bankFigures(bank);
    const { isBreEvaluated, interestRate, tenure, roiDisplay, tenureDisplay, emiSuffix } = figures;
    const isRecommended = bank.is_serviceable && index < 2; // Tag first two as recommended like in the image
    const isSelected = selectedLoanId === bank.bank_name;

    const shareText = () => {
      const tentativeVal = formattedIdv();
      const loanRange = getLoanRangeText(bank.bre?.offer?.ltv, bank.bre?.offer?.max_loan_amount);
      const emiRange = getEmiRangeText(interestRate, tenure, bank.bre?.offer?.ltv, bank.bre?.offer?.max_loan_amount);
      return `🏦 *${bank.bank_name}*${isBreEvaluated ? '*' : ''}\n\n🚗 ${onRoadPrice ? 'On-road Price' : 'Vehicle Tentative Value'}: ${tentativeVal}\n💰 Max Loan Amount: ${loanRange}\n📊 ROI: ${roiDisplay}\n📅 Max Tenure: ${tenureDisplay}\n💵 Loan EMI: ${emiRange}${emiSuffix}\n\n${isBreEvaluated ? '*The calculation is done according to our lender policy.\n\n' : ''}— Powered by Finonest`;
    };
    const shareBank = () => {
      const text = shareText();
      if (navigator.share) {
        navigator.share({
          title: `Loan Details - ${bank.bank_name}`,
          text: text
        }).catch(console.error);
      } else {
        navigator.clipboard.writeText(text);
        toast.success('Copied to clipboard');
      }
    };

    const handleApply = (autoNavigate: boolean = true) => applyBank(bank, autoNavigate);

    const loanAmountText = getLoanRangeText(bank.bre?.offer?.ltv, bank.bre?.offer?.max_loan_amount);
    const emiText = getEmiRangeText(interestRate, tenure, bank.bre?.offer?.ltv, bank.bre?.offer?.max_loan_amount);
    return (
      <PartnerLenderCard
        data={{
          name: bank.bank_name,
          logoUrl: bank.logo_url,
          emi: `${emiText}${emiSuffix}`,
          roi: isBreEvaluated ? interestRate : roiDisplay,
          loanAmount: loanAmountText,
          tenure: isBreEvaluated ? tenure : tenureDisplay,
          scheme: bank.bre?.eligible && bank.bre?.selectedScheme ? (SCHEME_LABELS[bank.bre.selectedScheme] || bank.bre.selectedScheme) : undefined,
          // As on finonest.com: rate 13.5% or less is "Highly recommended", otherwise the first two are "Recommended".
          tags: [
            ...(bank.is_serviceable && figures.rateNumeric && figures.rateNumeric <= 13.5 ? ['Highly recommended'] : isRecommended ? ['Recommended'] : []),
            ...(bank.is_serviceable && bank.bank_name === lowestEmiBank ? ['Lowest EMI'] : []),
          ],
          ineligible: !bank.is_serviceable,
          // Remarks for a not-eligible lender; internal codes and error texts from the server are left out.
          reasons: bank.is_serviceable ? [] : (bank.ineligible_reasons || []).map(reasonLabel).filter((reason: unknown): reason is string =>
            typeof reason === 'string' && !!reason.trim() && !/^[A-Z0-9_]+$/.test(reason.trim()) && !/error|exception|undefined|null/i.test(reason)),
          nonStp: bank.bre?.eligible ? (bank.bre?.nonStpTriggers || []).map((code: string) => NON_STP_TRIGGER_LABELS[code] || code) : [],
          notes: [
            ...(bank.policy_pending ? ['New Car policy for this lender is not added yet, so the figures are a general estimate.'] : []),
            ...(isBreEvaluated && !(bank.bre?.offer?.ltv > 0) && extractIdvAmount() ? [`LTV not fixed by the policy yet (it needs more details), so the amount and EMI use ${getLoanParameters().maxPct}% of the vehicle value.`] : []),
          ],
          fromPolicy: isBreEvaluated,
          approval: approvalLevel(bank.bank_name, creditScore, !!bank.deprioritize),
        }}
        compact={compactLook}
        compareMode={compare}
        compared={compareNames.includes(bank.bank_name)}
        compareFull={compareNames.length >= MAX_COMPARE}
        onToggleCompare={() => setCompareNames(names => names.includes(bank.bank_name) ? names.filter(n => n !== bank.bank_name) : [...names, bank.bank_name].slice(0, MAX_COMPARE))}
        selected={isSelected}
        onSelect={() => handleApply(false)}
        onApply={() => handleApply(true)}
        onCharges={() => setDetailsBankName(bank.bank_name)}
        onShare={shareBank}
        onCopy={() => {
          navigator.clipboard.writeText(shareText());
          toast.success('Copied to clipboard');
        }}
      >
        {/* Keeps clicks inside the popup from also selecting the card behind it. */}
        <div onClick={e => e.stopPropagation()}>
          <LenderChargesDialog
            open={detailsBankName === bank.bank_name}
            onOpenChange={(open) => setDetailsBankName(open ? bank.bank_name : null)}
            bank={bank}
            isNewCar={isNewCarCase}
            loanAmountText={loanAmountText}
            emiText={emiText}
            roiText={isBreEvaluated ? interestRate.replace(/\s*p\.a\.?$/i, '') : `${interestRate.replace(/\s*p\.a\.?$/i, '')} onwards`}
            tenureText={tenureDisplay.match(/^\d+$/) ? `${tenureDisplay} months` : tenureDisplay}
            onApply={() => handleApply(true)}
          />
        </div>
      </PartnerLenderCard>
    );
  };

  const handleNext = () => {
    if (!selectedLoanId) {
      toast.error("Please select a bank to proceed.");
      return;
    }
    onNext();
  };
  const pin = effectiveAddress.match(/\b\d{6}\b/)?.[0];
  const policyLtvs = eligibleSortedBanks.map(b => Number(b.bre?.offer?.ltv)).filter(v => v > 0);

  // Shown instead of the list: still loading, failed, no address, or no lender.
  const status = loading && serviceableBanks.length === 0 ? (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Loader2 className="animate-spin text-[#818CF8] mb-4" size={40} />
        <p className="text-slate-600 font-medium">Generating Product Recommendations...</p>
        {(idvLoading || apiIdvLoading) && <p className="text-xs text-slate-400 mt-2">Fetching vehicle valuation (IDV) details...</p>}
      </div>
    ) : errorMessage ? (
      <div className="bg-red-50 border border-red-200 p-6 rounded-2xl text-center">
        <p className="text-red-600 font-medium mb-4">{errorMessage}</p>
        <div className="flex items-center justify-center gap-3">
          <button type="button" onClick={() => { setErrorMessage(null); setLoading(true); setSearchTry(n => n + 1); }} className="rounded-full bg-[#161514] px-5 py-2 text-sm font-medium text-white hover:bg-[#2B2A28]">Retry</button>
          <button type="button" onClick={onBack} className="text-sm font-bold text-red-600 underline">Go Back</button>
        </div>
      </div>
    ) : !effectiveAddress ? (
      <div className="bg-amber-50 border border-amber-200 p-6 rounded-2xl text-center">
        <p className="text-amber-800 font-medium mb-1">Customer address is missing.</p>
        <p className="text-xs text-amber-600 mb-4">Please go back to Step 3 and select or enter an address to fetch lender offers.</p>
        <button onClick={onBack} className="px-5 py-2.5 bg-amber-600 text-white text-xs font-bold rounded-xl hover:bg-amber-700 transition">Go to Step 3</button>
      </div>
    ) : serviceableBanks.length === 0 ? (
      <div className="bg-orange-50 border border-orange-200 p-6 rounded-2xl text-center">
        <p className="text-orange-600 font-medium">No serviceable lenders found for this profile.</p>
      </div>
    ) : null;

  // Side-by-side view of the ticked lenders, with the best value in each row marked (as on finonest.com).
  const compareTable = (() => {
    
    const rupees = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;
    const rows = compareNames
      .map(name => serviceableBanks.find(b => b.bank_name === name))
      .filter((bank): bank is (typeof serviceableBanks)[number] => !!bank)
      .map(bank => {
        const f = bankFigures(bank);
        const repayment = f.maxEmiNumeric && f.tenureNumeric ? f.maxEmiNumeric * f.tenureNumeric : null;
        return {
          name: bank.bank_name as string,
          f,
          loan: getLoanRangeText(bank.bre?.offer?.ltv, bank.bre?.offer?.max_loan_amount),
          roi: f.isBreEvaluated ? f.interestRate : f.roiDisplay,
          tenure: f.isBreEvaluated ? f.tenure : f.tenureDisplay,
          emi: `${getEmiRangeText(f.interestRate, f.tenure, bank.bre?.offer?.ltv, bank.bre?.offer?.max_loan_amount)}${f.emiSuffix}`,
          interest: repayment && f.maxLoanNumeric ? rupees(repayment - f.maxLoanNumeric) : 'Not available',
          repayment: repayment ? rupees(repayment) : 'Not available',
        };
      });
    const best = (pick: (r: (typeof rows)[number]) => number | null | undefined, low: boolean) => {
      const known = rows.map(r => pick(r)).filter((v): v is number => typeof v === 'number' && v > 0);
      if (new Set(known).size < 2) return null;
      return low ? Math.min(...known) : Math.max(...known);
    };
    const topLoan = best(r => r.f.maxLoanNumeric, false);
    const lowRoi = best(r => r.f.rateNumeric, true);
    const lowEmi = best(r => r.f.maxEmiNumeric, true);
    const lines: { label: string; value: (r: (typeof rows)[number]) => string; win?: (r: (typeof rows)[number]) => string | null }[] = [
      { label: 'Loan amount', value: r => r.loan, win: r => (topLoan && r.f.maxLoanNumeric === topLoan ? 'Highest funding' : null) },
      { label: 'Interest rate', value: r => r.roi, win: r => (lowRoi && r.f.rateNumeric === lowRoi ? 'Lowest rate' : null) },
      { label: 'Tenure', value: r => r.tenure },
      { label: 'EMI', value: r => r.emi, win: r => (lowEmi && r.f.maxEmiNumeric === lowEmi ? 'Lowest EMI' : null) },
      { label: 'Total interest', value: r => r.interest },
      { label: 'Total repayment', value: r => r.repayment },
    ];
    return (
      <Dialog open={compareOpen && rows.length > 1} onOpenChange={setCompareOpen}>
        <DialogContent className="max-w-3xl rounded-[24px] p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-medium text-[#191816]">Compare lenders</DialogTitle>
            <DialogDescription>Estimates for this vehicle. The lender confirms the final offer.</DialogDescription>
          </DialogHeader>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className="w-[150px]" />
                  {rows.map(r => (
                    <th key={r.name} className="px-3 pb-3 text-left align-bottom">
                      <span className="block h-1 rounded-full" style={{ background: compareColors[r.name] }} />
                      <span className="mt-2 block font-medium text-[#191816]">{r.name}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lines.map(line => (
                  <tr key={line.label}>
                    <td className="border-t border-[#E9E9E6] py-3 pr-3 text-[#696A67]">{line.label}</td>
                    {rows.map(r => {
                      const badge = line.win?.(r);
                      return (
                        <td key={r.name} className="border-t border-[#E9E9E6] px-3 py-3 font-medium text-[#191816]">
                          {line.value(r)}
                          {badge && <span className="ml-1.5 inline-block rounded-full bg-[#DCF5E5] px-2 py-0.5 text-[10px] font-medium text-[#18744B]">{badge}</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr>
                  <td />
                  {rows.map(r => (
                    <td key={r.name} className="px-3 pt-4">
                      <button
                        type="button"
                        onClick={() => { const bank = serviceableBanks.find(b => b.bank_name === r.name); setCompareOpen(false); setCompare(false); setCompareNames([]); if (bank) applyBank(bank, false); }}
                        className="h-10 w-full rounded-full bg-[#161514] px-4 text-sm font-medium text-white hover:bg-[#2B2A28]"
                      >
                        Choose
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    );
  })();

  const matched = eligibleSortedBanks.length;
  const picked = serviceableBanks.find(b => b.bank_name === selectedLoanId);
  const summary = [
    { label: onRoadPrice ? 'On-road price' : 'Vehicle value', value: formattedIdv() },
    { label: 'Loan up to', value: policyLtvs.length ? `${Math.max(...policyLtvs)}% of value` : 'Not available' },
    { label: 'PIN code', value: pin || 'Not available', phoneHidden: true },
    { label: 'Matched', value: status ? '-' : `${matched} lender${matched === 1 ? '' : 's'}` },
    { label: 'Selected', value: picked?.bank_name || 'None yet', phoneHidden: true },
  ];
  // Phone look: the earlier steps already showed the car, so only the plate, value, loan limit and lender count stay.
  const phoneOnlyHide = compactLook ? 'max-md:hidden' : '';
  return (
    <div className="w-full">
      {(() => {
        const compareButtons = (
        <div className="flex items-center gap-2">
          {compare && (
            <button
              type="button"
              disabled={compareNames.length < 2}
              onClick={() => setCompareOpen(true)}
              className="h-11 rounded-full bg-[#161514] px-6 text-sm font-medium text-white hover:bg-[#2B2A28] disabled:opacity-50"
            >
              {compareNames.length < 2 ? 'Tick 2 or 3 lenders' : `Compare ${compareNames.length} lenders`}
            </button>
          )}
          <button
            type="button"
            aria-pressed={compare}
            disabled={matched < 2}
            onClick={() => { setCompare(on => !on); setCompareNames([]); }}
            className="h-11 rounded-full bg-white px-6 text-sm font-medium text-[#0F2338] hover:bg-gray-50 disabled:opacity-50"
          >
            {compare ? 'Cancel' : 'Compare lenders'}
          </button>
        </div>
        );
        return (
          <>
      {compactLook ? compactTop : tabletLaptop ? (
        <>
          {compactTop}
          {matched > 1 && <div className="flex justify-end px-6 pt-4">{compareButtons}</div>}
        </>
      ) : partnerHeader(compareButtons)}
      {compareTable}
      <div className={compactLook
        ? 'space-y-4 px-4 pt-4 pb-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:items-start md:gap-4 md:space-y-0 md:px-6'
        : tabletLaptop
          ? 'grid grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)] items-start gap-[14px] px-6 pt-4 pb-6'
          : 'space-y-[14px] lg:grid lg:grid-cols-[454fr_920fr] lg:items-start lg:gap-[14px] lg:space-y-0'}>
        <aside className={compactLook ? 'rounded-[18px] border border-[#E2E8F0] bg-white p-4' : 'rounded-[28px] border border-[#DFE7EF] bg-white p-6'}>
          <p className={`text-sm text-[#696A67] ${phoneOnlyHide}`}>{caseLabel}</p>
          {rcNumber && !onRoadPrice ? (
            // Number plate on the left, the model beside it.
            <div className={compactLook ? 'flex flex-col items-start gap-2 md:mt-3' : tabletLaptop ? 'mt-3 flex flex-col items-start gap-2' : 'mt-3 flex items-center gap-3'}>
              <span className="flex h-[46px] w-[158px] shrink-0 items-center gap-1.5 rounded-[9px] border-2 border-[#191816] p-[3px] pr-2.5">
                <span className="flex h-full w-[24px] shrink-0 items-end justify-center rounded-[5px] bg-[#1B4A9C] pb-1 font-mono text-[8px] font-semibold text-white">IND</span>
                <span className="flex-1 truncate text-center font-mono text-[15px] font-semibold tracking-wide text-[#191816]">{rcNumber}</span>
              </span>
              <h2 className={`min-w-0 line-clamp-3 font-medium leading-snug text-[#191816] ${compactLook ? 'text-[14px] max-md:hidden' : tabletLaptop ? 'text-[14px]' : 'flex-1 text-[15px]'}`} title={vehicleTitle || undefined}>{vehicleTitle || 'Vehicle'}</h2>
            </div>
          ) : (
            <h2 className="mt-1 text-[26px] leading-tight tracking-[-0.5px] text-[#191816]">{vehicleTitle || 'Vehicle'}</h2>
          )}
          <dl className={compactLook ? 'mt-3 md:mt-5' : 'mt-5'}>
            {summary.map(row => (
              <div key={row.label} className={`flex items-center justify-between gap-3 border-t border-[#E9E9E6] text-sm ${compactLook ? 'py-2.5 md:py-3' : 'py-3'} ${row.phoneHidden ? phoneOnlyHide : ''}`}>
                <dt className="shrink-0 text-[#696A67]">{row.label}</dt>
                <dd className="text-right font-medium text-[#191816]">{row.value}</dd>
              </div>
            ))}
          </dl>
        </aside>

        <section className={compactLook ? 'min-w-0 rounded-[18px] border border-[#E2E8F0] bg-white p-4' : 'min-w-0 rounded-[28px] border border-[#DFE7EF] bg-white p-8'}>
          {compactLook ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-extrabold text-[#0B1E36]">Choose a lender</h2>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${matched > 0 ? 'bg-[#DCF5E5] text-[#18744B]' : 'bg-[#F0F2F4] text-[#5B6B7C]'}`}>
                  {loading && !serviceableBanks.length ? 'Checking' : matched ? `${matched} matched` : 'No match'}
                </span>
              </div>
              {/* Compare sits in the card here (the laptop has it in the page header). */}
              {matched > 1 && <div className="mt-3 [&_button]:!h-9 [&_button]:!px-4 [&_button]:!text-[13px] [&_button]:!font-semibold [&>div>button:last-child]:!border [&>div>button:last-child]:!border-[#E2E8F0]">{compareButtons}</div>}
            </>
          ) : (
          <PartnerCardHeading
            chip={loading && !serviceableBanks.length ? 'Checking' : matched ? `${matched} matched` : 'No match'}
            chipDone={matched > 0}
            step={4}
          />
          )}
          {status ? <div className="my-6">{status}</div> : (
            <>
              {matched > 1 && (
                <div role="radiogroup" aria-label="Sort lenders" className={compactLook ? '-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1' : 'mt-6 flex flex-wrap gap-2'}>
                  {SORT_MODES.map(m => (
                    <button
                      key={m.key}
                      type="button"
                      role="radio"
                      aria-checked={sortMode === m.key}
                      onClick={() => setSortMode(m.key)}
                      className={compactLook
                        ? `h-9 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold ${sortMode === m.key ? 'border-[#0B1E36] bg-[#0B1E36] text-white' : 'border-[#E2E8F0] bg-white text-[#0B1E36]'}`
                        : `h-10 rounded-full px-4 text-sm font-medium ${sortMode === m.key ? 'bg-[#161514] text-white' : 'bg-[#F7F7F5] text-[#191816] hover:bg-[#EDEDEA]'}`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
              <div className={compactLook ? 'mb-5 mt-4 grid grid-cols-1 items-stretch gap-3' : 'mb-6 mt-5 grid grid-cols-1 items-stretch gap-3 xl:grid-cols-2'}>
                {displayEligible.map(({ bank, index }) => <React.Fragment key={bank.bank_name}>{BankCard({ bank, index: index })}</React.Fragment>)}
                {matched === 0 && <p className="col-span-full rounded-[18px] bg-[#F9F9F7] px-4 py-8 text-center text-sm text-[#696A67]">No lender matched this profile.</p>}
              </div>
              {ineligibleSortedBanks.length > 0 && (
                <div className="mb-2">
                  <h3 className={`mb-3 font-medium text-[#191816] ${compactLook ? 'text-[15px]' : 'text-[17px]'}`}>Not eligible <span className="text-sm font-normal text-[#696A67]">{ineligibleSortedBanks.length} lender{ineligibleSortedBanks.length === 1 ? '' : 's'}</span></h3>
                  {(() => {
                    const openName = ineligibleSortedBanks.find(b => openIneligible[b.bank_name] ?? b.bank_name === selectedLoanId)?.bank_name ?? null;
                    const openIndex = ineligibleSortedBanks.findIndex(b => b.bank_name === openName);
                    return (
                      <>
                        <PartnerIneligibleRow
                          lenders={ineligibleSortedBanks.map(b => ({ name: b.bank_name, logoUrl: b.logo_url, selected: b.bank_name === selectedLoanId }))}
                          openName={openName}
                          onOpen={name => setOpenIneligible(Object.fromEntries(ineligibleSortedBanks.map(b => [b.bank_name, b.bank_name === name && name !== openName])))}
                        />
                        {openIndex >= 0 && <div className="mt-3">{BankCard({ bank: ineligibleSortedBanks[openIndex], index: openIndex })}</div>}
                      </>
                    );
                  })()}
                </div>
              )}
              <p className="border-t border-[#E9E9E6] py-4 text-[13px] text-[#696A67]">{serviceableBanks.some(b => b.bre) && '*The calculation is done according to our lender policy. '}The lender confirms eligibility, pricing and final charges after reviewing the case.</p>
            </>
          )}
          {compactFooter ? compactFooter(handleNext) : (
          <PartnerFooter onBack={onBack} nextLabel={<>Next <ChevronRight size={17} /></>} onNext={handleNext} />
          )}
        </section>
      </div>
          </>
        );
      })()}
    </div>
  );}
