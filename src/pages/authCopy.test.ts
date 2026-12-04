import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const FORBIDDEN_LOAN_COPY = /\b(Personal Loans?|Home Loans?|Business Loans?|Gold Loans?|Loan Against Property)\b/i;
const EXPECTED_CAR_COPY = 'Earn more with Finonest by offering Used Car Loans and New Car Loans';

describe('LC-01 internal auth pages expose only car-loan marketing copy', () => {
  it('Login.tsx uses car-loan copy without Personal/Home/Business loan copy and keeps MPIN copy intact', () => {
    const loginSrc = fs.readFileSync(path.resolve(__dirname, './Login.tsx'), 'utf8');
    expect(loginSrc).toContain(EXPECTED_CAR_COPY);
    expect(loginSrc).not.toMatch(FORBIDDEN_LOAN_COPY);
    expect(loginSrc).toContain('Enter your 4-digit MPIN to log in and keep your account safe and secure.');
  });

  it('Signup.tsx uses car-loan copy without Personal/Home/Business loan copy', () => {
    const signupSrc = fs.readFileSync(path.resolve(__dirname, './Signup.tsx'), 'utf8');
    expect(signupSrc).toContain(EXPECTED_CAR_COPY);
    expect(signupSrc).not.toMatch(FORBIDDEN_LOAN_COPY);
  });
});
