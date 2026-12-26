import { describe, expect, it } from 'vitest';
import { checkIsTaxi, checkNameMatch, evaluateLoanOptions, isRcFinanced, usedCarCaseOptions } from './caseTypeRules';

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
