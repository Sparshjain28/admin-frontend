import { describe, expect, it } from 'vitest';
import { isRcForVehicle, vehicleRejectionReason } from './vehicleEligibility';

const CAR = { rc_status: 'ACTIVE', blacklist_status: '', vehicle_category: 'LMV', vehicle_category_description: 'Motor Car(LMV)' };
const message = (over: Record<string, unknown>) => vehicleRejectionReason({ full_rc_data: { ...CAR, ...over } })?.message ?? null;

describe('vehicleRejectionReason', () => {
  it.each([
    ['clean car', {}],
    ['NA blacklist', { blacklist_status: 'NA' }],
    ['null blacklist', { blacklist_status: null }],
    ['NOC issued', { rc_status: 'NOC ISSUED' }],
    ['blank status', { rc_status: '' }],
    ['status with a trailing space', { rc_status: 'ACTIVE  ' }],
    ['taxi', { vehicle_category: 'LPV', vehicle_category_description: 'Motor Cab(LPV)' }],
    ['no vehicle type on the RC', { vehicle_category: '', vehicle_category_description: null }],
  ])('allows: %s', (_name, over) => expect(message(over)).toBeNull());

  it.each([
    ['theft', { blacklist_status: 'NTBT by RTO due to reason Theft', vehicle_category: '' }, 'Vehicle is blacklisted.'],
    ['loan defaulter', { blacklist_status: 'due to reason Loan Defaulter' }, 'Vehicle is blacklisted.'],
    ['court case', { blacklist_status: 'due to reason Court Case' }, 'Vehicle is blacklisted.'],
    ['scrapped in the blacklist', { blacklist_status: 'due to reason Scrapped' }, 'Vehicle is scrapped.'],
    ['scrapped status', { rc_status: 'VEHICLE_SCRAPPED RC CANCEL' }, 'Vehicle is scrapped.'],
    ['RC cancel', { rc_status: 'RC CANCEL' }, 'RC is cancelled.'],
    ['de-registered', { rc_status: 'VEHICLE DE-REGISTERED' }, 'Vehicle is de-registered.'],
    ['fitness expired', { rc_status: 'Fitness Expired' }, 'Vehicle fitness has expired.'],
    ['unknown status', { rc_status: 'IMPOUNDED' }, 'RC is not active.'],
  ])('refuses: %s', (_name, over, reason) => expect(message(over)).toBe(`Loan cannot be provided. Reason: ${reason}`));

  it.each([
    ['2WN', 'M-Cycle/Scooter(2WN)', 'bikes/scooters'],
    ['3WT', 'Three Wheeler (Passenger)', 'autos (three-wheelers)'],
    ['LGV', 'Goods Carrier(LGV)', 'trucks/goods vehicles'],
    ['LMV', 'Agricultural Tractor(LMV)', 'trucks/goods vehicles'],
    ['HPV', 'Bus(HPV)', 'buses'],
    ['LMV', 'Ambulance(LMV)', 'ambulances'],
    ['OTH', 'Something Else', 'this vehicle type'],
  ])('does not finance %s %s', (vehicle_category, vehicle_category_description, label) =>
    expect(message({ vehicle_category, vehicle_category_description })).toBe(`We do not provide loans for ${label}.`));

  it('reads the vehicle class of an uploaded RC photo, and lets an unclear one through', () => {
    expect(vehicleRejectionReason({ full_rc_data: { vehicle_class: 'M-Cycle/Scooter' } })?.type).toBe('bike');
    expect(vehicleRejectionReason({ full_rc_data: { vehicle_class: 'LM?' } })).toBeNull();
  });

  it('reads a flat RC record and no record', () => {
    expect(vehicleRejectionReason({ ...CAR, rc_status: 'RC CANCEL' })).not.toBeNull();
    expect(vehicleRejectionReason(null)).toBeNull();
  });
});

describe('isRcForVehicle', () => {
  it('ignores spaces and dashes', () => expect(isRcForVehicle({ rc_number: 'RJ14ZZ0001' }, 'rj14-zz 0001')).toBe(true));
  it('an old RC does not count for a new number', () => expect(isRcForVehicle({ rc_number: 'RJ14ZZ0001' }, 'RJ14ZZ0002')).toBe(false));
  it('accepts the number read from the RC photo', () =>
    expect(isRcForVehicle({ rc_number: 'RJ14ZZ0001', extracted_registration_number: 'RJ14ZZ0009' }, 'RJ14ZZ0009')).toBe(true));
});
