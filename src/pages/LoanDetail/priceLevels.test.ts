import { describe, it, expect } from 'vitest';
import { getPredictedTerms, getPriceLevels } from './priceLevels';

const bankPick = {
  roi: '15% p.a.', roiNumeric: 15, loanAmountNumeric: 165000, maxLoanAmountNumeric: 165000,
  maxLoanAmount: '₹1.45L - ₹1.65L', tenureNumeric: 48, maxTenure: '48 months', emiNumeric: 4592,
};

describe('getPredictedTerms', () => {
  it('reads the bank picked on the loan', () => {
    expect(getPredictedTerms({ stage_data: { selectedBankDetails: bankPick } }))
      .toEqual({ amount: 165000, roi: '15', tenure: '48', emi: '4592' });
  });

  it('falls back to the lead, then to the text ranges', () => {
    const lead = { selectedBankDetails: { maxLoanAmount: '₹9.95L - ₹13.25L', roi: '18% p.a.', maxTenure: '60 months', loanEmi: '₹20,000 - ₹21,997' } };
    expect(getPredictedTerms({ stage_data: {}, lead_stage_data: JSON.stringify(lead) }))
      .toEqual({ amount: 1325000, roi: '18', tenure: '60', emi: '21997' });
  });

  it('uses the BRE offer when no bank card was picked', () => {
    const offer = { calculated_loan_amount: 499072, roi: null, irr: 17.5, tenure: 60 };
    expect(getPredictedTerms({ stage_data: { selected_lender_offer: offer } }))
      .toEqual({ amount: 499072, roi: '17.5', tenure: '60', emi: null });
  });

  it('returns nothing for a loan without a prediction or with broken JSON', () => {
    expect(getPredictedTerms({ stage_data: {}, lead_stage_data: '{not json' }))
      .toEqual({ amount: null, roi: null, tenure: null, emi: null });
    expect(getPredictedTerms(null)).toEqual({ amount: null, roi: null, tenure: null, emi: null });
  });
});

describe('getPriceLevels', () => {
  const history = [
    { stage: 'LOGIN', loanAmount: '499072.00', tenure: 60, updatedAt: '2026-11-15T10:00:00Z' },
    { stage: 'APPROVED', loanAmount: 1200000, roi: 18, tenure: 60, updatedAt: '2026-11-16T06:05:39Z', updatedByName: 'Old' },
    { stage: 'APPROVED', loanAmount: '1235000.00', roi: 17.5, tenure: 60, updatedAt: '2026-11-16T09:00:00Z', updatedByName: 'Ops' },
    { stage: 'DISBURSED', loanAmount: '1230000.00', roi: '17.01', tenure: 48, updatedAt: '2026-11-18T09:00:00Z', updatedByName: 'Ops' },
  ];

  it('takes the latest approval and disbursal entries', () => {
    const levels = getPriceLevels({ stage_data: { selectedBankDetails: bankPick }, stage_history: history, application_stage: 'DISBURSED' });
    expect(levels.predicted).toMatchObject({ amount: 165000, roi: 15, tenure: 48, emi: 4592 });
    expect(levels.approved).toMatchObject({ amount: 1235000, roi: 17.5, tenure: 60, at: '2026-11-16T09:00:00Z', by: 'Ops' });
    expect(levels.disbursed).toMatchObject({ amount: 1230000, roi: 17.01, tenure: 48, at: '2026-11-18T09:00:00Z' });
  });

  it('accepts stage_history as a JSON string', () => {
    expect(getPriceLevels({ stage_history: JSON.stringify(history) }).approved?.amount).toBe(1235000);
  });

  it('falls back to the loan fields for a disbursed loan with no disbursal entry', () => {
    const levels = getPriceLevels({ application_stage: 'DISBURSED', loan_amount: '401000.00', roi: null, interest_rate: '18.01', tenure: 48, disbursement_date: '2026-11-19', stage_history: [] });
    expect(levels.approved).toBeNull();
    expect(levels.disbursed).toMatchObject({ amount: 401000, roi: 18.01, tenure: 48, at: '2026-11-19' });
  });

  it('leaves later levels empty while the loan has not reached them', () => {
    const levels = getPriceLevels({ application_stage: 'LOGIN', loan_amount: '500000', stage_history: [history[0]] });
    expect(levels.approved).toBeNull();
    expect(levels.disbursed).toBeNull();
    expect(levels.predicted).toBeNull();
  });
});
