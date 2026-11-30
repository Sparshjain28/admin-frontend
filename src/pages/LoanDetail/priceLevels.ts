// The loan's terms at three moments: Finonest's prediction when the bank was
// picked, what the bank approved, and what was finally disbursed.

export interface PriceLevel {
  amount: number | null;
  roi: number | null;
  tenure: number | null;
  emi?: number | null;
  at?: string | null;
  by?: string | null;
}

export interface PredictedTerms {
  amount: number | null;
  roi: string | null;
  tenure: string | null;
  emi: string | null;
}

const parseJson = (value: any, fallback: any) => {
  if (typeof value !== 'string') return value ?? fallback;
  try { return JSON.parse(value); } catch { return fallback; }
};

const toNumber = (value: any): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
};

// Upper end of a range such as "₹9.95L - ₹13.25L" or "₹20,000 - ₹21,997".
const upperOfRange = (text: any): string => {
  const parts = String(text).split('-');
  return parts[parts.length - 1].trim();
};

export function getPredictedTerms(loan: any): PredictedTerms {
  const result: PredictedTerms = { amount: null, roi: null, tenure: null, emi: null };
  if (!loan) return result;

  const stageData = parseJson(loan.stage_data, {}) || {};
  const leadStageData = parseJson(loan.lead_stage_data, {}) || {};
  const bankDetails = stageData.selectedBankDetails || leadStageData.selectedBankDetails || {};

  if (bankDetails.loanAmountNumeric || bankDetails.maxLoanAmountNumeric) {
    result.amount = Number(bankDetails.maxLoanAmountNumeric || bankDetails.loanAmountNumeric);
  } else if (bankDetails.maxLoanAmount) {
    const maxL = upperOfRange(bankDetails.maxLoanAmount).replace(/[^0-9.]/g, '');
    if (maxL) result.amount = String(bankDetails.maxLoanAmount).includes('L') ? Number(maxL) * 100000 : Number(maxL);
  }

  if (bankDetails.roiNumeric) result.roi = String(bankDetails.roiNumeric);
  else if (bankDetails.roi) result.roi = String(bankDetails.roi).match(/\d+(\.\d+)?/)?.[0] ?? null;

  if (bankDetails.tenureNumeric) result.tenure = String(bankDetails.tenureNumeric);
  else if (bankDetails.maxTenure) result.tenure = String(bankDetails.maxTenure).replace(/[^0-9]/g, '');

  if (bankDetails.emiNumeric || bankDetails.maxEmiNumeric) result.emi = String(bankDetails.maxEmiNumeric || bankDetails.emiNumeric);
  else if (bankDetails.loanEmi) result.emi = upperOfRange(bankDetails.loanEmi).replace(/[^0-9.]/g, '');

  // Leads from the partner API carry the BRE offer instead of a picked bank card.
  const offer = stageData.selected_lender_offer || leadStageData.selected_lender_offer;
  if (offer && result.amount === null && result.roi === null) {
    const roi = toNumber(offer.roi ?? offer.irr ?? offer.interest_rate);
    const tenure = toNumber(offer.tenure);
    result.amount = toNumber(offer.calculated_loan_amount);
    result.roi = roi === null ? null : String(roi);
    result.tenure = tenure === null ? null : String(tenure);
  }

  return result;
}

const latestEntry = (history: any[], stage: string) => history
  .filter(h => h && h.stage === stage)
  .sort((a, b) => new Date(b.updatedAt || b.updated_at || 0).getTime() - new Date(a.updatedAt || a.updated_at || 0).getTime())[0];

const fromEntry = (entry: any): PriceLevel => ({
  amount: toNumber(entry.loanAmount),
  roi: toNumber(entry.roi),
  tenure: toNumber(entry.tenure),
  at: entry.updatedAt || entry.updated_at || null,
  by: entry.updatedByName || null,
});

export function getPriceLevels(loan: any): { predicted: PriceLevel | null; approved: PriceLevel | null; disbursed: PriceLevel | null } {
  const history: any[] = Array.isArray(loan?.stage_history) ? loan.stage_history : (parseJson(loan?.stage_history, []) || []);

  const p = getPredictedTerms(loan);
  const predicted = p.amount === null && p.roi === null && p.tenure === null ? null
    : { amount: p.amount, roi: toNumber(p.roi), tenure: toNumber(p.tenure), emi: toNumber(p.emi) };

  const approvedEntry = latestEntry(history, 'APPROVED');
  const disbursedEntry = latestEntry(history, 'DISBURSED');

  let disbursed: PriceLevel | null = disbursedEntry ? fromEntry(disbursedEntry) : null;
  if (!disbursed && loan?.application_stage === 'DISBURSED') {
    disbursed = {
      amount: toNumber(loan.loan_amount),
      roi: toNumber(loan.roi ?? loan.interest_rate ?? loan.irr),
      tenure: toNumber(loan.tenure),
      at: loan.disbursement_date || null,
      by: null,
    };
  }

  return { predicted, approved: approvedEntry ? fromEntry(approvedEntry) : null, disbursed };
}
