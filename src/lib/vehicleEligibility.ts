// Which vehicles we do not finance, read from the RC record. Same rules as the
// Finonest app (Flutter: lib/core/utils/vehicle_classifier.dart), one difference:
// an RC that names no vehicle type at all is let through, because an RC filled
// from an uploaded photo often has none.

type RcInfo = Record<string, unknown> | null | undefined;

export type VehicleType = 'bike' | 'auto' | 'ambulance' | 'truck' | 'bus' | 'equipment' | 'unknown';

/** `type` is set only when the vehicle type itself is the problem. */
export interface VehicleRejection {
  message: string;
  type?: VehicleType;
}

const DENY_RULES: { type: VehicleType; regex: RegExp }[] = [
  { type: 'bike', regex: /MOTOR ?CYCLE|M-?CYCLE|SCOOTER|MOPED|MCWG|MCWOG|\b2W[NT]\b/ },
  { type: 'auto', regex: /THREE[- ]?WHEELER|\b3W[NTA]?\b/ },
  { type: 'ambulance', regex: /AMBULANCE/ },
  { type: 'truck', regex: /GOODS|\bLGV\b|\bMGV\b|\bHGV\b|\bEGV\b|TRACTOR|TIPPER|TRAILER|CARRIER|PICK-?UP|DUMPER|ARTICULATED/ },
  { type: 'bus', regex: /\bBUS\b|\bHPV\b|\bMPV\b|OMNI/ },
  { type: 'equipment', regex: /CONSTRUCTION EQUIPMENT|EARTH MOVING|EXCAVATOR|CRANE/ },
];

// Taxis (motor cab / maxi cab) are financed.
const CAR_REGEX = /MOTOR ?CAR|\bLMV\b|SALOON|HATCH ?BACK|\bSUV\b|\bMUV\b|SEDAN|MOTOR ?CAB|MAXI ?CAB|\bVAN\b/;

const TYPE_LABELS: Record<VehicleType, string> = {
  bike: 'bikes/scooters',
  auto: 'autos (three-wheelers)',
  ambulance: 'ambulances',
  truck: 'trucks/goods vehicles',
  bus: 'buses',
  equipment: 'construction/earth-moving equipment',
  unknown: 'this vehicle type',
};

const EMPTY_VALUES = new Set(['', 'NA', 'N/A', 'NONE', 'NIL', 'NULL', 'NO', 'FALSE']);

/** First filled value for a field: the full RC record first, then the lookup's own summary. */
const rcText = (rc: RcInfo, key: string): string => {
  const full = rc?.full_rc_data as RcInfo;
  for (const value of [full?.[key], rc?.[key]]) {
    const text = String(value ?? '').trim().toUpperCase();
    if (!EMPTY_VALUES.has(text)) return text;
  }
  return '';
};

const cannotProvide = (reason: string): VehicleRejection => ({ message: `Loan cannot be provided. Reason: ${reason}` });
const typeNotFinanced = (type: VehicleType): VehicleRejection => ({ message: `We do not provide loans for ${TYPE_LABELS[type]}.`, type });

/**
 * Why this vehicle cannot be financed, or null when it can.
 * The blacklist runs before the vehicle type: seriously flagged records often carry no type.
 */
export function vehicleRejectionReason(rc: RcInfo): VehicleRejection | null {
  if (!rc) return null;

  const blacklist = rcText(rc, 'blacklist_status');
  if (blacklist.includes('SCRAPPED')) return cannotProvide('Vehicle is scrapped.');
  if (blacklist) return cannotProvide('Vehicle is blacklisted.');

  const status = rcText(rc, 'rc_status');
  if (status && status !== 'ACTIVE' && status !== 'NOC ISSUED') {
    if (status.includes('SCRAPPED')) return cannotProvide('Vehicle is scrapped.');
    if (status.includes('CANCEL')) return cannotProvide('RC is cancelled.');
    if (status.includes('DE-REGISTERED')) return cannotProvide('Vehicle is de-registered.');
    if (status.includes('FITNESS EXPIRED')) return cannotProvide('Vehicle fitness has expired.');
    return cannotProvide('RC is not active.');
  }

  const category = `${rcText(rc, 'vehicle_category')} ${rcText(rc, 'vehicle_category_description')}`.trim();
  // An uploaded RC photo gives only the vehicle class: enough to spot a bike or truck, not to refuse an unclear one.
  const denied = DENY_RULES.find(({ regex }) => regex.test(category || rcText(rc, 'vehicle_class')));
  if (denied) return typeNotFinanced(denied.type);
  if (category && !CAR_REGEX.test(category)) return typeNotFinanced('unknown');
  return null;
}

/** Whether the RC record on the form is for the vehicle number typed now (spaces and dashes ignored). */
export function isRcForVehicle(rc: RcInfo, vehicleNumber: string): boolean {
  const clean = (value: unknown) => String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const typed = clean(vehicleNumber);
  if (!rc || !typed) return false;
  const full = rc.full_rc_data as RcInfo;
  return [rc.rc_number, full?.rc_number, rc.extracted_registration_number].some((value) => clean(value) === typed);
}
