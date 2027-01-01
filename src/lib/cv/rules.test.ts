import { describe, expect, it } from 'vitest';
import {
  BUSINESS_TYPES, CV_PROFILES, EMPTY_FORM, PROFILE_PLAIN, ageOf, changeForm, cvCaseTypeOf, cvDocuments, cvVehicleCheck, fullAddress, isCvCase, loanCandidates, maxDpd, missingText, openParts, questionAsk, rcAlerts, reportSummary, stateName,
  offerKey, profilesFor, purchaseMath, readAddress, residenceCityError, residencePairError, reviewReasons, stagesFor, step1Errors, step2Errors, step3Errors, usageOf, type CvForm,
  dlReviewReasons, needsDrivingLicence, type DlCheck,
} from './rules';

const person = { mobile: '9876543210', pan: 'ABCPE1234F', name: 'RAMESH KUMAR', dob: '1990-01-15', residence: 'Owned' as const, email: 'a@b.in', address: '12 Station Road', landmark: '', city: 'Jaipur', state: 'Rajasthan', pincode: '302001', years_at_residence: '5' };
const base: CvForm = {
  ...EMPTY_FORM, case_type: 'cv_purchase', vehicle_number: 'RJ14GA1234', ownership_stage: 'NEVER', sub_profile: 'FTU', kilometers: '80000', body_type: 'Open', applicant: person,
  guarantor: { ...person, mobile: '9876543211', pan: 'ABCPE1234G', name: 'MOHAN', relationship: 'Brother', same_city: '', occupation: 'Shop', monthly_income: '20000' },
};
const facts = { financed: false, hasBodyType: true, loanCandidates: 0 };

describe('case type', () => {
  it('knows the CV spellings', () => {
    expect(['cv_purchase', 'Commercial Vehicle-Refinance'].every(isCvCase)).toBe(true);
    expect(['used_car_purchase', 'Used Car-Refinance', 'CV/CE Purchase', '', null].some(isCvCase)).toBe(false);
    expect(cvCaseTypeOf('Commercial Vehicle-Refinance')).toBe('cv_refinance');
  });
});

describe('profile routing', () => {
  it('refinance shows only current owners', () => {
    expect(stagesFor('cv_refinance').map(s => s.value)).toEqual(['CURRENT']);
    expect(profilesFor('cv_refinance', 'NEVER')).toEqual([]);
    expect(profilesFor('cv_purchase', 'NEVER')).toHaveLength(5);
    expect(profilesFor('cv_purchase', 'PREVIOUS').map(p => p.id)).toEqual(['REENTRY']);
  });
  it('switching Purchase to Refinance clears a first-time choice and the deal', () => {
    const next = changeForm({ ...base, deal_amount: '100', margin_amount: '10' }, { case_type: 'cv_refinance' });
    expect([next.ownership_stage, next.sub_profile, next.deal_amount]).toEqual(['CURRENT', '', '']);
    expect(changeForm(next, { case_type: 'cv_purchase' }).ownership_stage).toBe('');
  });
  it('a first-time business owner is not asked for driving years', () => {
    const e = step3Errors({ ...base, sub_profile: 'FTB_BUSINESS' });
    expect(e.driving_years).toBeUndefined();
    expect(e.vintage_years).toBeDefined();
    expect(e.business_type_id).toBeDefined();
  });
});

describe('what a change clears', () => {
  it('another vehicle drops the old vehicle\u2019s details; another applicant drops the linked loan', () => {
    const f: CvForm = { ...base, case_type: 'cv_refinance', ownership_stage: 'CURRENT', sub_profile: 'OWNER_FARMER', linked_loan: 'A1', manual_value: '5' };
    expect(changeForm(f, { vehicle_number: 'RJ14GA9999' })).toMatchObject({ kilometers: '', body_type: '', manual_value: '', linked_loan: '' });
    expect(changeForm(f, { applicant: { ...f.applicant, pan: 'ABCPE9999F' } }).linked_loan).toBe('');
    expect(changeForm(f, { applicant: { ...f.applicant, email: 'x@y.in' } }).linked_loan).toBe('A1');
  });
});

describe('usage master', () => {
  it('has 26 types and 130 usages, each with Other', () => {
    expect(BUSINESS_TYPES).toHaveLength(26);
    expect(BUSINESS_TYPES.flatMap(b => b.usages)).toHaveLength(130);
    expect(BUSINESS_TYPES.every(b => b.usages.some(u => u.description_required))).toBe(true);
  });
  it('a new business type clears the usage; a usage of another type is refused', () => {
    const picked = changeForm(changeForm({ ...base, sub_profile: 'FTB_BUSINESS' }, { business_type_id: 'RETAIL_FMCG' }), { usage_id: 'RETAIL_FMCG.SHOP_RESTOCK' });
    expect(picked.usage_id).toBe('RETAIL_FMCG.SHOP_RESTOCK');
    expect(changeForm(picked, { business_type_id: 'DAIRY' }).usage_id).toBe('');
    expect(usageOf('DAIRY', 'RETAIL_FMCG.SHOP_RESTOCK')).toBeUndefined();
  });
  it('Other needs a description', () => {
    expect(step3Errors({ ...base, sub_profile: 'FTB_BUSINESS', business_type_id: 'OTHER', usage_id: 'OTHER.OTHER_USAGE' }).other_usage_text).toBeDefined();
  });
});

describe('residence rule', () => {
  const rented = { ...person, residence: 'Rented' as const };
  it('checks the declaration', () => {
    expect(residencePairError(person, { residence: 'Rented', same_city: '' })).toBeNull();
    expect(residencePairError(rented, { residence: 'Owned', same_city: 'Yes' })).toBeNull();
    expect(residencePairError(rented, { residence: 'Rented', same_city: 'Yes' })).toMatch(/must own/);
    expect(residencePairError(rented, { residence: 'Owned', same_city: 'No' })).toMatch(/same city/);
  });
  it('checks the real addresses too', () => {
    expect(residenceCityError(rented, { ...person, city: ' JAIPUR' })).toBeNull();
    expect(residenceCityError(rented, { ...person, city: 'Kota' })).toMatch(/Kota/);
    expect(residenceCityError(person, { ...person, city: 'Kota' })).toBeNull();
  });
});

describe('step checks', () => {
  it('a complete lead passes', () => {
    expect(step1Errors(base)).toEqual({});
    expect(step2Errors(base, facts)).toEqual({});
  });
  it('guarantor is mandatory and another person', () => {
    expect(step1Errors({ ...base, guarantor: EMPTY_FORM.guarantor })['guarantor.pan']).toBeDefined();
    expect(step1Errors({ ...base, guarantor: { ...base.guarantor, pan: person.pan } })['guarantor.pan']).toMatch(/different/);
  });
  it('a company PAN is refused', () => expect(step1Errors({ ...base, applicant: { ...person, pan: 'ABCCE1234F' } })['applicant.pan']).toMatch(/individual/));
  it('a financed refinance needs the loan or a reason', () => {
    const f: CvForm = { ...base, case_type: 'cv_refinance' };
    expect(step2Errors(f, { ...facts, financed: true }).linked_loan).toBeDefined();
    expect(step2Errors({ ...f, no_loan_reason: 'Closed last month' }, { ...facts, financed: true }).linked_loan).toBeUndefined();
    expect(step2Errors(f, facts).linked_loan).toBeUndefined();
  });
});

describe('deal and margin', () => {
  it('15 lakh with 3 lakh margin', () => {
    expect(purchaseMath({ deal_amount: '1500000', margin_amount: '300000' }, 1600000)).toEqual({ deal: 1500000, margin: 300000, loan: 1200000, marginPct: 20, fundingPct: 80, ltv: 75 });
    expect(purchaseMath({ deal_amount: '1500000', margin_amount: '300000' }, null)?.ltv).toBeNull();
  });
  it('refuses a negative or too large margin', () => {
    expect(purchaseMath({ deal_amount: '100', margin_amount: '-1' }, null)).toBeNull();
    expect(step3Errors({ ...base, deal_amount: '100', margin_amount: '101' }).margin_amount).toMatch(/more than/);
    expect(step3Errors({ ...base, deal_amount: '100', margin_amount: '-1' }).margin_amount).toBeDefined();
  });
});

describe('vehicle check', () => {
  it.each([
    [{ vehicle_category: 'LGV', rc_status: 'ACTIVE' }, 'ok'],
    [{ full_rc_data: { vehicle_category_description: 'Goods Carrier(HGV)', rc_status: 'ACTIVE' } }, 'ok'],
    [{ vehicle_category: 'LMV', vehicle_class: 'Motor Car(LMV)' }, 'stop'],
    [{ vehicle_category: '2WN', vehicle_class: 'M-Cycle/Scooter(2WN)' }, 'stop'],
    [{ vehicle_category: 'LGV', blacklist_status: 'BLACKLISTED' }, 'stop'],
    [{ vehicle_category: 'HPV', vehicle_class: 'Bus' }, 'review'],
    [{ vehicle_category: '3WT', vehicle_class: 'Three Wheeler (Goods)' }, 'review'],
    [{ vehicle_category: 'LGV', rc_status: 'FITNESS EXPIRED' }, 'review'],
    [{}, 'review'],
    [null, 'review'],
  ])('%j is %s', (rc, level) => expect(cvVehicleCheck(rc).level).toBe(level));
});

describe('bureau', () => {
  const today = new Date(2026, 11, 31);
  it('worst DPD by window, and null when nothing was reported', () => {
    const a = [{ payment_history: [{ month: 12, year: 2026, days_past_due: 0 }, { month: 8, year: 2026, days_past_due: 30 }] }];
    expect(maxDpd(a, 3, today)).toBe(0);
    expect(maxDpd(a, 6, today)).toBe(30);
    expect(maxDpd([{}], 24, today)).toBeNull();
  });
  it('puts the RC financier\u2019s running loan first and leaves closed ones out', () => {
    const acc = (account_number: string, subscriber_name: string, account_status = 'Active') => ({ account_number, subscriber_name, account_status, account_type: 'Commercial Vehicle Loan', open_date: '10-01-2023' });
    const list = loanCandidates([acc('1', 'HDFC BANK LTD'), acc('2', 'SHRIRAM FINANCE'), acc('3', 'SHRIRAM', 'Closed')], 'Shriram Finance Limited', '05-01-2023');
    expect(list.map(c => c.account.account_number)).toEqual(['2', '1']);
    expect(list.map(c => c.matches)).toEqual([true, false]);
  });
});

describe('review, documents and offers', () => {
  const x = { rc: { vehicle_category: 'LGV' }, valuation: 500000, valueSource: 'service', financed: false, reports: { applicant: 'done', guarantor: 'done' } };
  it('nothing to review on a clean goods vehicle', () => expect(reviewReasons(base, x)).toEqual([]));
  it('the guarantor gives their own OTP: a guarantor report that was not taken goes for review', () => {
    expect(reviewReasons(base, { ...x, reports: { applicant: 'done', guarantor: 'skipped' } }).join(' ')).toMatch(/Guarantor credit report is not available/);
    expect(reviewReasons(base, { ...x, reports: { applicant: '', guarantor: 'done' } }).join(' ')).toMatch(/Applicant credit report is not available/);
  });
  it('names a failed report, a no-hit and a missing value', () => {
    const text = reviewReasons(base, { ...x, valuation: null, reports: { applicant: 'failed', guarantor: 'nohit' } }).join(' ');
    expect(text).toMatch(/valuation is pending.*not available.*no-hit/);
  });
  it('agreement for purchase, house proof for a rented applicant', () => {
    const types = cvDocuments({ ...base, applicant: { ...person, residence: 'Rented' } }, { financed: false }).filter(d => d.required).map(d => d.type);
    expect(types).toContain('sale_purchase_agreement');
    expect(types).toContain('guarantor_residence_proof');
    expect(cvDocuments({ ...base, case_type: 'cv_refinance' }, { financed: true }).map(d => d.type)).toContain('foreclosure_statement');
  });
  it('a changed margin makes the offer stale', () => expect(offerKey({ ...base, margin_amount: '1' }, null, [])).not.toBe(offerKey(base, null, [])));
});

describe('address and age', () => {
  it('reads pincode and state', () => expect(readAddress('12 MG ROAD JAIPUR RAJASTHAN 302001')).toEqual({ pincode: '302001', state: 'Rajasthan' }));
  it('does not repeat parts already in the address', () => expect(fullAddress({ ...person, address: '12 MG Road, Jaipur, 302001' })).toBe('12 MG Road, Jaipur, 302001, Rajasthan'));
  it('age before and after the birthday', () => {
    expect(ageOf('15-06-1990', new Date(2026, 5, 14))).toBe(35);
    expect(ageOf('1990-06-15', new Date(2026, 5, 15))).toBe(36);
  });
});

describe('the simple form', () => {
  const missing = (f: CvForm) => Object.keys(step1Errors(f));
  it('opens step 1 one part at a time', () => {
    expect(openParts(EMPTY_FORM, missing(EMPTY_FORM))).toBe(1);
    const vehicle: CvForm = { ...EMPTY_FORM, case_type: 'cv_purchase', vehicle_number: 'RJ14GA1234' };
    expect(openParts(vehicle, [...missing(vehicle), 'rc'])).toBe(1);
    expect(openParts(vehicle, missing(vehicle))).toBe(2);
    const customer: CvForm = { ...vehicle, applicant: person };
    expect(openParts(customer, missing(customer))).toBe(3);
    const work: CvForm = { ...customer, ownership_stage: 'NEVER', sub_profile: 'FTU' };
    expect(openParts(work, missing(work))).toBe(4);
  });
  it('a part that has answers stays open while an earlier one is corrected', () => {
    const f: CvForm = { ...base, applicant: { ...person, mobile: '98' } };
    expect(openParts(f, missing(f))).toBe(4);
  });
  it('says whose answer is missing', () => {
    expect(missingText('guarantor.city', 'Enter the city')).toBe('Guarantor: Enter the city');
    expect(missingText('report.applicant', 'x')).toBe('Customer: x');
    expect(missingText('case_type', 'Choose')).toBe('Choose');
  });
  it('every profile has plain words and every question can be read out', () => {
    for (const p of CV_PROFILES) { expect(PROFILE_PLAIN[p.id]?.label).toBeTruthy(); p.questions.forEach(q => expect(questionAsk(q, p)).toBeTruthy()); }
    expect(questionAsk('monthly_income', CV_PROFILES.find(p => p.id === 'FTU'))).not.toBe(questionAsk('monthly_income', CV_PROFILES.find(p => p.id === 'OWNER_TRANSPORTER')));
  });
  it('a guarantor needs no email, but a wrong one is stopped', () => {
    const f = (email: string): CvForm => ({ ...base, guarantor: { ...base.guarantor, email } });
    expect(step2Errors(f(''), facts)['guarantor.email']).toBeUndefined();
    expect(step2Errors(f('abc'), facts)['guarantor.email']).toBeDefined();
    expect(step2Errors({ ...base, applicant: { ...person, email: '' } }, facts)['applicant.email']).toBeDefined();
  });
});

describe('what the services answered, in plain words', () => {
  const today = new Date(2026, 11, 31);
  it('expired papers and challans', () => {
    expect(rcAlerts({ full_rc_data: { insurance_upto: '2026-12-30', fit_up_to: '2026-12-31', tax_upto: 'LTT' }, challan_info: { count: 2, amount: 1500 } }, today)).toEqual(['Insurance expired on 30/12/2026.', '2 pending challans of \u20B91,500.']);
    expect(rcAlerts({ full_rc_data: { insurance_upto: '2027-01-30' }, challan_info: { count: 0, amount: 0 } }, today)).toEqual([]);
    expect(rcAlerts(null, today)).toEqual([]);
  });
  it('the report summary never calls a missing record a good one', () => {
    expect(reportSummary([], today)[0].tone).toBe('info');
    const ok = { payment_history: [{ month: 11, year: 2026, days_past_due: 0 }] };
    expect(reportSummary([ok], today).map(x => x.tone)).toEqual(['ok']);
    expect(reportSummary([ok, { payment_history: [{ month: 10, year: 2026, days_past_due: 32 }], amount_overdue: 500, account_status: 'Settled' }], today).map(x => x.tone)).toEqual(['warn', 'warn', 'warn']);
  });
  it('state names from the pincode service', () => {
    expect(stateName('Jammu & Kashmir')).toBe('Jammu and Kashmir');
    expect(stateName('Chattisgarh')).toBe('Chhattisgarh');
    expect(stateName('Atlantis')).toBe('');
  });
});

describe('driving licence (drivers only)', () => {
  const driver: CvForm = { ...EMPTY_FORM, case_type: 'cv_purchase', ownership_stage: 'CURRENT', sub_profile: 'OWNER_SELF_DRIVER', applicant: { ...EMPTY_FORM.applicant, name: 'RAM LAL' } };
  const good: DlCheck = { name: 'RAM LAL', dob: '1985-06-01', license_number: 'RJ1420110012345', state: 'Rajasthan', issued_on: null, valid_upto: '2035-01-01', transport_valid_upto: '2028-01-01', vehicle_classes: ['LMV', 'TRANS'], transport: true, valid: true, status: '' };

  it('is asked of drivers, not of business owners', () => {
    expect(needsDrivingLicence('OWNER_SELF_DRIVER')).toBe(true);
    expect(needsDrivingLicence('FTB_DRIVER')).toBe(true);
    expect(needsDrivingLicence('OWNER_BUSINESS')).toBe(false);
    expect(dlReviewReasons({ ...driver, sub_profile: 'OWNER_BUSINESS' }, null)).toEqual([]);
  });
  it('flags a missing, expired, private or other-name licence, never stops', () => {
    expect(dlReviewReasons(driver, null)).toEqual(['Driving licence is not verified.']);
    expect(dlReviewReasons(driver, good)).toEqual([]);
    expect(dlReviewReasons(driver, { ...good, valid: false })[0]).toMatch(/expired/);
    expect(dlReviewReasons(driver, { ...good, transport: false })).toContain('Driving licence has no commercial (transport) class.');
    expect(dlReviewReasons(driver, { ...good, name: 'SHYAM SUNDER' })).toContain('Name on the driving licence does not match the customer.');
  });
  it('drops the licence number when the profile no longer drives, and checks its format', () => {
    const typed = changeForm(driver, { dl_number: 'RJ14' });
    expect(step3Errors(typed).dl_number).toBeTruthy();
    expect(changeForm(typed, { sub_profile: 'OWNER_BUSINESS' }).dl_number).toBe('');
  });
});
