// Coverage rules of the branch form (Figma "Review guide"): a km geolimit, a serviceable map area,
// or both. At least one is required; with both, the customer must match both.
import { titleCase, zoneName, type ServiceArea } from '@/components/serviceAreaUtils';

export const hasIncludeArea = (a: ServiceArea) =>
  Boolean(a.include_states.length || a.include_cities.length || a.include_polygons.length || a.include_pincodes.length);

/** "Jaipur district · 2 selected map areas" */
export function includeSummary(a: ServiceArea): string {
  const names = [
    ...a.include_states.map(titleCase),
    ...a.include_cities.map(c => c.name),
    ...a.include_polygons.map((z, i) => zoneName(z, i)),
    ...a.include_pincodes,
  ];
  if (names.length === 0) return 'No area selected';
  return `${names[0]} · ${names.length} selected map area${names.length === 1 ? '' : 's'}`;
}

/** Null when the coverage is valid, else the message shown in red. */
export function coverageProblem(km: number, hasArea: boolean): string | null {
  return km > 0 || hasArea ? null : 'Set a geolimit greater than 0 km or select a serviceable area on the map to save this branch.';
}

export function coverageSummary(km: number, hasArea: boolean, branchName: string): string {
  if (km > 0 && hasArea) return `Within ${km} km of ${branchName} and inside the map area`;
  if (km > 0) return `Within ${km} km of ${branchName}`;
  if (hasArea) return 'Selected map area only';
  return 'No coverage';
}
