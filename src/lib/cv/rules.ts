// Rules of the Commercial Vehicle (CV) Loan flow: Finonest Pro CV Loan Workflow V1.1 (31 Dec 2026).
// V1: used, RC-registered CV; Purchase and Refinance; one individual applicant and one mandatory guarantor.
// No lender threshold, LTV or ROI lives here: those need each lender's approved CV policy.
import { checkNameMatch } from '@/lib/caseTypeRules';
import master from './businessUsageMaster.json';

export type CvCaseType = 'cv_purchase' | 'cv_refinance';
export const CV_CASE_TYPES: { value: CvCaseType; label: string; hint: string }[] = [
  { value: 'cv_purchase', label: 'Purchase', hint: 'Buying a used commercial vehicle' },
  { value: 'cv_refinance', label: 'Refinance', hint: 'Loan on a vehicle the customer owns' },
];
/** How the case type is saved on the loan (the lead keeps the short value). */
export const CV_LOAN_CASE_LABEL: Record<CvCaseType, string> = { cv_purchase: 'Commercial Vehicle-Purchase', cv_refinance: 'Commercial Vehicle-Refinance' };

/** 'cv_purchase', 'Commercial Vehicle-Refinance' ... (same rule as the backend's utils/cvLoan.js). */
export function isCvCase(caseType: unknown): boolean {
  const words = String(caseType ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return /^(cv|commercial vehicle)\b/.test(words) && !/^cv ce\b/.test(words);
}
export const cvCaseTypeOf = (caseType: unknown): CvCaseType => (/refin/i.test(String(caseType ?? '')) ? 'cv_refinance' : 'cv_purchase');

// ---------- Customer profile ----------

export type OwnershipStage = 'NEVER' | 'CURRENT' | 'PREVIOUS';
export const OWNERSHIP_STAGES: { value: OwnershipStage; label: string }[] = [
  { value: 'NEVER', label: 'Never owned' },
  { value: 'CURRENT', label: 'Currently own' },
  { value: 'PREVIOUS', label: 'Previously owned' },
];

export type ProfileQuestion = 'occupation' | 'monthly_income' | 'annual_agri_income' | 'driving_years' | 'vintage_years' | 'experience_years' | 'land_acres';

export type CvProfile = {
  id: string;
  profile: 'FTU' | 'FTB' | 'EXISTING_OWNER' | 'REENTRY';
  stage: OwnershipStage;
  label: string;
  hint: string;
  questions: [ProfileQuestion, ProfileQuestion];
  incomeLabel?: string;
  vintageLabel?: string;
  /** Business owners must pick a business type and a usage; the others may correct the one filled in. */
  business?: boolean;
  defaultBusinessType?: string;
  /** Product coverage not confirmed: goes to review, never rejected here. */
  review?: boolean;
};

export const CV_PROFILES: CvProfile[] = [
  { id: 'FTU', profile: 'FTU', stage: 'NEVER', label: 'First Time User', hint: 'New operator with no experience of the work', questions: ['occupation', 'monthly_income'], incomeLabel: 'Current monthly income' },
  { id: 'FTB_DRIVER', profile: 'FTB', stage: 'NEVER', label: 'First Time Buyer - Driver', hint: 'Experienced commercial driver', questions: ['driving_years', 'monthly_income'], incomeLabel: 'Current monthly income', defaultBusinessType: 'FREIGHT_LOGISTICS' },
  { id: 'FTB_BUSINESS', profile: 'FTB', stage: 'NEVER', label: 'First Time Buyer - Business owner', hint: 'Runs a business and needs a vehicle for it; need not drive', questions: ['vintage_years', 'monthly_income'], incomeLabel: 'Net monthly business income', vintageLabel: 'Business vintage (years)', business: true },
  { id: 'FTB_FARMER', profile: 'FTB', stage: 'NEVER', label: 'First Time Buyer - Farmer', hint: 'Vehicle for farm work', questions: ['land_acres', 'annual_agri_income'], defaultBusinessType: 'AGRI_MANDI' },
  { id: 'FTB_HIRED_OPERATOR', profile: 'FTB', stage: 'NEVER', label: 'First Time Buyer - Hired-vehicle operator', hint: 'Already runs hired commercial vehicles', questions: ['vintage_years', 'monthly_income'], incomeLabel: 'Monthly net business income', vintageLabel: 'Transport business vintage (years)', defaultBusinessType: 'FREIGHT_LOGISTICS' },
  { id: 'OWNER_SELF_DRIVER', profile: 'EXISTING_OWNER', stage: 'CURRENT', label: 'Self Driver', hint: 'Drives their own vehicle', questions: ['monthly_income', 'driving_years'], incomeLabel: 'Monthly net vehicle income', defaultBusinessType: 'FREIGHT_LOGISTICS' },
  { id: 'OWNER_TRANSPORTER', profile: 'EXISTING_OWNER', stage: 'CURRENT', label: 'Transporter / Fleet owner', hint: 'One or more vehicles, with hired drivers too', questions: ['vintage_years', 'monthly_income'], incomeLabel: 'Monthly net business income', vintageLabel: 'Transport business vintage (years)', defaultBusinessType: 'FREIGHT_LOGISTICS' },
  { id: 'OWNER_FARMER', profile: 'EXISTING_OWNER', stage: 'CURRENT', label: 'Farmer', hint: 'Uses the vehicle for farm work', questions: ['land_acres', 'annual_agri_income'], defaultBusinessType: 'AGRI_MANDI' },
  { id: 'OWNER_BUSINESS', profile: 'EXISTING_OWNER', stage: 'CURRENT', label: 'Business owner', hint: 'Uses the vehicle for their own business', questions: ['vintage_years', 'monthly_income'], incomeLabel: 'Net monthly business income', vintageLabel: 'Business vintage (years)', business: true },
  { id: 'OWNER_PASSENGER', profile: 'EXISTING_OWNER', stage: 'CURRENT', label: 'Passenger operator', hint: 'Coverage is checked by the product team', questions: ['experience_years', 'monthly_income'], incomeLabel: 'Net monthly income', defaultBusinessType: 'PASSENGER', review: true },
  { id: 'OWNER_RENTAL', profile: 'EXISTING_OWNER', stage: 'CURRENT', label: 'Rental / Contract operator', hint: 'Coverage is checked by the product team', questions: ['experience_years', 'monthly_income'], incomeLabel: 'Net monthly income', defaultBusinessType: 'RENTAL_CONTRACT', review: true },
  { id: 'OWNER_OTHER', profile: 'EXISTING_OWNER', stage: 'CURRENT', label: 'Other owner', hint: 'Coverage is checked by the product team', questions: ['experience_years', 'monthly_income'], incomeLabel: 'Net monthly income', review: true },
  { id: 'REENTRY', profile: 'REENTRY', stage: 'PREVIOUS', label: 'Previous CV owner - Re-entry', hint: 'Owned a commercial vehicle earlier, none now', questions: ['experience_years', 'monthly_income'], incomeLabel: 'Net monthly income' },
];
/** The same profiles as a customer would say them: shown in the form, while the label above is what is saved. */
export const PROFILE_PLAIN: Record<string, { label: string; hint: string }> = {
  FTU: { label: 'New to this work', hint: 'Has another job or none, and wants to start' },
  FTB_DRIVER: { label: 'Driver', hint: 'Drives trucks or pickups for others' },
  FTB_BUSINESS: { label: 'Own business', hint: 'Shop, factory, supply... and needs a vehicle for it' },
  FTB_FARMER: { label: 'Farmer', hint: 'Needs the vehicle for farm work' },
  FTB_HIRED_OPERATOR: { label: 'Runs hired vehicles', hint: 'In transport work, with vehicles taken on hire' },
  OWNER_SELF_DRIVER: { label: 'Drives own vehicle', hint: 'Earns by driving it' },
  OWNER_TRANSPORTER: { label: 'Transporter', hint: 'Transport business, may keep drivers' },
  OWNER_FARMER: { label: 'Farmer', hint: 'Uses the vehicle for farm work' },
  OWNER_BUSINESS: { label: 'Own business', hint: 'Shop, factory, supply... and uses the vehicle for it' },
  OWNER_PASSENGER: { label: 'Carries passengers', hint: 'School, staff, tourist or taxi work' },
  OWNER_RENTAL: { label: 'Gives vehicles on rent', hint: 'Rent or contract work' },
  OWNER_OTHER: { label: 'Something else', hint: 'None of these' },
  REENTRY: { label: 'Owned one earlier', hint: 'Has none now and wants to start again' },
};
export const cvProfile = (id: string) => CV_PROFILES.find(p => p.id === id);

/** Refinance is only for a customer who owns a CV now. */
export const stagesFor = (caseType: string) => OWNERSHIP_STAGES.filter(s => caseType !== 'cv_refinance' || s.value === 'CURRENT');
export const profilesFor = (caseType: string, stage: string) => (stagesFor(caseType).some(s => s.value === stage) ? CV_PROFILES.filter(p => p.stage === stage) : []);

export const CV_CATEGORIES = ['SCV', 'LCV', 'MCV', 'HCV', 'Other'];
export const CATEGORY_HINTS: Record<string, string> = { SCV: 'Smallest: like Tata Ace, Bolero Pickup', LCV: 'Light: like Tata 407', MCV: 'Medium: like a 6-wheel truck', HCV: 'Heavy: 10 wheels or more, trailer, big tipper', Other: 'Anything else' };
export const RELATIONSHIPS = ['Father', 'Mother', 'Spouse', 'Brother', 'Sister', 'Son', 'Daughter', 'Relative', 'Friend', 'Business associate', 'Other'];

// ---------- Business type and vehicle usage ----------

export type Usage = { usage_id: string; label: string; coverage_review: boolean; description_required: boolean };
export type BusinessType = { business_type_id: string; label: string; usages: Usage[] };
export const USAGE_MASTER_VERSION: string = master.version;
export const BUSINESS_TYPES = master.business_types as BusinessType[];
export const USAGE_MODES = master.usage_mode_options as { id: string; label: string }[];
export const usageLabelFor = (caseType: string) => (caseType === 'cv_refinance' ? master.usage_label_by_case.REFINANCE : master.usage_label_by_case.PURCHASE);
export const businessType = (id: string) => BUSINESS_TYPES.find(b => b.business_type_id === id);
/** A usage only counts inside its own business type. */
export const usageOf = (businessTypeId: string, usageId: string) => businessType(businessTypeId)?.usages.find(u => u.usage_id === usageId);

// ---------- The form ----------

export type Person = {
  mobile: string; pan: string; name: string; dob: string;
  residence: '' | 'Owned' | 'Rented';
  email: string; address: string; landmark: string; city: string; state: string; pincode: string; years_at_residence: string;
};
export type Guarantor = Person & { relationship: string; same_city: '' | 'Yes' | 'No'; occupation: string; monthly_income: string };

export type CvForm = {
  case_type: '' | CvCaseType;
  vehicle_number: string;
  ownership_stage: '' | OwnershipStage;
  sub_profile: string;
  fleet_count: string;
  fleet_categories: string[];
  applicant: Person;
  guarantor: Guarantor;
  kilometers: string;
  body_type: string;
  requested_amount: string;
  manual_value: string;
  linked_loan: string;
  no_loan_reason: string;
  answers: Record<ProfileQuestion, string>;
  business_type_id: string;
  usage_id: string;
  other_usage_text: string;
  usage_mode: string;
  primary_bank: string;
  itr_available: '' | 'Yes' | 'No';
  itr_income: string;
  deal_amount: string;
  margin_amount: string;
  /** Driving licence number: asked of drivers only (see needsDrivingLicence). */
  dl_number: string;
};

const EMPTY_PERSON: Person = { mobile: '', pan: '', name: '', dob: '', residence: '', email: '', address: '', landmark: '', city: '', state: '', pincode: '', years_at_residence: '' };
export const EMPTY_FORM: CvForm = {
  case_type: '', vehicle_number: '', ownership_stage: '', sub_profile: '', fleet_count: '', fleet_categories: [],
  applicant: EMPTY_PERSON,
  guarantor: { ...EMPTY_PERSON, relationship: '', same_city: '', occupation: '', monthly_income: '' },
  kilometers: '', body_type: '', requested_amount: '', manual_value: '', linked_loan: '', no_loan_reason: '',
  answers: { occupation: '', monthly_income: '', annual_agri_income: '', driving_years: '', vintage_years: '', experience_years: '', land_acres: '' },
  business_type_id: '', usage_id: '', other_usage_text: '', usage_mode: '',
  primary_bank: '', itr_available: '', itr_income: '', deal_amount: '', margin_amount: '', dl_number: '',
};

/** Applies a change and clears what no longer belongs to it, so no stale answer is sent. */
export function changeForm(form: CvForm, patch: Partial<CvForm>): CvForm {
  const next = { ...form, ...patch };
  // Refinance has one possible answer here, so it is not asked.
  const stages = stagesFor(next.case_type);
  if (stages.length === 1) next.ownership_stage = stages[0].value;
  else if (stagesFor(form.case_type).length === 1 && !next.sub_profile && !patch.ownership_stage) next.ownership_stage = '';
  if (!profilesFor(next.case_type, next.ownership_stage).some(p => p.id === next.sub_profile)) next.sub_profile = '';
  if (!stagesFor(next.case_type).some(s => s.value === next.ownership_stage)) next.ownership_stage = '';
  if (next.ownership_stage !== 'CURRENT') { next.fleet_count = ''; next.fleet_categories = []; }
  if (next.sub_profile !== form.sub_profile) {
    next.answers = EMPTY_FORM.answers;
    next.business_type_id = cvProfile(next.sub_profile)?.defaultBusinessType || '';
    next.usage_mode = '';
  }
  if (next.business_type_id !== form.business_type_id || !usageOf(next.business_type_id, next.usage_id)) { next.usage_id = ''; }
  if (!usageOf(next.business_type_id, next.usage_id)?.description_required) next.other_usage_text = '';
  if (next.itr_available !== 'Yes') next.itr_income = '';
  if (!needsDrivingLicence(next.sub_profile)) next.dl_number = '';
  // Another vehicle: what was entered about the old one goes. Another applicant: so does the loan picked from their report.
  if (next.vehicle_number !== form.vehicle_number) { next.body_type = ''; next.kilometers = ''; next.manual_value = ''; }
  if (next.vehicle_number !== form.vehicle_number || next.applicant.pan !== form.applicant.pan || next.applicant.mobile !== form.applicant.mobile) { next.linked_loan = ''; next.no_loan_reason = ''; }
  if (next.case_type !== 'cv_purchase') { next.deal_amount = ''; next.margin_amount = ''; }
  if (next.case_type !== 'cv_refinance') { next.requested_amount = ''; next.linked_loan = ''; next.no_loan_reason = ''; }
  if (next.applicant.residence !== 'Rented' && next.guarantor.same_city) next.guarantor = { ...next.guarantor, same_city: '' };
  return next;
}

// ---------- Checks ----------

export const isMobile = (v: string) => /^[6-9]\d{9}$/.test(v);
// The fourth letter P: an individual. Company financing is outside V1.
export const isPan = (v: string) => /^[A-Z]{5}\d{4}[A-Z]$/.test(v);
export const isIndividualPan = (v: string) => isPan(v) && v[3] === 'P';
export const isVehicleNumber = (v: string) => /^([A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}|\d{2}BH\d{4}[A-Z]{1,2})$/.test(v);
const amount = (v: string) => (v.trim() === '' ? NaN : Number(v));
const same = (v: string) => v.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export type Errors = Record<string, string>;

/** Owned applicant: any guarantor. Rented applicant: the guarantor owns their house, in the same city. */
export function residencePairError(applicant: Pick<Person, 'residence'>, guarantor: Pick<Guarantor, 'residence' | 'same_city'>): string | null {
  if (applicant.residence !== 'Rented') return null;
  if (guarantor.residence === 'Rented') return 'The customer lives in a rented house, so the guarantor must own their house. Change the guarantor.';
  if (guarantor.same_city === 'No') return 'The customer lives in a rented house, so the guarantor must live in the same city. Change the guarantor.';
  return null;
}
/** The same rule on the addresses themselves: the tick on step 1 is only a declaration. */
export function residenceCityError(applicant: Person, guarantor: Person): string | null {
  if (applicant.residence !== 'Rented' || !applicant.city.trim() || !guarantor.city.trim()) return null;
  const match = same(applicant.city) === same(guarantor.city) && same(applicant.state) === same(guarantor.state);
  return match ? null : `The customer lives in a rented house in ${applicant.city}, but the guarantor's address is in ${guarantor.city}. Correct the address or change the guarantor.`;
}

export function step1Errors(f: CvForm): Errors {
  const e: Errors = {};
  if (!f.case_type) e.case_type = 'Choose Purchase or Refinance';
  if (!isVehicleNumber(f.vehicle_number)) e.vehicle_number = 'Enter a valid vehicle number';
  if (!f.ownership_stage) e.ownership_stage = 'Choose the ownership history';
  if (!f.sub_profile) e.sub_profile = 'Choose the customer profile';
  if (f.ownership_stage === 'CURRENT') {
    if (!(Number.isInteger(amount(f.fleet_count)) && amount(f.fleet_count) >= 1)) e.fleet_count = 'Enter how many vehicles they own';
    if (f.fleet_categories.length === 0) e.fleet_categories = 'Choose at least one category';
  }
  for (const who of ['applicant', 'guarantor'] as const) {
    const p = f[who];
    if (!isMobile(p.mobile)) e[`${who}.mobile`] = 'Enter a valid 10-digit mobile number';
    if (!isPan(p.pan)) e[`${who}.pan`] = 'Enter a valid PAN';
    else if (!isIndividualPan(p.pan)) e[`${who}.pan`] = 'Only an individual PAN is allowed (4th letter P)';
    else if (!p.name) e[`${who}.pan`] = 'Verify this PAN to get the name';
    if (!p.residence) e[`${who}.residence`] = 'Choose Owned or Rented';
  }
  if (!e['guarantor.mobile'] && f.guarantor.mobile === f.applicant.mobile) e['guarantor.mobile'] = 'Guarantor needs their own mobile number';
  if (!e['guarantor.pan'] && f.guarantor.pan === f.applicant.pan) e['guarantor.pan'] = 'Guarantor must be a different person';
  if (!f.guarantor.relationship) e['guarantor.relationship'] = 'Choose the relationship';
  if (f.applicant.residence === 'Rented' && !f.guarantor.same_city) e['guarantor.same_city'] = 'Choose Yes or No';
  const pair = residencePairError(f.applicant, f.guarantor);
  if (pair) e.residence_rule = pair;
  return e;
}

export type VehicleFacts = { financed: boolean; hasBodyType: boolean; loanCandidates: number };

export function step2Errors(f: CvForm, v: VehicleFacts): Errors {
  const e: Errors = {};
  for (const who of ['applicant', 'guarantor'] as const) {
    const p = f[who];
    // A guarantor often has no email: it is only checked when given.
    if ((who === 'applicant' || p.email.trim()) && !/^\S+@\S+\.\S+$/.test(p.email.trim())) e[`${who}.email`] = 'Enter a valid email';
    if (p.address.trim().length < 8) e[`${who}.address`] = 'Enter the full current address';
    if (!p.city.trim()) e[`${who}.city`] = 'Enter the city';
    if (!p.state) e[`${who}.state`] = 'Choose the state';
    if (!/^[1-9]\d{5}$/.test(p.pincode)) e[`${who}.pincode`] = 'Enter a 6-digit pincode';
  }
  if (!(amount(f.applicant.years_at_residence) >= 0 && amount(f.applicant.years_at_residence) <= 99)) e['applicant.years_at_residence'] = 'Enter the years at this address';
  const city = residenceCityError(f.applicant, f.guarantor);
  if (city) e.residence_rule = city;
  if (!(amount(f.kilometers) > 0)) e.kilometers = 'Enter the kilometres driven';
  if (!v.hasBodyType && !f.body_type.trim()) e.body_type = 'Enter the body type';
  if (f.requested_amount && !(amount(f.requested_amount) > 0)) e.requested_amount = 'Enter a valid amount';
  if (f.manual_value && !(amount(f.manual_value) > 0)) e.manual_value = 'Enter a valid amount';
  if (f.case_type === 'cv_refinance' && v.financed && !f.linked_loan && !f.no_loan_reason.trim()) e.linked_loan = v.loanCandidates ? 'Choose the running loan, or say why none matches' : 'Say why the running loan is not in the report';
  return e;
}

export const QUESTIONS: Record<ProfileQuestion, { label: string; kind: 'text' | 'money' | 'years' | 'number'; zeroOk?: boolean }> = {
  occupation: { label: 'Current occupation', kind: 'text' },
  monthly_income: { label: 'Monthly income', kind: 'money' },
  annual_agri_income: { label: 'Annual agricultural income', kind: 'money' },
  driving_years: { label: 'Commercial driving experience (years)', kind: 'years' },
  vintage_years: { label: 'Business vintage (years)', kind: 'years', zeroOk: true },
  experience_years: { label: 'Relevant experience (years)', kind: 'years', zeroOk: true },
  land_acres: { label: 'Agricultural land owned (acres)', kind: 'number' },
};
const QUESTION_ASK: Record<ProfileQuestion, string> = {
  occupation: 'Abhi aap kya kaam karte hain?',
  monthly_income: 'Kharcha nikaal kar mahine ka kitna bachta hai?',
  annual_agri_income: 'Kheti se saal mein kitni kamai hoti hai?',
  driving_years: 'Commercial gaadi kitne saal se chala rahe hain?',
  vintage_years: 'Yeh kaam kitne saal se kar rahe hain?',
  experience_years: 'Is kaam ka kitne saal ka tajurba hai?',
  land_acres: 'Aapke naam par kitne acre zameen hai?',
};
/** The spoken question: net income is asked as what is left after costs. */
export const questionAsk = (q: ProfileQuestion, p?: CvProfile) => (q === 'monthly_income' && !/net/i.test(p?.incomeLabel || '') ? 'Mahine ki kitni kamai hai?' : QUESTION_ASK[q]);
export const questionLabel = (q: ProfileQuestion, p?: CvProfile) => (q === 'monthly_income' && p?.incomeLabel) || (q === 'vintage_years' && p?.vintageLabel) || QUESTIONS[q].label;

export function step3Errors(f: CvForm): Errors {
  const e: Errors = {};
  const profile = cvProfile(f.sub_profile);
  for (const q of profile?.questions || []) {
    const { kind, zeroOk } = QUESTIONS[q];
    const value = f.answers[q];
    if (kind === 'text') { if (!value.trim()) e[q] = 'Required'; continue; }
    const n = amount(value);
    if (!(zeroOk ? n >= 0 : n > 0)) e[q] = 'Enter a valid number';
    else if (kind === 'years' && n > 70) e[q] = 'Enter the years, not the date';
  }
  if (profile?.business && !f.business_type_id) e.business_type_id = 'Choose the business type';
  if ((profile?.business || f.business_type_id) && !usageOf(f.business_type_id, f.usage_id)) e.usage_id = 'Choose the vehicle usage';
  if (usageOf(f.business_type_id, f.usage_id)?.description_required && f.other_usage_text.trim().length < 3) e.other_usage_text = 'Describe the actual use';
  if (!f.primary_bank.trim()) e.primary_bank = 'Enter the applicant\u2019s main bank';
  if (!f.itr_available) e.itr_available = 'Choose Yes or No';
  if (f.itr_available === 'Yes' && !(amount(f.itr_income) > 0)) e.itr_income = 'Enter the annual income as per ITR';
  if (f.dl_number && !isDlNumber(f.dl_number)) e.dl_number = 'Enter the full licence number, like RJ1420110012345';
  if (!f.guarantor.occupation.trim()) e['guarantor.occupation'] = 'Enter the profession';
  if (!(amount(f.guarantor.monthly_income) >= 0)) e['guarantor.monthly_income'] = 'Enter the monthly income';
  if (f.case_type === 'cv_purchase') {
    const deal = amount(f.deal_amount), margin = amount(f.margin_amount);
    if (!(deal > 0)) e.deal_amount = 'Enter the deal amount';
    if (!(margin >= 0)) e.margin_amount = 'Enter the margin money (0 if none)';
    else if (margin > deal) e.margin_amount = 'Margin money cannot be more than the deal amount';
  }
  return e;
}

/** Deal and margin figures. The LTV stays empty (pending) without a valuation; the deal amount never stands in for it. */
export function purchaseMath(f: Pick<CvForm, 'deal_amount' | 'margin_amount'>, valuation: number | null) {
  const deal = amount(f.deal_amount), margin = amount(f.margin_amount);
  if (!(deal > 0) || !(margin >= 0) || margin > deal) return null;
  const loan = deal - margin;
  return { deal, margin, loan, marginPct: (margin / deal) * 100, fundingPct: (loan / deal) * 100, ltv: valuation && valuation > 0 ? (loan / valuation) * 100 : null };
}
/** What the customer asks the lender for: deal minus margin, or the refinance amount when they named one. */
export function requestedAmount(f: CvForm): number | null {
  if (f.case_type === 'cv_purchase') return purchaseMath(f, null)?.loan ?? null;
  return amount(f.requested_amount) > 0 ? amount(f.requested_amount) : null;
}
export const monthlyIncomeOf = (f: CvForm): number | undefined => {
  const yearly = amount(f.answers.annual_agri_income);
  if (yearly > 0) return Math.round(yearly / 12);
  const monthly = amount(f.answers.monthly_income);
  return monthly > 0 ? monthly : undefined;
};

/** Everything a lender's offer depends on. When it changes, the picked lender is dropped. */
export const offerKey = (f: CvForm, valuation: number | null, scores: unknown[]) => JSON.stringify([
  f.case_type, f.vehicle_number, f.ownership_stage, f.sub_profile, f.fleet_count, f.fleet_categories,
  f.applicant.pan, f.applicant.mobile, f.applicant.residence, f.applicant.address, f.applicant.city, f.applicant.state, f.applicant.pincode,
  f.guarantor.pan, f.guarantor.mobile, f.guarantor.residence, f.guarantor.city, f.guarantor.state, f.guarantor.monthly_income,
  f.answers, f.business_type_id, f.usage_id, f.usage_mode, f.itr_available, f.itr_income, f.deal_amount, f.margin_amount, f.requested_amount,
  f.body_type, f.kilometers, f.linked_loan, valuation, scores,
]);

// ---------- Driving licence ----------

/** Asked of the profiles that earn by driving: the driving experience is their first question. */
export const needsDrivingLicence = (subProfile: string) => !!cvProfile(subProfile)?.questions.includes('driving_years');
export const isDlNumber = (v: string) => /^[A-Z]{2}[0-9A-Z]{8,14}$/.test(v);
/** The licence as the server summarises it (backend utils/drivingLicence.js). */
export type DlCheck = {
  name: string; dob: string | null; license_number: string; state: string; issued_on: string | null;
  valid_upto: string | null; transport_valid_upto: string | null; vehicle_classes: string[];
  /** It allows a commercial (transport) vehicle. */
  transport: boolean;
  /** Valid today; null when the record has no date. */
  valid: boolean | null;
  status: string;
};
const shortDate = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB') : '');
/** What the team must look at about a driver's licence. None of it stops the case. */
export function dlReviewReasons(f: Pick<CvForm, 'sub_profile' | 'applicant'>, dl: DlCheck | null): string[] {
  if (!needsDrivingLicence(f.sub_profile)) return [];
  if (!dl) return ['Driving licence is not verified.'];
  const out: string[] = [];
  if (dl.valid === false) out.push(`Driving licence expired on ${shortDate(dl.transport_valid_upto || dl.valid_upto)}.`);
  if (dl.valid === null) out.push('Driving licence validity date is not known.');
  if (!dl.transport) out.push('Driving licence has no commercial (transport) class.');
  if (dl.name && f.applicant.name && !checkNameMatch(f.applicant.name, dl.name)) out.push('Name on the driving licence does not match the customer.');
  return out;
}

// ---------- Vehicle (RC) ----------

export type Rc = Record<string, unknown> | null | undefined;
const EMPTY = new Set(['', 'NA', 'N/A', 'NONE', 'NIL', 'NULL', 'UNDEFINED']);
/** First filled value of these RC fields: the full record first, then the lookup's own summary. */
export function rcText(rc: Rc, ...keys: string[]): string {
  const full = (rc?.full_rc_data as Rc) || {};
  for (const key of keys) for (const value of [full[key], rc?.[key]]) {
    if (value == null || typeof value === 'object') continue;
    const text = String(value).trim();
    if (!EMPTY.has(text.toUpperCase())) return text;
  }
  return '';
}

/** "stop": the case cannot go on. "review": it goes on, marked for the product team. */
export type VehicleCheck = { level: 'ok' | 'review' | 'stop'; message: string };
export function cvVehicleCheck(rc: Rc): VehicleCheck {
  if (!rc) return { level: 'review', message: 'RC details are not verified yet.' };
  const stop = (message: string): VehicleCheck => ({ level: 'stop', message });
  const review = (message: string): VehicleCheck => ({ level: 'review', message });
  const blacklist = rcText(rc, 'blacklist_status').toUpperCase();
  const status = rcText(rc, 'rc_status').toUpperCase();
  if (/SCRAP/.test(`${blacklist} ${status}`)) return stop('This vehicle is scrapped.');
  if (blacklist && !/^(NO|FALSE|NOT BLACKLISTED)$/.test(blacklist)) return stop('This vehicle is blacklisted.');
  if (/CANCEL|DE-?REGISTER/.test(status)) return stop('The RC of this vehicle is cancelled.');

  const type = [rcText(rc, 'vehicle_category'), rcText(rc, 'vehicle_category_description'), rcText(rc, 'vehicle_class', 'vehicle_class_desc'), rcText(rc, 'body_type')].join(' ').toUpperCase();
  if (/MOTOR ?CYCLE|M-?CYCLE|SCOOTER|MOPED|MCWG|\b2W/.test(type)) return stop('This is a two-wheeler, not a commercial vehicle.');
  const goods = /GOODS|\bLGV\b|\bMGV\b|\bHGV\b|\bEGV\b|TIPPER|TRAILER|CARRIER|PICK-?UP|DUMPER|ARTICULATED|TRUCK|TANKER/.test(type);
  if (/TRACTOR/.test(type) && !/TRAILER|ARTICULATED|GOODS/.test(type)) return review('Tractor: CV coverage must be confirmed.');
  if (/CONSTRUCTION|EARTH ?MOVING|EXCAVATOR|CRANE|LOADER BACKHOE/.test(type)) return review('Construction equipment is a separate product: CV coverage must be confirmed.');
  if (/THREE[- ]?WHEELER|\b3W/.test(type)) return review('Three-wheeler: CV coverage must be confirmed.');
  if (/AMBULANCE|\bBUS\b|\bHPV\b|\bMPV\b|OMNI|MOTOR ?CAB|MAXI ?CAB|TAXI|PASSENGER/.test(type)) return review('Passenger or special vehicle: CV coverage must be confirmed.');
  if (!goods && /MOTOR ?CAR|SALOON|HATCH ?BACK|\bLMV\b/.test(type)) return stop('This is a private car. Use Used Car Loan for it.');
  if (status && status !== 'ACTIVE' && status !== 'NOC ISSUED') return review(`RC status is ${status}. It must be checked.`);
  if (!goods) return review('Vehicle type is not clear from the RC. It must be checked.');
  return { level: 'ok', message: 'Goods vehicle, RC active' };
}

const PAPERS: [string, string[]][] = [
  ['Insurance', ['insurance_upto', 'insurance_valid_upto']], ['Fitness certificate', ['fit_up_to', 'fitness_upto']], ['Permit', ['permit_valid_upto', 'national_permit_upto']], ['Road tax', ['tax_upto', 'tax_paid_upto']],
];
/** Pending challans on the RC, or null when none is known. */
export function challansOf(rc: Rc): { count: number; amount: number } | null {
  const info = (rc?.challan_info || (rc?.full_rc_data as Rc)?.challan_info) as { count?: unknown; amount?: unknown } | undefined;
  const count = Number(info?.count) || 0;
  return count > 0 ? { count, amount: Number(info?.amount) || 0 } : null;
}
/** What the customer should be told about the vehicle's papers. None of it stops the case. */
export function rcAlerts(rc: Rc, today = new Date()): string[] {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const out = PAPERS.flatMap(([name, keys]) => {
    const until = parseDate(rcText(rc, ...keys));
    return until && until < start ? [`${name} expired on ${until.toLocaleDateString('en-GB')}.`] : [];
  });
  const challans = challansOf(rc);
  if (challans) out.push(`${challans.count} pending challan${challans.count > 1 ? 's' : ''}${challans.amount ? ` of \u20B9${challans.amount.toLocaleString('en-IN')}` : ''}.`);
  return out;
}

// ---------- Step 1, one part at a time ----------

/** The part of step 1 a missing answer belongs to: 1 loan and vehicle, 2 customer, 3 their work, 4 guarantor. */
export const partOf = (key: string) => (/^(applicant\.|report\.applicant)/.test(key) ? 2 : /^(ownership_stage|sub_profile|fleet_)/.test(key) ? 3 : /^(guarantor\.|report\.guarantor|residence_rule)/.test(key) ? 4 : 1);
/** How many parts are open: up to the first one that is not complete, and never fewer than already hold an answer. */
export function openParts(f: CvForm, missing: string[]): number {
  const filled = f.guarantor.mobile || f.guarantor.pan ? 4 : f.sub_profile || f.fleet_count ? 3 : f.applicant.mobile || f.applicant.pan ? 2 : 1;
  return Math.max(filled, Math.min(4, ...missing.filter(k => !k.startsWith('report.')).map(partOf)));
}
/** "Enter the city" alone does not say whose. */
export const missingText = (key: string, text: string) => (/^(report\.)?applicant\b/.test(key) ? `Customer: ${text}` : /^(report\.)?guarantor\b/.test(key) ? `Guarantor: ${text}` : text);

// ---------- Bureau ----------

export type Payment = { month: number; year: number; days_past_due: number };
export type Account = {
  account_number?: string; account_type?: string; subscriber_name?: string; account_status?: string; open_date?: string; close_date?: string;
  sanctioned_amount?: number; current_balance?: number; emi_amount?: number; amount_overdue?: number; settlement_amount?: number; payment_history?: Payment[];
};

export const isClosed = (a: Account) => /CLOSED/i.test(a.account_status || '');
export const isCvAccount = (a: Account) => /COMMERCIAL VEHICLE/i.test(a.account_type || '');
export const isVehicleAccount = (a: Account) => isCvAccount(a) || /AUTO|USED CAR|TRACTOR|CONSTRUCTION EQUIP|COMMERCIAL EQUIP/i.test(a.account_type || '');
export const isAdverse = (a: Account) => /SETTLED|WRITTEN|WRITE|SUIT|WILFUL|DEFAULT|REPOSSESS|LOSS|DOUBTFUL|SUB-?STANDARD/i.test(a.account_status || '') || Number(a.settlement_amount) > 0;

/** Reads dd-mm-yyyy, dd/mm/yyyy and yyyy-mm-dd. */
export function parseDate(value: unknown): Date | null {
  const text = String(value ?? '').trim();
  const dmy = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  const date = dmy ? new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])) : text ? new Date(text) : null;
  return date && !isNaN(date.getTime()) ? date : null;
}

/** Highest days past due in the last `months` months over these accounts; null when no month was reported. */
export function maxDpd(accounts: Account[], months: number, today = new Date()): number | null {
  const now = today.getFullYear() * 12 + today.getMonth();
  const seen = accounts.flatMap(a => a.payment_history || []).filter(h => {
    const ago = now - (h.year * 12 + h.month - 1);
    return ago >= 0 && ago < months;
  });
  return seen.length ? Math.max(...seen.map(h => Number(h.days_past_due) || 0)) : null;
}

/** The report in plain words, with what to ask next. Facts only: no lender rule is applied. */
export function reportSummary(accounts: Account[], today = new Date()): { tone: 'ok' | 'info' | 'warn'; text: string }[] {
  const late = maxDpd(accounts, 12, today), adverse = accounts.filter(isAdverse).length;
  const overdue = accounts.reduce((sum, a) => sum + (Number(a.amount_overdue) || 0), 0);
  const money = (n: number) => `\u20B9${Math.round(n).toLocaleString('en-IN')}`;
  return [
    late == null ? { tone: 'info', text: 'No monthly payment record for the last 12 months.' } : late === 0 ? { tone: 'ok', text: 'No late payment in the last 12 months.' } : { tone: 'warn', text: `Paid up to ${late} days late in the last 12 months. Ask what happened.` },
    ...(overdue > 0 ? [{ tone: 'warn' as const, text: `${money(overdue)} is overdue. If it is already paid, ask for the receipt.` }] : []),
    ...(adverse ? [{ tone: 'warn' as const, text: `${adverse} account${adverse > 1 ? 's were' : ' was'} settled, written off or in default. Ask for the lender's closing letter (NOC).` }] : []),
  ];
}

const LENDER_NOISE = new Set(['bank', 'ltd', 'limited', 'finance', 'financial', 'services', 'company', 'co', 'pvt', 'private', 'the', 'india', 'and', 'of', 'nbfc', 'corporation', 'fin', 'small', 'investment']);
const lenderWords = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 1 && !LENDER_NOISE.has(w));
export const sameLender = (a: string, b: string) => { const words = lenderWords(b); return lenderWords(a).some(w => words.includes(w)); };

/** Running vehicle loans in the applicant's report, the likeliest first: same financier as the RC, then opened nearest to registration. */
export function loanCandidates(accounts: Account[], financier: string, registered: string): { account: Account; matches: boolean }[] {
  const reg = parseDate(registered)?.getTime();
  const gap = (a: Account) => { const open = parseDate(a.open_date)?.getTime(); return reg != null && open != null ? Math.abs(open - reg) : Infinity; };
  return accounts
    .filter(a => isVehicleAccount(a) && !isClosed(a) && a.account_number)
    .map(account => ({ account, matches: !!financier && sameLender(account.subscriber_name || '', financier) }))
    .sort((x, y) => Number(y.matches) - Number(x.matches) || Number(isCvAccount(y.account)) - Number(isCvAccount(x.account)) || (gap(x.account) === gap(y.account) ? 0 : gap(x.account) - gap(y.account)));
}

/** Refinance: the applicant must be the owner on the RC. Null when it cannot be compared. */
export const ownerMatches = (name: string, rc: Rc): boolean | null => {
  const owner = rcText(rc, 'owner_name');
  return name && owner ? checkNameMatch(name, owner) : null;
};

// ---------- What must be reviewed ----------

export function reviewReasons(f: CvForm, x: { rc: Rc; valuation: number | null; valueSource: string; financed: boolean; reports: { applicant: string; guarantor: string } }): string[] {
  const out: string[] = [];
  const vehicle = cvVehicleCheck(x.rc);
  if (vehicle.level !== 'ok') out.push(vehicle.message);
  if (x.rc?.source === 'ocr_fallback') out.push('RC details were read from the uploaded photo.');
  if (!x.valuation) out.push('Vehicle valuation is pending.');
  else if (x.valueSource === 'manual') out.push('Vehicle value was entered by hand.');
  out.push(...rcAlerts(x.rc));
  const profile = cvProfile(f.sub_profile);
  if (profile?.review) out.push(`${profile.label}: product coverage must be confirmed.`);
  const usage = usageOf(f.business_type_id, f.usage_id);
  if (usage?.coverage_review) out.push(`Vehicle usage "${usage.label}": coverage must be confirmed.`);
  if (f.case_type === 'cv_purchase' && ownerMatches(f.applicant.name, x.rc)) out.push('Purchase case, but the RC is already in the applicant\u2019s name.');
  if (f.case_type === 'cv_purchase' && x.financed) out.push('The seller has a running loan on this vehicle: NOC needed.');
  if (f.case_type === 'cv_refinance') {
    if (ownerMatches(f.applicant.name, x.rc) === false) out.push('The applicant\u2019s name does not match the RC owner.');
    if (x.financed && !f.linked_loan) out.push('RC shows a running loan, but no matching loan was linked.');
  }
  for (const who of ['applicant', 'guarantor'] as const) {
    // Each person gives their own consent (the guarantor by OTP); a report that could not be taken goes for review.
    if (x.reports[who] !== 'done' && x.reports[who] !== 'nohit') out.push(`${who === 'applicant' ? 'Applicant' : 'Guarantor'} credit report is not available.`);
    if (x.reports[who] === 'nohit') out.push(`${who === 'applicant' ? 'Applicant' : 'Guarantor'} has no credit history (no-hit).`);
  }
  return out;
}

// ---------- Documents ----------

export type CvDoc = { key: string; type: string; label: string; section: 'Applicant' | 'Guarantor' | 'Vehicle' | 'Additional'; required: boolean; help?: string };

/** The proposed checklist. Only the documents the workflow confirms are mandatory; the rest are optional until operations fixes them. */
export function cvDocuments(f: CvForm, x: { financed: boolean }): CvDoc[] {
  const doc = (section: CvDoc['section'], type: string, label: string, required = false, help?: string): CvDoc => ({ key: type, type, label, section, required, help });
  const profile = cvProfile(f.sub_profile);
  const docs = [
    doc('Applicant', 'pan_card', 'PAN card', true),
    doc('Applicant', 'aadhar_front', 'Aadhaar front', true),
    doc('Applicant', 'aadhar_back', 'Aadhaar back', true),
    doc('Applicant', 'customer_photo', 'Photo'),
    doc('Guarantor', 'guarantor_pan_card', 'PAN card', true),
    doc('Guarantor', 'guarantor_aadhar_front', 'Aadhaar front', true),
    doc('Guarantor', 'guarantor_aadhar_back', 'Aadhaar back', true),
    doc('Guarantor', 'guarantor_photo', 'Photo'),
    doc('Vehicle', 'rc_front', 'RC front', true),
    doc('Vehicle', 'rc_back', 'RC back', true),
    doc('Vehicle', 'insurance', 'Insurance'),
    doc('Vehicle', 'fitness_certificate', 'Fitness certificate'),
    doc('Vehicle', 'permit', 'Permit'),
    doc('Additional', 'bank_statement', 'Bank statement', false, 'Main bank, last 6 months or more'),
    doc('Additional', 'driving_licence', 'Driving licence'),
  ];
  if (f.applicant.residence === 'Rented') docs.push(doc('Guarantor', 'guarantor_residence_proof', 'Own house proof', true, 'Electricity bill, house tax receipt or registry'));
  if (f.case_type === 'cv_purchase') docs.push(doc('Vehicle', 'sale_purchase_agreement', 'Sale Purchase Agreement', true, 'Signed by the buyer and the seller'));
  if (f.case_type === 'cv_refinance' && x.financed) docs.push(doc('Vehicle', 'loan_track', 'Repayment track', false, 'Loan statement from the present lender'), doc('Vehicle', 'foreclosure_statement', 'Foreclosure statement / NOC', false, 'How much closes the present loan'));
  if (f.itr_available === 'Yes') docs.push(doc('Additional', 'income_proof', 'ITR / income proof'));
  if (profile?.questions.includes('land_acres')) docs.push(doc('Additional', 'land_proof', 'Land proof / Jamabandi'));
  return docs;
}

// ---------- Address ----------

export const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
/** Pincode and state named in a bureau address, to fill those fields. The city is always typed or confirmed by the user. */
export function readAddress(address: string): { pincode?: string; state?: string } {
  const pincode = address.match(/(?:^|\D)([1-9]\d{5})(?!\d)/)?.[1];
  const text = ` ${same(address)} `;
  const state = [...STATES].sort((a, b) => b.length - a.length).find(s => text.includes(` ${same(s)} `));
  return { ...(pincode ? { pincode } : {}), ...(state ? { state } : {}) };
}
const STATE_NAMES: Record<string, string> = { chattisgarh: 'Chhattisgarh', orissa: 'Odisha', pondicherry: 'Puducherry', uttaranchal: 'Uttarakhand', telengana: 'Telangana', 'new delhi': 'Delhi', 'andaman nicobar': 'Andaman and Nicobar Islands', 'daman diu': 'Dadra and Nagar Haveli and Daman and Diu', 'dadra nagar haveli': 'Dadra and Nagar Haveli and Daman and Diu' };
/** The state as our list writes it ("Jammu & Kashmir", "Chattisgarh"...), or ''. */
export function stateName(name: string): string {
  const plain = (v: string) => same(v).replace(/\band\b/g, ' ').replace(/ +/g, ' ').trim();
  return STATES.find(s => plain(s) === plain(name)) || STATE_NAMES[plain(name)] || '';
}
export const fullAddress = (p: Person) => [p.address, p.landmark, p.city, p.state, p.pincode].map(s => s.trim()).filter(Boolean).filter((s, i, all) => i === 0 || !same(all[0]).includes(same(s))).join(', ');

/** Age in full years. */
export function ageOf(dob: string, today = new Date()): number | null {
  const d = parseDate(dob);
  if (!d) return null;
  const before = today.getMonth() < d.getMonth() || (today.getMonth() === d.getMonth() && today.getDate() < d.getDate());
  return today.getFullYear() - d.getFullYear() - (before ? 1 : 0);
}
