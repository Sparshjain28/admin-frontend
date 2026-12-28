import { describe, expect, it } from 'vitest';
import { approvalLevel, APPROVAL_LEVELS } from './approvalChance';

describe('approvalLevel (same as finonest.com)', () => {
  it('banks without rules go by the score and stop at High', () => {
    expect(approvalLevel('HDFC Bank', 820)).toBe(3);
    expect(approvalLevel('HDFC Bank', 700)).toBe(2);
    expect(approvalLevel('HDFC Bank', 600)).toBe(1);
    expect(approvalLevel('HDFC Bank', 450)).toBe(0);
  });

  it('banks with rules go by the cushion over their minimum score', () => {
    expect(approvalLevel('IDFC First Bank Urban', 760)).toBe(4); // 650 + 110
    expect(approvalLevel('IDFC First Bank Rural', 700)).toBe(3); // 640 + 60
    expect(approvalLevel('Hero FinCorp', 680)).toBe(2); // 650 + 30
    expect(approvalLevel('Piramal Finance', 640)).toBe(1); // 630 + 10
  });

  it('no score: rule banks Moderate, others Low', () => {
    expect(approvalLevel('Hero FinCorp', 0)).toBe(2);
    expect(approvalLevel('Axis Bank', undefined)).toBe(1);
  });

  it('a bank that prefers other profiles is one step lower, never below Very Low', () => {
    expect(approvalLevel('HDFC Bank', 820, true)).toBe(2);
    expect(approvalLevel('HDFC Bank', 400, true)).toBe(0);
  });

  it('has a label for every level', () => {
    expect(APPROVAL_LEVELS).toHaveLength(5);
  });
});
