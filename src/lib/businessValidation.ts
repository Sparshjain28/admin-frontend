const REPEATED_CHAR_RE = /(.)\1{2,}/i;
const BUSINESS_NAME_ALLOWED_RE = /^[a-zA-Z0-9\s&.,'\-/()]+$/;
const BUSINESS_TYPE_ALLOWED_RE = /^[a-zA-Z\s&.,'\-/]+$/;

function hasOnlyRepeatedChars(trimmed: string): boolean {
  const compact = trimmed.toLowerCase().replace(/\s+/g, '');
  if (!compact) return false;
  if (REPEATED_CHAR_RE.test(compact)) return true;
  return new Set(compact).size < 2;
}

export function validateBusinessName(raw: string | undefined | null): string | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return 'Business name is required';
  if (trimmed.length < 2) return 'Enter at least 2 characters';
  if (trimmed.length > 100) return 'Maximum 100 characters allowed';
  if (!/[a-zA-Z]/.test(trimmed)) return 'Enter a valid business name';
  if (!BUSINESS_NAME_ALLOWED_RE.test(trimmed)) return 'Remove unsupported special characters';
  if (hasOnlyRepeatedChars(trimmed)) return 'Avoid repeated characters (e.g. hhhhh)';
  return null;
}

export function validateBusinessType(raw: string | undefined | null): string | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return 'Business type is required';
  if (trimmed.length < 2) return 'Enter at least 2 characters';
  if (trimmed.length > 80) return 'Maximum 80 characters allowed';
  if (!BUSINESS_TYPE_ALLOWED_RE.test(trimmed)) return 'Use letters only (no numbers or symbols)';
  if (hasOnlyRepeatedChars(trimmed)) return 'Avoid repeated characters (e.g. hhhhh)';
  return null;
}

export function sanitizeBusinessVintageInput(raw: string): string {
  return String(raw ?? '').replace(/\D/g, '').slice(0, 2);
}

export function validateBusinessVintage(raw: string | undefined | null): string | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return 'Business vintage is required';
  if (!/^\d{1,2}$/.test(trimmed)) return 'Enter a whole number between 0 and 99';
  const years = Number(trimmed);
  if (!Number.isInteger(years) || years < 0 || years > 99) {
    return 'Enter years between 0 and 99';
  }
  return null;
}

export function areBusinessFieldsValid(form: {
  businessName?: string;
  businessType?: string;
  businessVintage?: string;
}): boolean {
  return (
    !validateBusinessName(form.businessName) &&
    !validateBusinessType(form.businessType) &&
    !validateBusinessVintage(form.businessVintage)
  );
}
