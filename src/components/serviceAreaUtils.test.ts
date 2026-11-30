import { describe, it, expect } from 'vitest';
import { parsePincodes, hasAnyRule, normalizeArea, titleCase, zoneName } from './serviceAreaUtils';

describe('serviceAreaUtils', () => {
  it('parses pasted pincodes and drops duplicates', () => {
    expect(parsePincodes('302001, 302017\n302001 ; 302021')).toEqual(['302001', '302017', '302021']);
    expect(parsePincodes('   ')).toEqual([]);
  });

  it('knows when an area has rules', () => {
    expect(hasAnyRule(normalizeArea(null))).toBe(false);
    expect(hasAnyRule(normalizeArea({ exclude_pincodes: ['302012'] }))).toBe(true);
    expect(hasAnyRule(normalizeArea({ exclude_cities: [{ place_id: 'ChIJgeJXTN9KbDkRCS7yDDrG4Qw', name: 'Jaipur', state: 'rajasthan' }] }))).toBe(true);
  });

  it('fills in missing city lists from older saved areas', () => {
    const a = normalizeArea({ include_states: ['rajasthan'] });
    expect(a.include_cities).toEqual([]);
    expect(a.exclude_cities).toEqual([]);
  });

  it('turns older unnamed zones into named ones', () => {
    const a = normalizeArea({ exclude_polygons: [[[1, 2], [3, 4], [5, 6]], { name: 'Sri Ganganagar (district)', points: [[1, 2], [3, 4], [5, 7]] }] });
    expect(a.exclude_polygons.map((z, i) => zoneName(z, i))).toEqual(['Zone 1', 'Sri Ganganagar (district)']);
    expect(a.exclude_polygons[0].points).toHaveLength(3);
  });

  it('formats state names', () => {
    expect(titleCase('jammu and kashmir')).toBe('Jammu and Kashmir');
  });
});
