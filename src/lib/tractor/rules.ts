// Rules of the Tractor Loan flow: Finonest Pro Tractor Loan Workflow V1 (Jan 2027). Its own product:
// nothing here is shared with the Commercial Vehicle flow.
// V1: one individual applicant; Purchase (new or used tractor) and Refinance (loan-free, or balance transfer
// with or without top-up). Guarantor optional (lender-wise). Landholding is never a universal rule: a landless
// commercial operator is not rejected. Monthly, quarterly and half-yearly instalments are all allowed.
// No lender threshold, LTV, ROI or HP cap lives here: those need each lender's approved tractor policy.
import { checkNameMatch } from '@/lib/caseTypeRules';
import master from './usageMaster.json';

// ---------- Case ----------

export type TractorCaseType = 'tractor_new' | 'tractor_used' | 'tractor_refinance' | 'tractor_bt';
export type Purpose = '' | 'purchase' | 'refinance';
/** How the case type is saved on the loan (the lead keeps the short value). Same as backend utils/tractorLoan.js. */
export const TRACTOR_LOAN_CASE_LABEL: Record<TractorCaseType, string> = {
  tractor_new: 'Tractor-New Purchase',
  tractor_used: 'Tractor-Used Purchase',
  tractor_refinance: 'Tractor-Refinance',
  tractor_bt: 'Tractor-BT/Top Up',
};
export const CASE_TITLE: Record<TractorCaseType, string> = {
  tractor_new: 'New tractor purchase',
  tractor_used: 'Used tractor purchase',
  tractor_refinance: 'Refinance (loan-free tractor)',
  tractor_bt: 'Balance transfer',
};

/** 'tractor_new', 'Tractor-Refinance'... (the same rule as the backend's isTractorCase). */
export function isTractorCase(caseType: unknown): boolean {
  const words = String(caseType ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return /^tractor( |$)/.test(words) && words !== 'tractor';
}
/** A saved case type back to the short value. */
export function tractorCaseTypeOf(caseType: unknown): TractorCaseType | '' {
  const words = String(caseType ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  if (!isTractorCase(caseType)) return '';
  if (/\bbt\b|top ?up/.test(words)) return 'tractor_bt';
  if (/refin/.test(words)) return 'tractor_refinance';
  return /\bnew\b/.test(words) ? 'tractor_new' : 'tractor_used';
}

// ---------- Customer classification: three independent questions ----------

export type Ownership = 'FIRST_TIME' | 'CURRENT' | 'PREVIOUS';
export const OWNERSHIP: { value: Ownership; label: string; plain: string }[] = [
  { value: 'FIRST_TIME', label: 'First-time buyer', plain: 'No, first tractor' },
  { value: 'CURRENT', label: 'Existing tractor owner', plain: 'Yes, has one now' },
  { value: 'PREVIOUS', label: 'Previously owned a tractor', plain: 'Had one earlier, not now' },
];

export type Usage = 'AGRICULTURAL' | 'COMMERCIAL' | 'MIXED';
export const USAGES: { value: Usage; label: string; hint: string }[] = [
  { value: 'AGRICULTURAL', label: 'Farm work', hint: 'Own or family farming' },
  { value: 'COMMERCIAL', label: 'Commercial work', hint: 'Haulage, rent, business, contracts' },
  { value: 'MIXED', label: 'Both', hint: 'Farming and commercial work' },
];

export type ProfileId = 'FARMER' | 'AGRI_CONTRACTOR' | 'COMMERCIAL_OPERATOR' | 'BUSINESS_OWNER' | 'DRIVER' | 'RENTAL_OWNER' | 'NEW_ENTREPRENEUR';
export type TractorProfile = {
  id: ProfileId; label: string; plain: string; hint: string;
  /** Ownership answers this profile fits. */
  stages: Ownership[];
  defaultUsage?: Usage;
  defaultBusinessType?: string;
  /** Asks the years in this work. */
  experience?: boolean;
  /** Must pick a business type and a use. */
  business?: boolean;
};
export const PROFILES: TractorProfile[] = [
  { id: 'FARMER', label: 'Farmer', plain: 'Farmer', hint: 'Farms own, family or leased land', stages: ['FIRST_TIME', 'CURRENT', 'PREVIOUS'], defaultUsage: 'AGRICULTURAL', defaultBusinessType: 'AGRICULTURE' },
  { id: 'AGRI_CONTRACTOR', label: 'Custom-hiring contractor', plain: 'Does farm work for others', hint: 'Ploughing, harvesting... on rent', stages: ['FIRST_TIME', 'CURRENT', 'PREVIOUS'], defaultUsage: 'MIXED', defaultBusinessType: 'AGRI_CUSTOM_HIRING', experience: true },
  { id: 'COMMERCIAL_OPERATOR', label: 'Tractor-trolley operator', plain: 'Carries goods for others', hint: 'Haulage with a trolley', stages: ['FIRST_TIME', 'CURRENT', 'PREVIOUS'], defaultUsage: 'COMMERCIAL', defaultBusinessType: 'TRANSPORT_HAULAGE', experience: true, business: true },
  { id: 'BUSINESS_OWNER', label: 'Business owner', plain: 'Own business', hint: 'Brick kiln, building material, factory... uses it for own work', stages: ['FIRST_TIME', 'CURRENT', 'PREVIOUS'], defaultUsage: 'COMMERCIAL', experience: true, business: true },
  { id: 'RENTAL_OWNER', label: 'Tractor rental business', plain: 'Gives tractors on rent', hint: 'Tractor, trolley or implements on rent', stages: ['FIRST_TIME', 'CURRENT', 'PREVIOUS'], defaultUsage: 'COMMERCIAL', defaultBusinessType: 'EQUIPMENT_RENTAL', experience: true, business: true },
  { id: 'DRIVER', label: 'Tractor driver', plain: 'Drives tractors for others', hint: 'Now buying a first tractor', stages: ['FIRST_TIME', 'PREVIOUS'], experience: true },
  { id: 'NEW_ENTREPRENEUR', label: 'New entrepreneur', plain: 'New to this work', hint: 'No tractor experience yet', stages: ['FIRST_TIME'] },
];
export const profileOf = (id: string) => PROFILES.find(p => p.id === id);

/** Refinance and balance transfer are on a tractor the customer owns now. */
export const ownershipFor = (purpose: Purpose) => OWNERSHIP.filter(o => purpose !== 'refinance' || o.value === 'CURRENT');
export const profilesFor = (ownership: string) => PROFILES.filter(p => p.stages.includes(ownership as Ownership));

/** FTU / FTB / existing owner / re-entry, derived by the system: never asked. */
export function classification(f: Pick<TractorForm, 'ownership' | 'profile' | 'usage'>): { code: 'FTU' | 'FTB' | 'EXISTING_OWNER' | 'REENTRY' | ''; text: string } {
  const own = OWNERSHIP.find(o => o.value === f.ownership), profile = profileOf(f.profile), usage = USAGES.find(u => u.value === f.usage);
  if (!own || !profile || !usage) return { code: '', text: '' };
  const code = f.ownership === 'CURRENT' ? 'EXISTING_OWNER' : f.ownership === 'PREVIOUS' ? 'REENTRY' : f.profile === 'NEW_ENTREPRENEUR' ? 'FTU' : 'FTB';
  return { code, text: `${own.label} \u2014 ${profile.label} \u2014 ${usage.label}` };
}

// ---------- Business type and tractor use ----------

export type UseOption = { usage_id: string; label: string; coverage_review: boolean; description_required: boolean };
export type BusinessType = { business_type_id: string; label: string; default_usage: Usage; usages: UseOption[] };
export const USAGE_MASTER_VERSION: string = master.version;
export const BUSINESS_TYPES = master.business_types as BusinessType[];
export const businessType = (id: string) => BUSINESS_TYPES.find(b => b.business_type_id === id);
export const tractorUseOf = (businessTypeId: string, useId: string) => businessType(businessTypeId)?.usages.find(u => u.usage_id === useId);

// ---------- Land, income and repayment ----------

export type LandOwnership = '' | 'OWNED' | 'JOINT' | 'LEASED' | 'NONE';
export const LAND_OWNERSHIP: { value: Exclude<LandOwnership, ''>; label: string }[] = [
  { value: 'OWNED', label: 'Own land' }, { value: 'JOINT', label: 'Family / joint land' }, { value: 'LEASED', label: 'Leased land' }, { value: 'NONE', label: 'No land' },
];
export const IRRIGATION = [{ value: 'Yes', label: 'Irrigated' }, { value: 'Partly', label: 'Partly' }, { value: 'No', label: 'Rain-fed' }];
export type Frequency = '' | 'MONTHLY' | 'QUARTERLY' | 'HALF_YEARLY';
export const FREQUENCIES: { value: Exclude<Frequency, ''>; label: string; hint: string; perYear: number }[] = [
  { value: 'MONTHLY', label: 'Monthly', hint: '12 instalments a year: regular monthly income', perYear: 12 },
  { value: 'QUARTERLY', label: 'Quarterly', hint: '4 a year: seasonal or contract income', perYear: 4 },
  { value: 'HALF_YEARLY', label: 'Half-yearly', hint: '2 a year: income at Rabi and Kharif harvest', perYear: 2 },
];
export const SEASONS = ['Rabi (March-April)', 'Kharif (October-November)', 'Zaid (June)'];
/** The instalment plan that usually suits the income (a suggestion only: the customer and the lender decide). */
export const suggestedFrequency = (usage: string): Exclude<Frequency, ''> | '' => (usage === 'AGRICULTURAL' ? 'HALF_YEARLY' : usage === 'MIXED' ? 'QUARTERLY' : usage === 'COMMERCIAL' ? 'MONTHLY' : '');
export const needsLand = (usage: string) => usage === 'AGRICULTURAL' || usage === 'MIXED';
export const IMPLEMENTS = ['Trolley', 'Cultivator', 'Rotavator', 'Plough', 'Harrow', 'Seed drill', 'Thresher', 'Loader / backhoe', 'Water tanker'];

// ---------- The form ----------

export type Person = {
  mobile: string; pan: string; name: string; dob: string;
  residence: '' | 'Owned' | 'Rented';
  email: string; address: string; landmark: string; city: string; state: string; pincode: string; years_at_residence: string;
};
export type Guarantor = Person & { relationship: string; occupation: string; monthly_income: string };

export type TractorForm = {
  purpose: Purpose;
  purchase_kind: '' | 'new' | 'used';
  /** Refinance only: a loan still runs on the tractor (balance transfer). */
  running_loan: '' | 'Yes' | 'No';
  top_up: '' | 'Yes' | 'No';
  vehicle_number: string;
  ownership: '' | Ownership;
  profile: string;
  usage: '' | Usage;
  applicant: Person;
  has_guarantor: '' | 'Yes' | 'No';
  guarantor: Guarantor;
  // Tractor
  make: string; model: string; hp: string; dealer: string; engine_hours: string; implements: string[];
  manual_value: string; linked_loan: string; no_loan_reason: string;
  // Work and land
  business_type_id: string; use_id: string; other_use_text: string; experience_years: string; occupation: string;
  annual_agri_income: string; monthly_income: string;
  land_ownership: LandOwnership; land_acres: string; irrigated: string;
  // Repayment and money
  frequency: Frequency; seasons: string[];
  primary_bank: string; itr_available: '' | 'Yes' | 'No'; itr_income: string;
  deal_amount: string; margin_amount: string; requested_amount: string; top_up_amount: string;
};

const EMPTY_PERSON: Person = { mobile: '', pan: '', name: '', dob: '', residence: '', email: '', address: '', landmark: '', city: '', state: '', pincode: '', years_at_residence: '' };
export const EMPTY_FORM: TractorForm = {
  purpose: '', purchase_kind: '', running_loan: '', top_up: '', vehicle_number: '', ownership: '', profile: '', usage: '',
  applicant: EMPTY_PERSON, has_guarantor: '', guarantor: { ...EMPTY_PERSON, relationship: '', occupation: '', monthly_income: '' },
  make: '', model: '', hp: '', dealer: '', engine_hours: '', implements: [], manual_value: '', linked_loan: '', no_loan_reason: '',
  business_type_id: '', use_id: '', other_use_text: '', experience_years: '', occupation: '', annual_agri_income: '', monthly_income: '',
  land_ownership: '', land_acres: '', irrigated: '', frequency: '', seasons: [], primary_bank: '', itr_available: '', itr_income: '',
  deal_amount: '', margin_amount: '', requested_amount: '', top_up_amount: '',
};

/** The case type the answers add up to, or '' while they are not complete. */
export function caseTypeOf(f: Pick<TractorForm, 'purpose' | 'purchase_kind' | 'running_loan'>): TractorCaseType | '' {
  if (f.purpose === 'purchase') return f.purchase_kind === 'new' ? 'tractor_new' : f.purchase_kind === 'used' ? 'tractor_used' : '';
  if (f.purpose === 'refinance') return f.running_loan === 'Yes' ? 'tractor_bt' : f.running_loan === 'No' ? 'tractor_refinance' : '';
  return '';
}
/** A new tractor has no registration yet; every other case has an RC. */
export const hasRc = (f: Pick<TractorForm, 'purpose' | 'purchase_kind'>) => f.purpose === 'refinance' || f.purchase_kind === 'used';
export const isPurchase = (f: Pick<TractorForm, 'purpose'>) => f.purpose === 'purchase';

/** Opens the form for a saved case type. */
export function formForCase(caseType: TractorCaseType | ''): Partial<TractorForm> {
  if (caseType === 'tractor_new') return { purpose: 'purchase', purchase_kind: 'new' };
  if (caseType === 'tractor_used') return { purpose: 'purchase', purchase_kind: 'used' };
  if (caseType === 'tractor_refinance') return { purpose: 'refinance', running_loan: 'No' };
  if (caseType === 'tractor_bt') return { purpose: 'refinance', running_loan: 'Yes' };
  return {};
}

/** Applies a change and clears what no longer belongs to it, so no stale answer is sent. */
export function changeForm(form: TractorForm, patch: Partial<TractorForm>): TractorForm {
  const next: TractorForm = { ...form, ...patch };
  if (next.purpose !== 'purchase') next.purchase_kind = '';
  if (next.purpose !== 'refinance') { next.running_loan = ''; next.top_up = ''; }
  if (next.running_loan !== 'Yes') next.top_up = '';
  if (next.top_up !== 'Yes') next.top_up_amount = '';
  // Refinance has one possible ownership answer, so it is not asked.
  const stages = ownershipFor(next.purpose);
  if (stages.length === 1) next.ownership = stages[0].value;
  else if (ownershipFor(form.purpose).length === 1 && patch.purpose && !patch.ownership) next.ownership = '';
  if (next.ownership && !stages.some(s => s.value === next.ownership)) next.ownership = '';
  if (!profilesFor(next.ownership).some(p => p.id === next.profile)) next.profile = '';
  if (next.profile !== form.profile) {
    const p = profileOf(next.profile);
    next.usage = p?.defaultUsage || '';
    next.business_type_id = p?.defaultBusinessType || '';
    next.experience_years = ''; next.occupation = '';
  }
  if (next.usage !== form.usage && !patch.frequency) next.frequency = suggestedFrequency(next.usage);
  if (!needsLand(next.usage)) { next.land_ownership = ''; next.land_acres = ''; next.irrigated = ''; }
  if (next.land_ownership === 'NONE' || !next.land_ownership) { next.land_acres = ''; next.irrigated = ''; }
  if (next.usage === 'COMMERCIAL') next.annual_agri_income = '';
  if (next.usage === 'AGRICULTURAL') next.monthly_income = next.profile === 'NEW_ENTREPRENEUR' ? next.monthly_income : '';
  if (next.frequency === 'MONTHLY' || !next.frequency) next.seasons = [];
  // A use only counts inside its own business type (ids are unique across types).
  if (!tractorUseOf(next.business_type_id, next.use_id)) next.use_id = '';
  if (!tractorUseOf(next.business_type_id, next.use_id)?.description_required) next.other_use_text = '';
  if (next.itr_available !== 'Yes') next.itr_income = '';
  if (next.has_guarantor !== 'Yes') next.guarantor = { ...EMPTY_FORM.guarantor };
  // A new tractor has no RC: its number and what came from it go.
  if (!hasRc(next)) { next.vehicle_number = ''; next.engine_hours = ''; next.linked_loan = ''; next.no_loan_reason = ''; }
  else if (next.vehicle_number !== form.vehicle_number) { next.make = ''; next.model = ''; next.hp = ''; next.manual_value = ''; next.linked_loan = ''; next.no_loan_reason = ''; }
  if (next.applicant.pan !== form.applicant.pan || next.applicant.mobile !== form.applicant.mobile) { next.linked_loan = ''; next.no_loan_reason = ''; }
  if (!isPurchase(next)) { next.deal_amount = ''; next.margin_amount = ''; next.dealer = ''; }
  if (isPurchase(next)) { next.requested_amount = ''; next.linked_loan = ''; next.no_loan_reason = ''; }
  if (next.purchase_kind === 'new') next.manual_value = '';
  return next;
}

// ---------- Checks ----------

export const isMobile = (v: string) => /^[6-9]\d{9}$/.test(v);
export const isPan = (v: string) => /^[A-Z]{5}\d{4}[A-Z]$/.test(v);
// The fourth letter P: an individual. Company financing is outside V1.
export const isIndividualPan = (v: string) => isPan(v) && v[3] === 'P';
export const isVehicleNumber = (v: string) => /^([A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}|\d{2}BH\d{4}[A-Z]{1,2})$/.test(v);
const amount = (v: string) => (v.trim() === '' ? NaN : Number(v));
const same = (v: string) => v.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export type Errors = Record<string, string>;

export function step1Errors(f: TractorForm): Errors {
  const e: Errors = {};
  if (!f.purpose) e.purpose = 'Choose Purchase or Refinance';
  else if (f.purpose === 'purchase' && !f.purchase_kind) e.purchase_kind = 'Choose new or used tractor';
  else if (f.purpose === 'refinance' && !f.running_loan) e.running_loan = 'Choose Yes or No';
  else if (f.running_loan === 'Yes' && !f.top_up) e.top_up = 'Choose Yes or No';
  if (hasRc(f) && !isVehicleNumber(f.vehicle_number)) e.vehicle_number = 'Enter a valid tractor number';
  const p = f.applicant;
  if (!isMobile(p.mobile)) e['applicant.mobile'] = 'Enter a valid 10-digit mobile number';
  if (!isPan(p.pan)) e['applicant.pan'] = 'Enter a valid PAN';
  else if (!isIndividualPan(p.pan)) e['applicant.pan'] = 'Only an individual PAN is allowed (4th letter P)';
  else if (!p.name) e['applicant.pan'] = 'Verify this PAN to get the name';
  if (!p.residence) e['applicant.residence'] = 'Choose Owned or Rented';
  if (!f.ownership) e.ownership = 'Choose the tractor ownership';
  if (!f.profile) e.profile = 'Choose the customer\u2019s work';
  if (!f.usage) e.usage = 'Choose how the tractor will be used';
  if (!f.has_guarantor) e.has_guarantor = 'Choose Yes or No';
  if (f.has_guarantor === 'Yes') {
    const g = f.guarantor;
    if (!isMobile(g.mobile)) e['guarantor.mobile'] = 'Enter a valid 10-digit mobile number';
    else if (g.mobile === p.mobile) e['guarantor.mobile'] = 'Guarantor needs their own mobile number';
    if (!isPan(g.pan)) e['guarantor.pan'] = 'Enter a valid PAN';
    else if (!isIndividualPan(g.pan)) e['guarantor.pan'] = 'Only an individual PAN is allowed (4th letter P)';
    else if (g.pan === p.pan) e['guarantor.pan'] = 'Guarantor must be a different person';
    else if (!g.name) e['guarantor.pan'] = 'Verify this PAN to get the name';
    if (!g.relationship) e['guarantor.relationship'] = 'Choose the relationship';
    if (!g.residence) e['guarantor.residence'] = 'Choose Owned or Rented';
  }
  return e;
}

export type TractorFacts = { hasRcModel: boolean; financed: boolean; loanCandidates: number };

export function step2Errors(f: TractorForm, x: TractorFacts): Errors {
  const e: Errors = {};
  const people = f.has_guarantor === 'Yes' ? (['applicant', 'guarantor'] as const) : (['applicant'] as const);
  for (const who of people) {
    const p = f[who];
    // Many farmers have no email: it is checked only when given.
    if (p.email.trim() && !/^\S+@\S+\.\S+$/.test(p.email.trim())) e[`${who}.email`] = 'Enter a valid email';
    if (p.address.trim().length < 8) e[`${who}.address`] = 'Enter the full address, with village or ward';
    if (!p.city.trim()) e[`${who}.city`] = 'Enter the district or city';
    if (!p.state) e[`${who}.state`] = 'Choose the state';
    if (!/^[1-9]\d{5}$/.test(p.pincode)) e[`${who}.pincode`] = 'Enter a 6-digit pincode';
  }
  if (!(amount(f.applicant.years_at_residence) >= 0 && amount(f.applicant.years_at_residence) <= 99)) e['applicant.years_at_residence'] = 'Enter the years at this address';
  if (!x.hasRcModel && !f.make.trim()) e.make = 'Enter the tractor make';
  if (!x.hasRcModel && !f.model.trim()) e.model = 'Enter the model';
  const hp = amount(f.hp);
  if (!(hp >= 10 && hp <= 150)) e.hp = 'Enter the HP (10 to 150)';
  if (f.engine_hours && !(amount(f.engine_hours) >= 0)) e.engine_hours = 'Enter a valid number';
  if (f.manual_value && !(amount(f.manual_value) > 0)) e.manual_value = 'Enter a valid amount';
  if (f.running_loan === 'Yes' && !f.linked_loan && !f.no_loan_reason.trim()) e.linked_loan = x.loanCandidates ? 'Choose the running loan, or say why none matches' : 'Say why the running loan is not in the report';
  return e;
}

export function step3Errors(f: TractorForm): Errors {
  const e: Errors = {};
  const profile = profileOf(f.profile);
  if (profile?.experience && !(amount(f.experience_years) >= 0 && amount(f.experience_years) <= 70)) e.experience_years = 'Enter the years in this work';
  if (f.profile === 'NEW_ENTREPRENEUR' && !f.occupation.trim()) e.occupation = 'Enter what they do now';
  if (needsLand(f.usage)) {
    if (!f.land_ownership) e.land_ownership = 'Choose the land the customer farms';
    else if (f.land_ownership !== 'NONE' && !(amount(f.land_acres) > 0)) e.land_acres = 'Enter the land in acres';
    if (!(amount(f.annual_agri_income) > 0)) e.annual_agri_income = 'Enter the yearly income from farm work';
  }
  if ((f.usage === 'COMMERCIAL' || f.usage === 'MIXED' || f.profile === 'NEW_ENTREPRENEUR') && !(amount(f.monthly_income) > 0)) e.monthly_income = 'Enter the monthly income';
  if ((profile?.business || f.usage !== 'AGRICULTURAL') && f.usage && !f.business_type_id) e.business_type_id = 'Choose the work the tractor does';
  if (f.business_type_id && (profile?.business || f.usage !== 'AGRICULTURAL') && !tractorUseOf(f.business_type_id, f.use_id)) e.use_id = 'Choose the use';
  if (tractorUseOf(f.business_type_id, f.use_id)?.description_required && f.other_use_text.trim().length < 3) e.other_use_text = 'Describe the actual use';
  if (!f.frequency) e.frequency = 'Choose how often the customer will pay';
  if (!f.primary_bank.trim()) e.primary_bank = 'Enter the customer\u2019s main bank';
  if (!f.itr_available) e.itr_available = 'Choose Yes or No';
  if (f.itr_available === 'Yes' && !(amount(f.itr_income) > 0)) e.itr_income = 'Enter the yearly income as per ITR';
  if (f.has_guarantor === 'Yes') {
    if (!f.guarantor.occupation.trim()) e['guarantor.occupation'] = 'Enter the guarantor\u2019s work';
    if (!(amount(f.guarantor.monthly_income) >= 0)) e['guarantor.monthly_income'] = 'Enter the monthly income (0 if none)';
  }
  if (isPurchase(f)) {
    const deal = amount(f.deal_amount), margin = amount(f.margin_amount);
    if (!(deal > 0)) e.deal_amount = f.purchase_kind === 'new' ? 'Enter the price on the dealer quotation' : 'Enter the price agreed with the seller';
    if (!(margin >= 0)) e.margin_amount = 'Enter the margin money (0 if none)';
    else if (margin > deal) e.margin_amount = 'Margin money cannot be more than the price';
  } else if (f.requested_amount && !(amount(f.requested_amount) > 0)) e.requested_amount = 'Enter a valid amount';
  if (f.top_up === 'Yes' && !(amount(f.top_up_amount) > 0)) e.top_up_amount = 'Enter the extra amount needed';
  return e;
}

/** Price, margin and loan. The LTV stays empty (pending) without a value; the price never stands in for it on a used tractor. */
export function purchaseMath(f: Pick<TractorForm, 'deal_amount' | 'margin_amount' | 'purchase_kind'>, valuation: number | null) {
  const deal = amount(f.deal_amount), margin = amount(f.margin_amount);
  if (!(deal > 0) || !(margin >= 0) || margin > deal) return null;
  const loan = deal - margin;
  // A new tractor's value is its quotation price.
  const value = f.purchase_kind === 'new' ? deal : valuation;
  return { deal, margin, loan, marginPct: (margin / deal) * 100, fundingPct: (loan / deal) * 100, ltv: value && value > 0 ? (loan / value) * 100 : null };
}
export function requestedAmount(f: TractorForm): number | null {
  if (isPurchase(f)) return purchaseMath(f, null)?.loan ?? null;
  const base = amount(f.requested_amount) > 0 ? amount(f.requested_amount) : 0;
  const extra = f.top_up === 'Yes' && amount(f.top_up_amount) > 0 ? amount(f.top_up_amount) : 0;
  return base + extra > 0 ? base + extra : null;
}
/** Monthly income for the lender's view: farm income spread over the year, plus commercial income. Never a FOIR. */
export function monthlyIncomeOf(f: TractorForm): number | null {
  const farm = amount(f.annual_agri_income) > 0 ? amount(f.annual_agri_income) / 12 : 0;
  const other = amount(f.monthly_income) > 0 ? amount(f.monthly_income) : 0;
  return farm + other > 0 ? Math.round(farm + other) : null;
}
/** Instalments a year of the chosen plan: a quarterly instalment is never read as a monthly EMI. */
export const instalmentsPerYear = (frequency: string) => FREQUENCIES.find(x => x.value === frequency)?.perYear ?? null;

/** Everything a lender's offer depends on. When it changes, the picked lender is dropped. */
export const offerKey = (f: TractorForm, valuation: number | null, score: unknown) => JSON.stringify([
  caseTypeOf(f), f.vehicle_number, f.ownership, f.profile, f.usage, f.applicant.pan, f.applicant.mobile, f.applicant.pincode, f.applicant.state, f.applicant.address,
  f.has_guarantor, f.guarantor.pan, f.hp, f.make, f.model, f.land_ownership, f.land_acres, f.annual_agri_income, f.monthly_income, f.business_type_id, f.use_id,
  f.frequency, f.deal_amount, f.margin_amount, f.requested_amount, f.top_up_amount, f.linked_loan, valuation, score,
]);

// ---------- Tractor (RC) ----------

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
const rcType = (rc: Rc) => [rcText(rc, 'vehicle_category'), rcText(rc, 'vehicle_category_description'), rcText(rc, 'vehicle_class', 'vehicle_class_desc'), rcText(rc, 'body_type')].join(' ').toUpperCase();

/** "stop": the case cannot go on. "review": it goes on, marked for our team. */
export type RcCheck = { level: 'ok' | 'review' | 'stop'; message: string; registration?: 'agricultural' | 'commercial' };
export function tractorRcCheck(rc: Rc): RcCheck {
  if (!rc) return { level: 'review', message: 'RC details are not verified yet.' };
  const blacklist = rcText(rc, 'blacklist_status').toUpperCase();
  const status = rcText(rc, 'rc_status').toUpperCase();
  if (/SCRAP/.test(`${blacklist} ${status}`)) return { level: 'stop', message: 'This tractor is scrapped.' };
  if (blacklist && !/^(NO|FALSE|NOT BLACKLISTED)$/.test(blacklist)) return { level: 'stop', message: 'This tractor is blacklisted.' };
  if (/CANCEL|DE-?REGISTER/.test(status)) return { level: 'stop', message: 'The RC of this tractor is cancelled.' };
  const type = rcType(rc);
  if (!/TRACTOR/.test(type)) {
    if (/TRAILER|TROLLEY/.test(type)) return { level: 'review', message: 'This RC looks like a trolley or trailer. The tractor\u2019s own RC is needed.' };
    if (/MOTOR ?CYCLE|SCOOTER|MOPED|MCWG|MOTOR ?CAR|SALOON|HATCH ?BACK|\bLMV\b|GOODS|TRUCK|BUS/.test(type)) return { level: 'stop', message: 'This is not a tractor. Check the number.' };
    return { level: 'review', message: 'The RC does not say it is a tractor. It must be checked.' };
  }
  const registration = /COMMERCIAL|TRANSPORT/.test(type) ? 'commercial' : 'agricultural';
  if (status && status !== 'ACTIVE' && status !== 'NOC ISSUED') return { level: 'review', message: `RC status is ${status}. It must be checked.`, registration };
  return { level: 'ok', message: registration === 'commercial' ? 'Tractor, commercial registration, RC active' : 'Tractor, agricultural registration, RC active', registration };
}

/** Age of the tractor in years from the RC's manufacturing or registration date. */
export function tractorAge(rc: Rc, today = new Date()): number | null {
  const made = rcText(rc, 'manufacturing_date_formatted', 'manufacturing_date', 'manufacture_date', 'maker_year', 'registration_date');
  const year = Number(made.match(/(19|20)\d{2}/)?.[0]);
  return year ? today.getFullYear() - year : null;
}

const PAPERS: [string, string[]][] = [['Insurance', ['insurance_upto', 'insurance_valid_upto']], ['Fitness certificate', ['fit_up_to', 'fitness_upto']], ['Road tax', ['tax_upto', 'tax_paid_upto']]];
/** Papers that have run out. None of it stops the case. */
export function rcAlerts(rc: Rc, today = new Date()): string[] {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return PAPERS.flatMap(([name, keys]) => {
    const until = parseDate(rcText(rc, ...keys));
    return until && until < start ? [`${name} expired on ${until.toLocaleDateString('en-GB')}.`] : [];
  });
}

// ---------- Bureau ----------

export type Payment = { month: number; year: number; days_past_due: number };
export type Account = {
  account_number?: string; account_type?: string; subscriber_name?: string; account_status?: string; open_date?: string; close_date?: string;
  sanctioned_amount?: number; current_balance?: number; emi_amount?: number; amount_overdue?: number; settlement_amount?: number; payment_history?: Payment[];
  repayment_frequency?: string;
};
export const isClosed = (a: Account) => /CLOSED/i.test(a.account_status || '');
export const isTractorAccount = (a: Account) => /TRACTOR/i.test(a.account_type || '');
export const isAgriAccount = (a: Account) => /KISAN|KCC|AGRI|CROP|FARM/i.test(a.account_type || '');
const isVehicleAccount = (a: Account) => isTractorAccount(a) || /AUTO|VEHICLE|USED CAR|COMMERCIAL EQUIP|CONSTRUCTION EQUIP/i.test(a.account_type || '');
export const isAdverse = (a: Account) => /SETTLED|WRITTEN|WRITE|SUIT|WILFUL|DEFAULT|REPOSSESS|LOSS|DOUBTFUL|SUB-?STANDARD/i.test(a.account_status || '') || Number(a.settlement_amount) > 0;

/** Reads dd-mm-yyyy, dd/mm/yyyy and yyyy-mm-dd. */
export function parseDate(value: unknown): Date | null {
  const text = String(value ?? '').trim();
  const dmy = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  const date = dmy ? new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])) : text ? new Date(text) : null;
  return date && !isNaN(date.getTime()) ? date : null;
}

/**
 * Repayment track of these accounts over the last `months` months, frequency-aware: a quarterly or half-yearly
 * loan is reported only in the months an instalment fell due, so only reported months count, never empty ones.
 */
export function repaymentTrack(accounts: Account[], months: number, today = new Date()): { reported: number; late: number; maxDpd: number | null } {
  const now = today.getFullYear() * 12 + today.getMonth();
  const seen = accounts.flatMap(a => a.payment_history || []).filter(h => {
    const ago = now - (h.year * 12 + h.month - 1);
    return ago >= 0 && ago < months;
  });
  const dpd = seen.map(h => Number(h.days_past_due) || 0);
  return { reported: seen.length, late: dpd.filter(d => d > 0).length, maxDpd: seen.length ? Math.max(...dpd) : null };
}

/** The report in plain words. Facts only: no lender rule is applied. */
export function reportSummary(accounts: Account[], today = new Date()): { tone: 'ok' | 'info' | 'warn'; text: string }[] {
  const track = repaymentTrack(accounts, 12, today), adverse = accounts.filter(isAdverse).length;
  const overdue = accounts.reduce((sum, a) => sum + (Number(a.amount_overdue) || 0), 0);
  const money = (n: number) => `\u20B9${Math.round(n).toLocaleString('en-IN')}`;
  return [
    track.maxDpd == null ? { tone: 'info', text: 'No instalment was reported in the last 12 months.' }
      : track.maxDpd === 0 ? { tone: 'ok', text: `No late payment in the last 12 months (${track.reported} instalments reported).` }
        : { tone: 'warn', text: `Paid up to ${track.maxDpd} days late in the last 12 months (${track.late} of ${track.reported} reported instalments late). Ask what happened.` },
    ...(overdue > 0 ? [{ tone: 'warn' as const, text: `${money(overdue)} is overdue. If it is already paid, ask for the receipt.` }] : []),
    ...(adverse ? [{ tone: 'warn' as const, text: `${adverse} account${adverse > 1 ? 's were' : ' was'} settled, written off or in default. Ask for the lender\u2019s closing letter (NOC).` }] : []),
  ];
}

const LENDER_NOISE = new Set(['bank', 'ltd', 'limited', 'finance', 'financial', 'services', 'company', 'co', 'pvt', 'private', 'the', 'india', 'and', 'of', 'nbfc', 'corporation', 'fin', 'small', 'investment']);
const lenderWords = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 1 && !LENDER_NOISE.has(w));
export const sameLender = (a: string, b: string) => { const words = lenderWords(b); return lenderWords(a).some(w => words.includes(w)); };

/** Running loans in the applicant's report that may be on this tractor: tractor loans first, then the RC's financier. */
export function loanCandidates(accounts: Account[], financier: string): { account: Account; matches: boolean }[] {
  return accounts
    .filter(a => isVehicleAccount(a) && !isClosed(a) && a.account_number)
    .map(account => ({ account, matches: !!financier && sameLender(account.subscriber_name || '', financier) }))
    .sort((x, y) => Number(y.matches) - Number(x.matches) || Number(isTractorAccount(y.account)) - Number(isTractorAccount(x.account)));
}

export const ownerMatches = (name: string, rc: Rc): boolean | null => {
  const owner = rcText(rc, 'owner_name');
  return name && owner ? checkNameMatch(name, owner) : null;
};

// ---------- What our team must review ----------

export function reviewReasons(f: TractorForm, x: { rc: Rc; rcSkipped: boolean; valuation: number | null; valueSource: string; financed: boolean; report: string; lenderPending: boolean }): string[] {
  const out: string[] = [];
  if (hasRc(f)) {
    const check = tractorRcCheck(x.rc);
    if (check.level !== 'ok') out.push(check.message);
    if (check.registration === 'agricultural' && (f.usage === 'COMMERCIAL' || f.usage === 'MIXED')) out.push('Registered as an agricultural tractor but used for commercial work: the registration must be checked.');
    if (x.rc?.source === 'ocr_fallback') out.push('RC details were read from the uploaded photo.');
    if (x.rcSkipped && !x.rc) out.push('RC details could not be fetched.');
    out.push(...rcAlerts(x.rc));
    if (!x.valuation) out.push('Tractor value is pending.');
    else if (x.valueSource === 'manual') out.push('Tractor value was entered by hand.');
    if (f.purchase_kind === 'used' && ownerMatches(f.applicant.name, x.rc)) out.push('Purchase case, but the RC is already in the customer\u2019s name.');
    if (f.purchase_kind === 'used' && x.financed) out.push('The seller has a running loan on this tractor: NOC needed.');
    if (f.purpose === 'refinance' && ownerMatches(f.applicant.name, x.rc) === false) out.push('The customer\u2019s name does not match the RC owner.');
    if (f.running_loan === 'Yes' && !f.linked_loan) out.push('Balance transfer, but no running loan was linked from the report.');
    if (f.running_loan === 'No' && x.financed) out.push('The customer says there is no loan, but the RC shows a financier.');
  }
  const use = tractorUseOf(f.business_type_id, f.use_id);
  if (use?.coverage_review) out.push(`Tractor use "${use.label}": lenders must confirm they fund it.`);
  if (f.frequency === 'HALF_YEARLY' && f.usage === 'COMMERCIAL') out.push('Half-yearly instalments are usually for farm income: the lender must agree for commercial use.');
  if (f.land_ownership === 'LEASED') out.push('Leased land: only some lenders accept it. Lease proof is needed.');
  if (f.land_ownership === 'NONE' && needsLand(f.usage)) out.push('Farm use without own or leased land: how the customer earns must be checked.');
  if (f.applicant.residence === 'Rented' && f.has_guarantor !== 'Yes') out.push('The customer lives in a rented house and there is no guarantor: the lender may ask for one.');
  if (x.report === 'nohit') out.push('The customer has no credit history (no-hit).');
  else if (x.report !== 'done') out.push('Customer credit report is not available.');
  if (x.lenderPending) out.push('No lender has Tractor Loan set up for this area yet: Loan Operations choose the lender.');
  return out;
}

// ---------- Documents ----------

export type TractorDoc = { type: string; label: string; section: 'Customer' | 'Guarantor' | 'Tractor' | 'Land and income'; required: boolean; help?: string };

/** The checklist for this case: only what the workflow makes mandatory is required; land and income proof vary by lender. */
export function tractorDocuments(f: TractorForm, x: { financed: boolean }): TractorDoc[] {
  const doc = (section: TractorDoc['section'], type: string, label: string, required = false, help?: string): TractorDoc => ({ type, label, section, required, help });
  const docs = [
    doc('Customer', 'pan_card', 'PAN card', true),
    doc('Customer', 'aadhar_front', 'Aadhaar front', true),
    doc('Customer', 'aadhar_back', 'Aadhaar back', true),
    doc('Customer', 'customer_photo', 'Photo'),
    doc('Customer', 'light_bill', 'Residence proof', false, 'Electricity bill or property paper'),
  ];
  if (f.has_guarantor === 'Yes') docs.push(doc('Guarantor', 'guarantor_pan_card', 'PAN card', true), doc('Guarantor', 'guarantor_aadhar_front', 'Aadhaar front', true), doc('Guarantor', 'guarantor_aadhar_back', 'Aadhaar back', true));
  if (f.purchase_kind === 'new') docs.push(doc('Tractor', 'dealer_quotation', 'Dealer quotation', true, 'With the on-road price'));
  if (hasRc(f)) docs.push(doc('Tractor', 'rc_front', 'RC front', true), doc('Tractor', 'rc_back', 'RC back', true), doc('Tractor', 'insurance', 'Insurance'));
  if (f.purchase_kind === 'used') docs.push(doc('Tractor', 'sale_purchase_agreement', 'Sale purchase agreement', true, 'Signed by the buyer and the seller'));
  if (f.running_loan === 'Yes' || (f.purpose === 'refinance' && x.financed)) docs.push(doc('Tractor', 'loan_statement', 'Loan statement / repayment schedule'), doc('Tractor', 'foreclosure_statement', 'Foreclosure letter', false, 'Amount that closes the present loan'));
  if (f.land_ownership === 'OWNED' || f.land_ownership === 'JOINT') docs.push(doc('Land and income', 'land_record', 'Land record', false, 'Jamabandi, Khasra or Khatauni'));
  if (f.land_ownership === 'LEASED') docs.push(doc('Land and income', 'lease_agreement', 'Lease agreement', false, 'Or other cultivation proof'));
  if (needsLand(f.usage)) docs.push(doc('Land and income', 'crop_sale_receipts', 'Crop sale / mandi receipts'));
  if (f.usage === 'COMMERCIAL' || f.usage === 'MIXED') docs.push(doc('Land and income', 'work_order', 'Work orders / contracts'), doc('Land and income', 'driving_licence', 'Driving licence'));
  docs.push(doc('Land and income', 'bank_statement', 'Bank statement', false, 'Main bank, last 6 months or more'));
  if (f.itr_available === 'Yes') docs.push(doc('Land and income', 'income_proof', 'ITR / GST / Udyam'));
  return docs;
}

// ---------- Address ----------

export const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
/** Pincode and state named in a bureau address. The city is always typed or confirmed by the user. */
export function readAddress(address: string): { pincode?: string; state?: string } {
  const pincode = address.match(/(?:^|\D)([1-9]\d{5})(?!\d)/)?.[1];
  const text = ` ${same(address)} `;
  const state = [...STATES].sort((a, b) => b.length - a.length).find(s => text.includes(` ${same(s)} `));
  return { ...(pincode ? { pincode } : {}), ...(state ? { state } : {}) };
}
const STATE_NAMES: Record<string, string> = { chattisgarh: 'Chhattisgarh', orissa: 'Odisha', pondicherry: 'Puducherry', uttaranchal: 'Uttarakhand', telengana: 'Telangana', 'new delhi': 'Delhi' };
export function stateName(name: string): string {
  const plain = (v: string) => same(v).replace(/\band\b/g, ' ').replace(/ +/g, ' ').trim();
  return STATES.find(s => plain(s) === plain(name)) || STATE_NAMES[plain(name)] || '';
}
export const fullAddress = (p: Person) => [p.address, p.landmark, p.city, p.state, p.pincode].map(s => s.trim()).filter(Boolean).filter((s, i, all) => i === 0 || !same(all[0]).includes(same(s))).join(', ');

export function ageOf(dob: string, today = new Date()): number | null {
  const d = parseDate(dob);
  if (!d) return null;
  const before = today.getMonth() < d.getMonth() || (today.getMonth() === d.getMonth() && today.getDate() < d.getDate());
  return today.getFullYear() - d.getFullYear() - (before ? 1 : 0);
}
