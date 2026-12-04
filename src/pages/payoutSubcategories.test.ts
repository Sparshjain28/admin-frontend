import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('LC-04 Internal PayoutManagement UI restricts selectable loan types while preserving legacy read maps', () => {
  const src = fs.readFileSync(path.resolve(__dirname, './PayoutManagement.tsx'), 'utf8');

  it('keeps loanSubcategoryOptions and dsaSubcategoryMap strictly to Used Car Loan and New Car Loan', () => {
    const loanOptsMatch = src.match(/const loanSubcategoryOptions = \[([\s\S]*?)\];/);
    expect(loanOptsMatch).not.toBeNull();
    expect(loanOptsMatch?.[1]).toContain("'Used Car Loan'");
    expect(loanOptsMatch?.[1]).toContain("'New Car Loan'");
    expect(loanOptsMatch?.[1]).not.toMatch(/Home Loan|Loan Against Property|Personal Loan|Business Loan/);

    const dsaMapMatch = src.match(/const dsaSubcategoryMap[\s\S]*?loan: \[([\s\S]*?)\]/);
    expect(dsaMapMatch).not.toBeNull();
    expect(dsaMapMatch?.[1]).toContain('used_car_loan');
    expect(dsaMapMatch?.[1]).toContain('new_car_loan');
    expect(dsaMapMatch?.[1]).not.toMatch(/home_loan|loan_against_property|personal_loan|business_loan/);
  });

  it('removes non-car options from all Base/Bonus select dropdowns', () => {
    expect(src).not.toMatch(/<option value="(personal_loan|business_loan|home_loan|loan_against_property)">/);
    expect(src).toContain('<option value="used_car_loan">Used Car Loan</option>');
    expect(src).toContain('<option value="new_car_loan">New Car Loan</option>');
  });

  it('preserves categoryToProduct and getSubcategoryApiValue legacy read maps and Credit Card label', () => {
    const readMapMatch = src.match(/const categoryToProduct[\s\S]*?\{([\s\S]*?)\};/);
    expect(readMapMatch).not.toBeNull();
    expect(readMapMatch?.[1]).toContain("personal_loan: 'Personal Loan'");
    expect(readMapMatch?.[1]).toContain("home_loan: 'Home Loan'");
    expect(readMapMatch?.[1]).toContain("credit_card: 'Credit Card'");
    expect(src).toContain("['Purchase', 'Refinance', 'BT/Top-Up']");
  });
});
