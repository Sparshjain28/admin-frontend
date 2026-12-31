import { describe, expect, it } from 'vitest';
import { caseTypeLabel, caseTypeName, checkIsTaxi, checkNameMatch, evaluateLoanOptions, isRcFinanced, newCarName, usedCarCaseOptions } from './caseTypeRules';

describe('evaluateLoanOptions (website decision matrix)', () => {
  it.each([
    // private car
    [true, true, false, ['used_car_bt_topup']],
    [true, false, false, ['used_car_refinance']],
    [false, true, false, ['used_car_purchase', 'used_car_bt_topup']],
    [false, false, false, ['used_car_purchase', 'used_car_refinance']],
    // taxi / commercial
    [true, true, true, ['used_car_refinance']],
    [true, false, true, ['used_car_refinance']],
    [false, true, true, ['used_car_purchase']],
    [false, false, true, ['used_car_purchase', 'used_car_refinance']],
  ])('same name %s, financed %s, taxi %s', (same, financed, taxi, expected) => {
    expect(evaluateLoanOptions(same, financed, taxi)).toEqual(expected);
  });
});

describe('checkNameMatch', () => {
  it('ignores titles and case', () => expect(checkNameMatch('MR RAHUL SHARMA', 'Rahul Sharma')).toBe(true));
  it('accepts a middle name when first and last match', () => expect(checkNameMatch('RAHUL KUMAR SHARMA', 'RAHUL SHARMA')).toBe(true));
  it('an initial plus surname is not enough (two words must match)', () => expect(checkNameMatch('R SHARMA', 'RAHUL SHARMA')).toBe(false));
  it('accepts an initial when two words still match', () => expect(checkNameMatch('R K SHARMA', 'RAHUL K SHARMA')).toBe(true));
  it('rejects a different person', () => expect(checkNameMatch('ROHIT SHARMA', 'RAHUL SHARMA')).toBe(false));
  it('rejects a missing name', () => expect(checkNameMatch('', 'RAHUL SHARMA')).toBe(false));
});

describe('isRcFinanced', () => {
  it('uses the RC flag first', () => expect(isRcFinanced({ full_rc_data: { financed: false }, financer: 'HDFC' })).toBe(false));
  it('"Not Financed" is not financed', () => expect(isRcFinanced({}, 'Not Financed')).toBe(false));
  it('"Active" is financed', () => expect(isRcFinanced({}, 'Active')).toBe(true));
  it('falls back to a named financer', () => expect(isRcFinanced({ financer: 'HDFC BANK' })).toBe(true));
});

describe('checkIsTaxi', () => {
  it('spots a taxi class', () => expect(checkIsTaxi({ vehicle_class: 'Motor Cab' })).toBe(true));
  it('private car is not a taxi', () => expect(checkIsTaxi({ vehicle_class: 'Motor Car (LMV)' })).toBe(false));
});

describe('usedCarCaseOptions', () => {
  it('keeps every plan open when the RC or PAN is missing', () => {
    expect(usedCarCaseOptions('', { owner_name: 'RAHUL SHARMA' }).fromData).toBe(false);
    expect(usedCarCaseOptions('RAHUL SHARMA', null).options).toHaveLength(3);
  });
  it('applies the matrix when both names and the RC are known', () => {
    const r = usedCarCaseOptions('RAHUL SHARMA', { owner_name: 'RAHUL SHARMA', full_rc_data: { vehicle_class: 'Motor Car' } }, 'Active');
    expect(r).toMatchObject({ fromData: true, nameSame: true, financed: true, taxi: false, options: ['used_car_bt_topup'] });
  });
});

describe('caseTypeLabel', () => {
  it.each([
    ['new_car_purchase', 'new car', 'purchase'],
    ['New Car - Purchase', 'New Car', 'Purchase'],
    ['New Car Loan', 'New Car', ''],
    ['used_car_purchase', 'used car', 'purchase'],
    ['Used Car-purchase', 'Used Car', 'purchase'],
    ['Used Car-Refinance', 'Used Car', 'Refinance'],
    ['Used Car BT/Top-up', 'Used Car', 'BT/Top-up'],
    ['Purchase', 'Used Car', 'Purchase'],
    [null, 'Used Car', ''],
  ])('%s', (caseType, product, plan) => expect(caseTypeLabel(caseType)).toEqual({ product, plan }));
});

describe('caseTypeName', () => {
  it.each([
    ['new_car_purchase', 'New Car (Purchase)'],
    ['New Car - Purchase', 'New Car (Purchase)'],
    ['New Car Loan', 'New Car'],
    ['used_car_purchase', 'Used Car (Purchase)'],
    ['Used Car-purchase', 'Used Car (Purchase)'],
    ['used_car_refinance', 'Used Car (Refinance)'],
    ['used_car_bt_topup', 'Used Car (BT/Top-up)'],
    ['Used Car BT/Top-up', 'Used Car (BT/Top-up)'],
    ['Used Car BT/Top Up', 'Used Car (BT/Top-up)'],
    ['used_car_loan', 'Used Car'],
    ['Purchase', 'Used Car (Purchase)'],
    ['Commercial Vehicle', 'Commercial Vehicle'],
    ['', '—'],
    [null, '—'],
  ])('%s -> %s', (caseType, name) => expect(caseTypeName(caseType)).toBe(name));
});

describe('newCarName', () => {
  const name = (maker_name: string | null, maker_model: string | null, model_variant_name: string | null, case_type = 'new_car_purchase') =>
    newCarName({ case_type, maker_name, maker_model, model_variant_name });

  it('gives brand + model and the variant', () => expect(name('Hyundai', 'Aura', 'S 1.2 Cng')).toEqual({ car: 'Hyundai Aura', variant: 'S 1.2 Cng' }));
  it('says a repeated brand or model once', () => {
    expect(name('Hyundai', 'Aura', 'Aura S Corporate (petrol)')).toEqual({ car: 'Hyundai Aura', variant: 'S Corporate (petrol)' });
    expect(name('Hyundai', 'Hyundai Aura', 'Hyundai Aura E Cng')).toEqual({ car: 'Hyundai Aura', variant: 'E Cng' });
  });
  it('keeps a variant that only starts with the same letters', () => expect(name('Hyundai', 'I', 'I20 Asta')).toEqual({ car: 'Hyundai I', variant: 'I20 Asta' }));
  it('works with a missing part', () => expect(name('Hyundai', 'Aura', null)).toEqual({ car: 'Hyundai Aura', variant: '' }));
  it('is null without a car and for a used car', () => {
    expect(name(null, '', 'S 1.2 Cng')).toBeNull();
    expect(name('MARUTI', 'IGNIS', 'ZETA', 'Used Car-purchase')).toBeNull();
  });
});

describe('commercial vehicle case types', () => {
  it.each([
    ['cv_purchase', 'Commercial Vehicle (Purchase)'],
    ['cv_refinance', 'Commercial Vehicle (Refinance)'],
    ['Commercial Vehicle-Purchase', 'Commercial Vehicle (Purchase)'],
  ])('%s is %s', (saved, shown) => expect(caseTypeName(saved)).toBe(shown));
});
