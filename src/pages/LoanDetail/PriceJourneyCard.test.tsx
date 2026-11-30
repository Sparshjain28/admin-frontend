// @vitest-environment jsdom
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import PriceJourneyCard from './PriceJourneyCard';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const loan = {
  application_stage: 'DISBURSED',
  stage_data: { selectedBankDetails: { roiNumeric: 15, maxLoanAmountNumeric: 165000, tenureNumeric: 48, emiNumeric: 4592 } },
  stage_history: [{ stage: 'DISBURSED', loanAmount: '211000.00', roi: '17.01', tenure: 36, updatedAt: '2026-11-20T10:00:00Z', updatedByName: 'Chanchal Chhipa' }],
};

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<PriceJourneyCard loan={loan} />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const toggle = () => container.querySelector('[data-testid="price-journey-toggle"]') as HTMLButtonElement;
const rows = () => Array.from(container.querySelectorAll('[data-testid="price-journey"] button[aria-expanded]')) as HTMLButtonElement[];

describe('PriceJourneyCard', () => {
  it('starts closed and opens from the header', () => {
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(rows()).toHaveLength(0);
    act(() => toggle().click());
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(rows()).toHaveLength(3);
    act(() => toggle().click());
    expect(rows()).toHaveLength(0);
  });

  it('shows the three levels collapsed once opened', () => {
    act(() => toggle().click());
    expect(rows()).toHaveLength(3);
    expect(container.textContent).toContain('Skipped (went straight to disbursal)');
    expect(container.textContent).not.toContain('Updated by');
    expect(rows().every(b => b.getAttribute('aria-expanded') === 'false')).toBe(true);
  });

  it('expands a row on click and collapses it again', () => {
    act(() => toggle().click());
    const disbursed = rows()[2];
    act(() => disbursed.click());
    expect(disbursed.getAttribute('aria-expanded')).toBe('true');
    expect(container.textContent).toContain('Chanchal Chhipa');
    expect(container.textContent).toContain('-12 months');
    expect(container.textContent).toContain('+2.01%');
    act(() => disbursed.click());
    expect(container.textContent).not.toContain('Chanchal Chhipa');
  });
});
