import { describe, it, expect } from 'vitest';
import { subproductsOf, lenderHasProduct, lenderProducts, tokenProductKey } from './productCatalog';
import { coverageProblem, coverageSummary, includeSummary, hasIncludeArea } from './branchCoverage';
import { EMPTY_AREA } from '@/components/serviceAreaUtils';

const ALL_CAR = 'New Car Purchase, Used Car Purchase, Used Car Refinance Up, Used Car BT/Top Up';

describe('product catalog (mirror of the backend)', () => {
  it('reads subproducts per product from the branch product list', () => {
    expect(subproductsOf(ALL_CAR, 'used_car')).toEqual(['purchase', 'refinance', 'bt_topup']);
    expect(subproductsOf(ALL_CAR, 'new_car')).toEqual(['purchase']);
    expect(subproductsOf('CV/CE Purchase, CV/CE BT/Top Up', 'cv_ce')).toEqual(['purchase', 'bt_topup']);
    expect(subproductsOf('CV/CE Refinance', 'used_car')).toEqual([]);
    expect(tokenProductKey('Personal Loan - Fresh')).toBeNull();
  });

  it('finds the lender products in banks.subcategory, old and new spellings', () => {
    expect(lenderHasProduct(['Used Car'], 'used_car')).toBe(true);
    expect(lenderHasProduct(['New Car Loan'], 'new_car')).toBe(true);
    expect(lenderHasProduct(['CV/CE Loan'], 'cv_ce')).toBe(true);
    expect(lenderHasProduct(['Personal'], 'used_car')).toBe(false);
    expect(lenderProducts(null).map(p => p.key)).toEqual([]);
  });
});

describe('branch coverage', () => {
  it('needs a geolimit or a map area', () => {
    expect(coverageProblem(0, false)).toMatch(/geolimit greater than 0 km/);
    expect(coverageProblem(50, false)).toBeNull();
    expect(coverageProblem(0, true)).toBeNull();
  });

  it('summarises the coverage', () => {
    expect(coverageSummary(50, false, 'Jaipur Main')).toBe('Within 50 km of Jaipur Main');
    expect(coverageSummary(0, true, 'Jaipur Main')).toBe('Selected map area only');
    const area = { ...EMPTY_AREA, include_polygons: [{ name: 'Jaipur district', points: [] }], include_pincodes: ['302021'] };
    expect(hasIncludeArea(area)).toBe(true);
    expect(includeSummary(area)).toBe('Jaipur district · 2 selected map areas');
    expect(hasIncludeArea({ ...EMPTY_AREA, exclude_pincodes: ['302020'] })).toBe(false);
  });
});
