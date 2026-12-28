// Role labels (used across the app)
export type UserRole = 'admin' | 'ops_team' | 'operation_team' | 'loan_operations' | 'manager' | 'sales_manager' | 'dsa' | 'team_leader' | 'executive' | 'accountant' | 'branch_manager';

export const REJOIN_PREFERENCE_LABELS = {
  individual_dsa: 'Join as an Individual Executive',
  same_team: 'Continue under the same DSA / Branch Manager',
};
export type RejoinPreference = keyof typeof REJOIN_PREFERENCE_LABELS;

// The fields the check reads; a logged-in user (AppUser) fits it.
type ExecutiveCheckUser = {
  role?: string | null;
  dsa_id?: unknown;
  manager_role?: string | null;
  reporting_to?: unknown;
  is_individual_executive?: boolean | null;
} | null | undefined;

export function isIndividualExecutiveUser(user: ExecutiveCheckUser): boolean {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase().trim();
  if (role !== 'executive' && role !== 'advisor') return false;
  if (user.dsa_id != null) return false;
  const managerRole = String(user.manager_role || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (user.reporting_to != null && managerRole !== 'sales_manager') return false;
  if (typeof user.is_individual_executive === 'boolean') {
    return user.is_individual_executive;
  }
  // An assigned executive needs the server's full hierarchy decision.
  return user.reporting_to === null && user.dsa_id === null;
}

export function getDashboardPath(role?: string) {
  switch (role) {
    case 'loan_operations': return '/loan-ops/dashboard';
    case 'accountant': return '/accountant/dashboard';
    case 'operation_team':
    case 'ops_team':
    case 'ops': return '/ops/dashboard';
    default: return '/dashboard';
  }
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'L1 - Admin',
  ops_team: 'L2 - RTO Ops',
  operation_team: 'L2 - RTO Ops',
  loan_operations: 'L2 - Loan Operations (Ops)',
  manager: 'L3 - Manager',
  sales_manager: 'L3 - Sales Manager',
  branch_manager: 'L4 - Branch Manager',
  dsa: 'L4 - DSA',
  team_leader: 'L5 - Team Leader',
  executive: 'L6 - Executive',
  accountant: 'L6 - Accountant Ops'
};
