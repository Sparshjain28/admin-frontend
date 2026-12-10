import { TextField } from './lenderUi';

// Figma "Branch manager contacts": Sales Manager and Area Sales Manager, each name / mobile / email.

export interface Contacts {
  sales_manager_name: string;
  sales_manager_mobile: string;
  sales_manager_email: string;
  area_sales_manager_name: string;
  area_sales_manager_mobile: string;
  area_sales_manager_email: string;
}

export const EMPTY_CONTACTS: Contacts = {
  sales_manager_name: '', sales_manager_mobile: '', sales_manager_email: '',
  area_sales_manager_name: '', area_sales_manager_mobile: '', area_sales_manager_email: '',
};

const MOBILE = /^[6-9]\d{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Field errors; empty fields are fine (contacts are optional). */
export function contactErrors(c: Contacts): Partial<Record<keyof Contacts, string>> {
  const errors: Partial<Record<keyof Contacts, string>> = {};
  for (const key of ['sales_manager_mobile', 'area_sales_manager_mobile'] as const) {
    if (c[key] && !MOBILE.test(c[key])) errors[key] = 'Enter a valid 10-digit mobile number.';
  }
  for (const key of ['sales_manager_email', 'area_sales_manager_email'] as const) {
    if (c[key] && !EMAIL.test(c[key].trim())) errors[key] = 'Enter a valid email address.';
  }
  return errors;
}

interface Props {
  value: Contacts;
  onChange: (next: Contacts) => void;
  showErrors: boolean;
}

export default function BranchContacts({ value, onChange, showErrors }: Props) {
  const errors = showErrors ? contactErrors(value) : {};
  const set = (key: keyof Contacts, v: string) => onChange({ ...value, [key]: v });
  const group = (prefix: 'sales_manager' | 'area_sales_manager', title: string, nameLabel: string) => (
    <div className="space-y-3">
      <h3 className="text-[18px] font-semibold">{title}</h3>
      <TextField id={`${prefix}_name`} label={nameLabel} placeholder="Enter name" maxLength={255}
        value={value[`${prefix}_name`]} onChange={e => set(`${prefix}_name`, e.target.value)} />
      <TextField id={`${prefix}_mobile`} label="Mobile number" placeholder="Enter 10-digit mobile number" inputMode="numeric" maxLength={10}
        value={value[`${prefix}_mobile`]} onChange={e => set(`${prefix}_mobile`, e.target.value.replace(/\D/g, ''))}
        error={errors[`${prefix}_mobile`]} />
      <TextField id={`${prefix}_email`} label="Email ID" placeholder="Enter email address" type="email" maxLength={255}
        value={value[`${prefix}_email`]} onChange={e => set(`${prefix}_email`, e.target.value)}
        error={errors[`${prefix}_email`]} />
    </div>
  );
  return (
    <div className="grid gap-8 md:grid-cols-2">
      {group('sales_manager', 'Sales Manager', 'Sales manager name')}
      {group('area_sales_manager', 'Area Sales Manager', 'Area sales manager name')}
    </div>
  );
}
