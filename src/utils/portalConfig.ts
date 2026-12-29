// Utility for multi-portal detection, allowed roles, and local portal switching

export type PortalType = 'admin' | 'sales' | 'ops';

export interface PortalMeta {
  id: PortalType;
  title: string;
  tagline: string;
  badge: string;
  allowedRoles: string[];
}

export const PORTALS: Record<PortalType, PortalMeta> = {
  admin: {
    id: 'admin',
    title: 'Finonest Admin Portal',
    tagline: 'Super Administration & Master Control',
    badge: 'bg-red-500/10 text-red-600 border-red-200',
    allowedRoles: ['admin', 'super_admin'],
  },
  sales: {
    id: 'sales',
    title: 'Finonest Sales Hub',
    tagline: 'Sales Management, Branch & Team Oversight',
    badge: 'bg-blue-500/10 text-blue-600 border-blue-200',
    allowedRoles: ['sales_manager', 'manager'],
  },
  ops: {
    id: 'ops',
    title: 'Finonest Operations & Accounts',
    tagline: 'Underwriting Desk, Loans, Disbursements & Tally',
    badge: 'bg-emerald-500/10 text-emerald-600 border-emerald-200',
    allowedRoles: ['operation_team', 'ops_team', 'loan_operations', 'accountant'],
  },
};

// Roles that belong strictly to the Field Portal (App-Frontend / app.finonest.com)
export const FIELD_ROLES = ['dsa', 'branch_manager', 'team_leader', 'executive', 'employee', 'advisor'];

const STAGING_PORTAL_ORIGINS = new Set([
  'https://admin.finonest.org',
  'https://sales.finonest.org',
  'https://ops.finonest.org',
  'https://staging.finonest.org',
]);

/**
 * Detect the active portal based strictly on subdomain hostname
 * Works for local (admin.localhost), staging (admin.finonest.org), and production (admin.finonest.com)
 * Returns null if the hostname is not an authorized portal subdomain.
 */
export function getCurrentPortal(): PortalType | null {
  if (typeof window !== 'undefined') {
    const { hostname, origin } = window.location;
    if (
      hostname === 'admin.localhost' ||
      origin === 'https://admin.finonest.com' ||
      origin === 'https://admin.finonest.org'
    ) {
      return 'admin';
    }
    if (
      hostname === 'sales.localhost' ||
      origin === 'https://sales.finonest.com' ||
      origin === 'https://sales.finonest.org'
    ) {
      return 'sales';
    }
    if (
      hostname === 'ops.localhost' ||
      hostname === 'operation.localhost' ||
      origin === 'https://ops.finonest.com' ||
      origin === 'https://ops.finonest.org'
    ) {
      return 'ops';
    }

    // Query override fallback ONLY on bare localhost / 127.0.0.1 for local testing
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      const params = new URLSearchParams(window.location.search);
      const queryPortal = params.get('portal')?.toLowerCase() as PortalType;
      if (queryPortal && PORTALS[queryPortal]) {
        return queryPortal;
      }
    }
  }

  // Strict Zero-Trust: If not explicitly authorized, do NOT fallback to admin!
  return null;
}

/**
 * Switch dev portal for local testing
 */
export function setDevPortal(portal: PortalType) {
  if (typeof window !== 'undefined') {
    localStorage.setItem('finonest_dev_portal', portal);
    window.location.reload();
  }
}

/**
 * Validate if a role is permitted on the current portal
 */
export function isRoleAllowedOnCurrentPortal(role?: string | null): boolean {
  if (!role) return false;
  const currentPortal = getCurrentPortal();
  if (!currentPortal) return false;
  const allowed = PORTALS[currentPortal]?.allowedRoles || [];
  return allowed.includes(role.toLowerCase());
}

/**
 * Find which portal a role belongs to
 */
export function getRecommendedPortalForRole(role?: string | null): { portal: PortalType | 'field'; domain: string; name: string } {
  const r = (role || '').toLowerCase();
  const isStaging = typeof window !== 'undefined' && STAGING_PORTAL_ORIGINS.has(window.location.origin);
  const fieldHost = isStaging ? 'staging.finonest.org' : 'app.finonest.com';
  const adminHost = isStaging ? 'admin.finonest.org' : 'admin.finonest.com';
  const salesHost = isStaging ? 'sales.finonest.org' : 'sales.finonest.com';
  const opsHost = isStaging ? 'ops.finonest.org' : 'ops.finonest.com';

  if (FIELD_ROLES.includes(r)) {
    return { portal: 'field', domain: `https://${fieldHost}`, name: `Field / Partner App (${fieldHost})` };
  }
  if (PORTALS.admin.allowedRoles.includes(r)) {
    return { portal: 'admin', domain: `https://${adminHost}`, name: `Admin Portal (${adminHost})` };
  }
  if (PORTALS.sales.allowedRoles.includes(r)) {
    return { portal: 'sales', domain: `https://${salesHost}`, name: `Sales Hub (${salesHost})` };
  }
  if (PORTALS.ops.allowedRoles.includes(r)) {
    return { portal: 'ops', domain: `https://${opsHost}`, name: `Operations & Accounts (${opsHost})` };
  }

  return { portal: 'field', domain: `https://${fieldHost}`, name: 'Finonest App' };
}

