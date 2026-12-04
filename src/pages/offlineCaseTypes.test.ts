import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('LC-06 Internal OfflineDisbursement templates preserve car variants and Commercial Vehicle without retail loan options', () => {
  it('keeps vehicle case types including Commercial Vehicle and excludes Personal/Home/Business/Gold/LAP', () => {
    const src = fs.readFileSync(path.resolve(__dirname, './OfflineDisbursement.tsx'), 'utf8');
    expect(src).toContain("'New Car Purchase'");
    expect(src).toContain("'Used Car Purchase'");
    expect(src).toContain("'Used Car Refinance'");
    expect(src).toContain("'Used Car BT'");
    expect(src).toContain("'Used Car Top-up'");
    expect(src).toContain("'Commercial Vehicle'");
    expect(src).not.toMatch(/\b(Personal Loan|Business Loan|Home Loan|Loan Against Property|Gold Loan)\b/);
  });
});
