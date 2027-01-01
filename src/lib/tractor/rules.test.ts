import { describe, expect, it } from 'vitest';
import {
  BUSINESS_TYPES, EMPTY_FORM, FREQUENCIES, PROFILES, caseTypeOf, changeForm, classification, formForCase, hasRc, isTractorCase, loanCandidates, monthlyIncomeOf, ownershipFor,
  profilesFor, purchaseMath, rcAlerts, repaymentTrack, requestedAmount, reviewReasons, step1Errors, step2Errors, step3Errors, suggestedFrequency, tractorCaseTypeOf, tractorDocuments,
  tractorRcCheck, type TractorForm,
} from './rules';

const person = { mobile: '9876543210', pan: 'ABCPE1234F', name: 'RAM SINGH', dob: '1980-05-10', residence: 'Owned' as const, email: '', address: 'Village Khera, Tehsil Kotputli', landmark: '', city: 'Jaipur', state: 'Rajasthan', pincode: '303108', years_at_residence: '20' };

/** A complete new-tractor farmer case, built through changeForm as the screens do. */
const farmerNew = (): TractorForm => {
  let f = changeForm(EMPTY_FORM, { purpose: 'purchase' });
  f = changeForm(f, { purchase_kind: 'new', applicant: person, ownership: 'FIRST_TIME' });
  f = changeForm(f, { profile: 'FARMER' });
  f = changeForm(f, { has_guarantor: 'No', make: 'Mahindra', model: '575 DI', hp: '45', land_ownership: 'OWNED', land_acres: '4', irrigated: 'Yes', annual_agri_income: '360000', primary_bank: 'SBI', itr_available: 'No', deal_amount: '800000', margin_amount: '160000' });
  return f;
};
const facts = { hasRcModel: false, financed: false, loanCandidates: 0 };
const x = { rc: null, rcSkipped: false, valuation: null, valueSource: '', financed: false, report: 'done', lenderPending: false };

describe('case type', () => {
  it('is its own product and maps both ways', () => {
    for (const c of ['tractor_new', 'tractor_used', 'tractor_refinance', 'tractor_bt', 'Tractor-New Purchase', 'Tractor-BT/Top Up']) expect(isTractorCase(c)).toBe(true);
    for (const c of ['Tractor', 'cv_purchase', 'used_car_purchase', '']) expect(isTractorCase(c)).toBe(false);
    expect(tractorCaseTypeOf('Tractor-Used Purchase')).toBe('tractor_used');
    expect(tractorCaseTypeOf('Tractor-BT/Top Up')).toBe('tractor_bt');
    for (const c of ['tractor_new', 'tractor_used', 'tractor_refinance', 'tractor_bt'] as const) expect(caseTypeOf({ ...EMPTY_FORM, ...formForCase(c) })).toBe(c);
  });
  it('asks the RC only when the tractor is registered', () => {
    expect(hasRc({ purpose: 'purchase', purchase_kind: 'new' })).toBe(false);
    expect(hasRc({ purpose: 'purchase', purchase_kind: 'used' })).toBe(true);
    expect(hasRc({ purpose: 'refinance', purchase_kind: '' })).toBe(true);
  });
  it('refinance fixes ownership to a current owner and drops the purchase answers', () => {
    const f = changeForm(farmerNew(), { purpose: 'refinance', running_loan: 'No' });
    expect(f.ownership).toBe('CURRENT');
    expect(ownershipFor('refinance').map(o => o.value)).toEqual(['CURRENT']);
    expect(f.deal_amount).toBe('');
    expect(caseTypeOf(f)).toBe('tractor_refinance');
  });
});

describe('customer classification (derived, never asked)', () => {
  it('FTU, FTB, existing owner, re-entry', () => {
    expect(classification({ ownership: 'FIRST_TIME', profile: 'NEW_ENTREPRENEUR', usage: 'COMMERCIAL' }).code).toBe('FTU');
    expect(classification({ ownership: 'FIRST_TIME', profile: 'FARMER', usage: 'AGRICULTURAL' })).toEqual({ code: 'FTB', text: 'First-time buyer \u2014 Farmer \u2014 Farm work' });
    expect(classification({ ownership: 'CURRENT', profile: 'COMMERCIAL_OPERATOR', usage: 'COMMERCIAL' }).code).toBe('EXISTING_OWNER');
    expect(classification({ ownership: 'PREVIOUS', profile: 'DRIVER', usage: 'MIXED' }).code).toBe('REENTRY');
  });
  it('a current owner is never a driver buying a first tractor, nor a new entrepreneur', () => {
    const ids = profilesFor('CURRENT').map(p => p.id);
    expect(ids).not.toContain('DRIVER');
    expect(ids).not.toContain('NEW_ENTREPRENEUR');
  });
  it('the profile fills its usual use and instalment plan', () => {
    const f = changeForm(changeForm(EMPTY_FORM, { purpose: 'purchase', purchase_kind: 'used', ownership: 'FIRST_TIME' }), { profile: 'COMMERCIAL_OPERATOR' });
    expect(f.usage).toBe('COMMERCIAL');
    expect(f.business_type_id).toBe('TRANSPORT_HAULAGE');
    expect(f.frequency).toBe('MONTHLY');
    expect(suggestedFrequency('AGRICULTURAL')).toBe('HALF_YEARLY');
    expect(suggestedFrequency('MIXED')).toBe('QUARTERLY');
  });
});

describe('usage master', () => {
  it('has 17 business types and 54 uses, each id unique', () => {
    expect(BUSINESS_TYPES).toHaveLength(17);
    const uses = BUSINESS_TYPES.flatMap(b => b.usages.map(u => u.usage_id));
    expect(uses).toHaveLength(54);
    expect(new Set(uses).size).toBe(54);
  });
  it('every profile default points at a real business type', () => {
    for (const p of PROFILES) if (p.defaultBusinessType) expect(BUSINESS_TYPES.some(b => b.business_type_id === p.defaultBusinessType)).toBe(true);
  });
});

describe('screens', () => {
  it('a complete new-tractor farmer case has no errors on any screen', () => {
    const f = farmerNew();
    expect(f.frequency).toBe('HALF_YEARLY');
    expect(step1Errors(f)).toEqual({});
    expect(step2Errors(f, facts)).toEqual({});
    expect(step3Errors(f)).toEqual({});
  });
  it('step 1 needs the tractor number for a used tractor, not for a new one', () => {
    expect(step1Errors(farmerNew()).vehicle_number).toBeUndefined();
    expect(step1Errors(changeForm(farmerNew(), { purchase_kind: 'used' })).vehicle_number).toBeTruthy();
  });
  it('a guarantor is optional, but when there is one it must be complete and another person', () => {
    const f = changeForm(farmerNew(), { has_guarantor: 'Yes', guarantor: { ...EMPTY_FORM.guarantor, mobile: person.mobile, pan: person.pan } });
    const e = step1Errors(f);
    expect(e['guarantor.mobile']).toMatch(/own mobile/);
    expect(e['guarantor.pan']).toMatch(/different person/);
    expect(e['guarantor.relationship']).toBeTruthy();
    expect(changeForm(f, { has_guarantor: 'No' }).guarantor.pan).toBe('');
  });
  it('a landless commercial operator is never asked for land', () => {
    const f = changeForm(farmerNew(), { usage: 'COMMERCIAL' });
    expect(f.land_ownership).toBe('');
    const e = step3Errors(changeForm(f, { business_type_id: 'BRICK_KILN', use_id: 'BRICK_DELIVERY', monthly_income: '40000' }));
    expect(e.land_ownership).toBeUndefined();
    expect(e).toEqual({});
  });
  it('farm use asks land, acres and the farm income; "No land" skips the acres', () => {
    const f = changeForm(farmerNew(), { land_ownership: 'NONE' });
    expect(f.land_acres).toBe('');
    expect(step3Errors(f).land_acres).toBeUndefined();
    expect(step3Errors(changeForm(farmerNew(), { land_acres: '' })).land_acres).toBeTruthy();
    expect(step3Errors(changeForm(farmerNew(), { annual_agri_income: '' })).annual_agri_income).toBeTruthy();
  });
  it('price, margin and top-up are checked', () => {
    expect(step3Errors(changeForm(farmerNew(), { margin_amount: '900000' })).margin_amount).toMatch(/more than/);
    const bt = changeForm(changeForm(farmerNew(), { purpose: 'refinance' }), { running_loan: 'Yes', top_up: 'Yes' });
    expect(step3Errors(bt).top_up_amount).toBeTruthy();
    expect(requestedAmount(changeForm(bt, { requested_amount: '300000', top_up_amount: '100000' }))).toBe(400000);
  });
  it('a balance transfer needs the running loan linked, or a reason', () => {
    const bt = changeForm(changeForm(farmerNew(), { purpose: 'refinance' }), { running_loan: 'Yes', top_up: 'No', vehicle_number: 'RJ14RC1234' });
    expect(step2Errors(bt, { ...facts, hasRcModel: true }).linked_loan).toBeTruthy();
    expect(step2Errors(changeForm(bt, { no_loan_reason: 'Loan is in the father\u2019s name' }), { ...facts, hasRcModel: true }).linked_loan).toBeUndefined();
  });
});

describe('money', () => {
  it('a new tractor is valued at its quotation price', () => {
    expect(purchaseMath(farmerNew(), null)).toMatchObject({ loan: 640000, marginPct: 20, fundingPct: 80, ltv: 80 });
  });
  it('a used tractor has no LTV without a value', () => {
    const used = changeForm(farmerNew(), { purchase_kind: 'used' });
    expect(purchaseMath({ ...used, deal_amount: '500000', margin_amount: '100000' }, null)?.ltv).toBeNull();
    expect(purchaseMath({ ...used, deal_amount: '500000', margin_amount: '100000' }, 450000)?.ltv).toBeCloseTo(88.89, 1);
  });
  it('farm income is spread over the year, commercial income added', () => {
    expect(monthlyIncomeOf({ ...farmerNew(), annual_agri_income: '360000', monthly_income: '' })).toBe(30000);
    expect(monthlyIncomeOf({ ...farmerNew(), annual_agri_income: '120000', monthly_income: '20000' })).toBe(30000);
  });
  it('knows the instalments a year of each plan', () => {
    expect(FREQUENCIES.map(f => f.perYear)).toEqual([12, 4, 2]);
  });
});

describe('RC check', () => {
  it('accepts a tractor and reads its registration', () => {
    expect(tractorRcCheck({ vehicle_class: 'Tractor (Agricultural)', rc_status: 'ACTIVE' })).toMatchObject({ level: 'ok', registration: 'agricultural' });
    expect(tractorRcCheck({ vehicle_class: 'Tractor (Commercial)', rc_status: 'ACTIVE' })).toMatchObject({ level: 'ok', registration: 'commercial' });
  });
  it('stops a car, a truck or a scrapped RC; a trolley RC goes to review', () => {
    expect(tractorRcCheck({ vehicle_class: 'Motor Car (LMV)' }).level).toBe('stop');
    expect(tractorRcCheck({ vehicle_class: 'Goods Carrier', body_type: 'TRUCK' }).level).toBe('stop');
    expect(tractorRcCheck({ vehicle_class: 'Tractor', rc_status: 'SCRAPPED' }).level).toBe('stop');
    expect(tractorRcCheck({ vehicle_class: 'Trailer (Agricultural)' }).level).toBe('review');
  });
  it('lists expired papers without stopping', () => {
    expect(rcAlerts({ insurance_upto: '01-01-2020' }, new Date('2027-01-01'))).toEqual(['Insurance expired on 01/01/2020.']);
  });
});

describe('bureau', () => {
  const quarterly = { account_number: 'A1', account_type: 'Tractor Loan', subscriber_name: 'Mahindra Finance', account_status: 'Active', payment_history: [{ month: 12, year: 2026, days_past_due: 0 }, { month: 9, year: 2026, days_past_due: 15 }, { month: 6, year: 2026, days_past_due: 0 }] };
  it('counts only the months an instalment was reported (quarterly loan)', () => {
    expect(repaymentTrack([quarterly], 12, new Date('2027-01-15'))).toEqual({ reported: 3, late: 1, maxDpd: 15 });
  });
  it('puts tractor loans and the RC financier first for a balance transfer', () => {
    const car = { account_number: 'C1', account_type: 'Auto Loan', subscriber_name: 'HDFC Bank', account_status: 'Active' };
    expect(loanCandidates([car, quarterly], '').map(c => c.account.account_number)).toEqual(['A1', 'C1']);
    expect(loanCandidates([quarterly, car], 'HDFC BANK LTD')[0].account.account_number).toBe('C1');
  });
});

describe('review and documents', () => {
  it('flags commercial use of an agricultural tractor, half-yearly commercial plans and missing lenders', () => {
    const used = changeForm(changeForm(farmerNew(), { purchase_kind: 'used', vehicle_number: 'RJ14RC1234' }), { usage: 'COMMERCIAL' });
    const reasons = reviewReasons({ ...used, frequency: 'HALF_YEARLY' }, { ...x, rc: { vehicle_class: 'Tractor (Agricultural)', rc_status: 'ACTIVE' }, valuation: 400000, valueSource: 'service', lenderPending: true });
    expect(reasons.join(' ')).toMatch(/agricultural tractor but used for commercial work/);
    expect(reasons.join(' ')).toMatch(/Half-yearly/);
    expect(reasons.join(' ')).toMatch(/Loan Operations choose the lender/);
  });
  it('asks a rented customer with no guarantor to be reviewed, not stopped', () => {
    const f = changeForm(farmerNew(), { applicant: { ...person, residence: 'Rented' } });
    expect(step1Errors(f)).toEqual({});
    expect(reviewReasons(f, x).join(' ')).toMatch(/rented house and there is no guarantor/);
  });
  it('new tractor: quotation required, no RC; used: RC and sale agreement', () => {
    const docs = tractorDocuments(farmerNew(), { financed: false });
    expect(docs.find(d => d.type === 'dealer_quotation')?.required).toBe(true);
    expect(docs.some(d => d.type === 'rc_front')).toBe(false);
    expect(docs.find(d => d.type === 'land_record')?.required).toBe(false);
    const used = tractorDocuments(changeForm(farmerNew(), { purchase_kind: 'used' }), { financed: false });
    expect(used.filter(d => d.required).map(d => d.type)).toEqual(expect.arrayContaining(['rc_front', 'rc_back', 'sale_purchase_agreement']));
  });
  it('guarantor papers only when there is a guarantor', () => {
    expect(tractorDocuments(farmerNew(), { financed: false }).some(d => d.section === 'Guarantor')).toBe(false);
    expect(tractorDocuments({ ...farmerNew(), has_guarantor: 'Yes' }, { financed: false }).filter(d => d.section === 'Guarantor')).toHaveLength(3);
  });
});
