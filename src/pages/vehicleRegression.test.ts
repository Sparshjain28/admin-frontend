import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('LC-11 / LC-12 App-Internal-Frontend asset cleanup and car journey regression guard', () => {
  it('deletes unused Personal Loan.png while keeping financiers list intact', () => {
    const unusedImg = path.resolve(
      __dirname,
      '../../public/loan-card-images/subcategories/Personal Loan.png'
    );
    expect(fs.existsSync(unusedImg)).toBe(false);

    const financiersSrc = fs.readFileSync(path.resolve(__dirname, '../lib/financiers.ts'), 'utf8');
    expect(financiersSrc.length).toBeGreaterThan(0);
  });

  it('preserves Used Car Loan, New Car Loan, and FindMyEligibility used-car case types', () => {
    const selectionSrc = fs.readFileSync(
      path.resolve(__dirname, './category/LoanSelection.tsx'),
      'utf8'
    );
    expect(selectionSrc).toContain('"Used Car Loan"');
    expect(selectionSrc).toContain('"New Car Loan"');

    const eligibilitySrc = fs.readFileSync(
      path.resolve(__dirname, './FindMyEligibility.tsx'),
      'utf8'
    );
    expect(eligibilitySrc).toContain(
      "const CASE_TYPES = ['Used Car Purchase', 'Used Car Refinance Up', 'Used Car BT/Top Up'];"
    );
  });
});
