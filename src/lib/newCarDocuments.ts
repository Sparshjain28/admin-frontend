// New Car Loan document checklist — mirrors App-backend-main/src/utils/newCarLoan.js
// (newCarDocumentChecklist), which the backend enforces before the Login stage.

export type NewCarDoc = { type: string; label: string; formKey: string };

export const NEW_CAR_DOCS: Record<string, NewCarDoc> = {
  aadhar_front: { type: 'aadhar_front', label: 'Aadhaar Card Front', formKey: 'aadharFront' },
  aadhar_back: { type: 'aadhar_back', label: 'Aadhaar Card Back', formKey: 'aadharBack' },
  pan_card: { type: 'pan_card', label: 'PAN Card', formKey: 'panCard' },
  customer_photo: { type: 'customer_photo', label: 'Photo (Passport Size)', formKey: 'customerPhoto' },
  vehicle_quotation: { type: 'vehicle_quotation', label: 'Vehicle Quotation', formKey: 'vehicleQuotation' },
  bank_statement: { type: 'bank_statement', label: 'Bank Statement (6 Months)', formKey: 'bankStatement' },
  salary_slip: { type: 'salary_slip', label: 'Salary Slips (Last 3 Months)', formKey: 'salarySlip' },
  form_16: { type: 'form_16', label: 'Form-16', formKey: 'form16' },
  form_26as: { type: 'form_26as', label: 'Form-26AS', formKey: 'form26as' },
  itr_fy2526: { type: 'itr_fy2526', label: 'ITR FY 2025-26', formKey: 'itrFy2526' },
  computation_fy2526: { type: 'computation_fy2526', label: 'Computation FY 2025-26', formKey: 'computationFy2526' },
  itr_fy2425: { type: 'itr_fy2425', label: 'ITR FY 2024-25', formKey: 'itrFy2425' },
  computation_fy2425: { type: 'computation_fy2425', label: 'Computation FY 2024-25', formKey: 'computationFy2425' },
};

// Older spellings already in the documents table.
export const NEW_CAR_DOC_ALIASES: Record<string, string[]> = {
  aadhar_front: ['aadhar_front', 'aadhaar_front', 'aadhar', 'aadhaar'],
  aadhar_back: ['aadhar_back', 'aadhaar_back'],
  pan_card: ['pan_card', 'pan'],
  customer_photo: ['customer_photo', 'photo', 'passport_photo'],
  vehicle_quotation: ['vehicle_quotation', 'quotation'],
};

export function newCarDocumentChecklist({ incomeSource, itrAvailable }: { incomeSource?: string; itrAvailable?: string }) {
  const required = ['aadhar_front', 'aadhar_back', 'pan_card', 'customer_photo', 'vehicle_quotation', 'bank_statement'];
  const optional: string[] = [];
  if (/salari/i.test(incomeSource || '')) {
    required.push('salary_slip');
    optional.push('form_16', 'form_26as');
  } else if (/^(yes|y|true|1)$/i.test(String(itrAvailable ?? '').trim())) {
    required.push('itr_fy2526', 'computation_fy2526', 'itr_fy2425', 'computation_fy2425');
  }
  return { required, optional };
}
