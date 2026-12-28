// Approval chance on a lender card, worked out the same way as on finonest.com
// (Fino new Web: components/checkAutoLoanOffers/OfferCard.tsx). It is an estimate, not a decision.

export const APPROVAL_LEVELS = ['Very Low', 'Low', 'Moderate', 'High', 'Very High'] as const;

/** Minimum bureau score in the policy of the banks that have rules of their own (IDFC Urban/Rural, Hero FinCorp, Piramal). */
function policyMinScore(name: string): number | null {
  const n = (name || '').toUpperCase();
  if (n.includes('IDFC')) return n.includes('RURAL') ? 640 : 650;
  if (n.includes('HERO')) return 650;
  if (n.includes('PIRAMAL')) return 630;
  return null;
}

/**
 * 0 = Very Low … 4 = Very High. Banks with rules have really checked this profile, so the cushion over their
 * minimum score decides and they can reach Very High; the others top out at High. A bank that prefers other
 * profiles ("show lower") moves one step down.
 */
export function approvalLevel(bankName: string, score: number | null | undefined, deprioritized = false): number {
  const minScore = policyMinScore(bankName);
  let level: number;
  if (!score || score <= 0) level = minScore != null ? 2 : 1;
  else if (minScore != null) {
    const margin = score - minScore;
    level = margin >= 100 ? 4 : margin >= 60 ? 3 : margin >= 25 ? 2 : 1;
  } else level = score >= 750 ? 3 : score >= 680 ? 2 : score >= 500 ? 1 : 0;
  if (deprioritized) level = Math.max(0, level - 1);
  return level;
}
