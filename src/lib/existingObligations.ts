/** Monthly EMI outgo on the credit report's open accounts (credit cards count as 5% of the balance). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- credit report rows come in many shapes
export function sumExistingMonthlyObligations(accounts?: any[]): number | undefined {
  if (!Array.isArray(accounts) || accounts.length === 0) return undefined;
  return accounts
    .filter(acc => (acc?.account_status || '').toUpperCase() !== 'CLOSED')
    .reduce((sum, acc) => {
      const isCreditCard = (acc?.account_type || '').toUpperCase().includes('CREDIT CARD');
      if (isCreditCard) return sum + (parseFloat(acc?.current_balance) || 0) * 0.05;
      return sum + (parseFloat(acc?.emi_amount) || 0);
    }, 0);
}
