import { API_URL, getAuthHeaders } from "@/lib/api";
import React, { ReactNode, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Building2, Calculator, Car, CreditCard, Database, FilePlus, FileText, Folder, Globe, LayoutDashboard, MapPin, Percent, Receipt, Search, Settings, Shield, ShieldCheck, UserCheck, UserPlus, Users, Wallet, Zap } from 'lucide-react';
import Navbar from './Navbar';
import { ScaledTopBar } from './PartnerTopBar';
import DashboardLayoutBefore from '@/design-before/DashboardLayout';
import { useIsDesktop } from '@/hooks/use-mobile';
import { usePermission } from "@/hooks/usePermission";



export interface NavItem {
  label: string;
  path?: string;
  icon: ReactNode;
  roles: UserRole[];
  permission?: string;
  children?: {
    label: string;
    path: string;
    icon?: ReactNode;
    roles: UserRole[];
    permission?: string;
  }[];
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', path: '/dashboard', icon: <LayoutDashboard size={18} />, roles: ['admin', 'manager', 'sales_manager'] },
  { label: 'Dashboard', path: '/loan-ops/dashboard', icon: <LayoutDashboard size={18} />, roles: ['loan_operations'] },
  { label: 'Dashboard', path: '/ops/dashboard', icon: <LayoutDashboard size={18} />, roles: ['operation_team', 'ops_team'] },
  { label: 'Leads', path: '/ops/leads', icon: <FileText size={18} />, roles: ['operation_team'] },
  { label: 'API Tools', path: '/ops/api-tools', icon: <Database size={18} />, roles: ['operation_team'] },
  {
    label: 'Leads & Loans', icon: <Folder size={18} />, roles: ['admin', 'manager', 'sales_manager', 'loan_operations'],
    children: [
      { label: 'Generate New Lead', path: '/loan', icon: <FilePlus size={16} />, roles: ['admin', 'manager', 'sales_manager', 'loan_operations'] },
      { label: 'Leads', path: '/leads-list', icon: <UserPlus size={16} />, roles: ['admin', 'manager', 'sales_manager', 'loan_operations'] },
      { label: 'Loan Apps', path: '/loans', icon: <FileText size={16} />, roles: ['admin', 'manager', 'sales_manager', 'loan_operations'] },
      { label: 'Offline Disbursement', path: '/offline-disbursement', icon: <FileText size={16} />, roles: ['admin', 'sales_manager', 'loan_operations'] },
    ]
  },
  { label: 'Team', path: '/team', icon: <Users size={18} />, roles: ['manager', 'sales_manager', 'operation_team', 'loan_operations'] },
  // Accountant items - expanded directly for accountant role
  { label: 'Accountant Ops Dashboard', path: '/accountant/dashboard', icon: <LayoutDashboard size={18} />, roles: ['accountant'] },
  { label: 'Operations Leads', path: '/ops/leads', icon: <Zap size={18} />, roles: ['accountant'] },
  {
    label: 'RC Limits', icon: <Wallet size={18} />, roles: ['admin', 'manager', 'sales_manager', 'operation_team', 'loan_operations', 'accountant'],
    children: [
      { label: 'Bills', path: '/rc-limits/bills', icon: <Receipt size={16} />, roles: ['admin', 'manager', 'sales_manager', 'operation_team', 'loan_operations', 'accountant'] },
      { label: 'Payment', path: '/rc-limits/payment', icon: <CreditCard size={16} />, roles: ['accountant'] }
    ]
  },
  { label: 'Folio Accounts', path: '/accountant/folio', icon: <CreditCard size={18} />, roles: ['accountant'] },
  { label: 'Payouts', path: '/payouts', icon: <Receipt size={18} />, roles: ['accountant'] },
  {
    label: 'Operations', icon: <ShieldCheck size={18} />, roles: ['admin', 'manager', 'sales_manager', 'ops_team', 'operation_team', 'loan_operations'],
    children: [
      { label: 'Credit Report', path: '/credit-reports', icon: <FileText size={16} />, roles: ['admin', 'sales_manager', 'manager', 'loan_operations'] },
      { label: 'Link Loan Finder', path: '/link-loan-finder', icon: <Shield size={16} />, roles: ['admin', 'sales_manager'] },
    ]
  },
  { label: 'PDD Management', path: '/pdd-management', icon: <FileText size={18} />, roles: ['admin', 'sales_manager', 'operation_team', 'loan_operations'] },
  {
    label: 'Find My Tool', icon: <Search size={18} />, roles: ['admin', 'manager', 'sales_manager', 'loan_operations'],
    children: [
      { label: 'Find My Lender', path: '/find-lender', icon: <MapPin size={16} />, roles: ['admin', 'manager', 'sales_manager', 'loan_operations'] },
      { label: 'Find My Eligibility', path: '/find-eligibility', icon: <Calculator size={16} />, roles: ['admin'] },
      { label: 'Find My Car Value', path: '/find-car-value', icon: <Car size={16} />, roles: ['admin', 'manager', 'sales_manager', 'loan_operations'] },
    ]
  },
  {
    label: 'Administration', icon: <Settings size={18} />, roles: ['admin', 'manager', 'sales_manager'],
    children: [
      { label: 'Reports', path: '/reports', icon: <BarChart3 size={16} />, roles: ['admin', 'manager', 'sales_manager'] },
      { label: 'Payouts', path: '/payouts', icon: <Receipt size={16} />, roles: ['admin'] },
      { label: 'Users', path: '/users', icon: <Users size={16} />, roles: ['admin', 'manager', 'sales_manager'] },
      { label: 'Banks / NBFC', path: '/banks', icon: <Building2 size={16} />, roles: ['admin'] },
      { label: 'DSA Management', path: '/brokers', icon: <UserCheck size={16} />, roles: ['admin', 'sales_manager'] },
      { label: 'Branches', path: '/branches', icon: <MapPin size={16} />, roles: ['admin', 'manager', 'sales_manager'] },
      { label: 'Product Management', path: '/product-management', icon: <Settings size={16} />, roles: ['admin'] },
      { label: 'Permissions', path: '/permissions', icon: <Settings size={16} />, roles: ['admin'] },
      { label: 'Audit Logs', path: '/audit-logs', icon: <FileText size={16} />, roles: ['admin'] },
      { label: 'Loan Compare Charges', path: '/settings/loan-comparison-charges', icon: <Percent size={16} />, roles: ['admin'] },
    ]
  },
  {
    label: 'API Management', icon: <Database size={18} />, roles: ['admin'],
    children: [
      { label: 'API Usage', path: '/admin/api-usage', icon: <Database size={16} />, roles: ['admin'] },
      { label: 'API Call Logs', path: '/admin/api-usage-logs', icon: <Database size={16} />, roles: ['admin'] },
      { label: 'API Integrations', path: '/admin/api-integrations', icon: <Globe size={16} />, roles: ['admin'] },
      { label: 'API Management', path: '/admin/api-management', icon: <Database size={16} />, roles: ['admin'] },
    ]
  },

  // Grouped version for admin only
  {
    label: 'Accountant Ops Portal', icon: <Wallet size={18} />, roles: ['admin'],
    children: [
      { label: 'Folio Accounts', path: '/accountant/folio', icon: <CreditCard size={16} />, roles: ['admin'] },
    ]
  }
];



// The pages this user may open, with the same role, permission and page-access rules the
// sidebar always used. The desktop top bar and the phone/tablet sidebar both read this list.
export function useNavItems(): NavItem[] {
  const { user } = useAuth();
  const { hasPermission } = usePermission();

  // Fetch page access permissions from system config
  const { data: pageConfigs = [] } = useQuery({
    queryKey: ["system-config"],
    enabled: !!user,
    queryFn: async () => {
      const headers = getAuthHeaders();
      const res = await fetch(`${API_URL}/config`, { headers });
      return res.ok ? res.json() : [];
    },
    staleTime: 60_000,
  });

  // Build a set of allowed paths for the current role based on saved config
  const allowedPaths = useMemo(() => {
    if (!user || user.role === "admin") return null; // admin sees everything
    const configs = pageConfigs.filter(
      (c: any) =>
        c.config_key?.startsWith(`page_access_`) &&
        c.config_key?.endsWith(`_${user.role}`),
    );
    // If no config saved yet for this role, don't restrict anything
    if (configs.length === 0) return null;
    const allowed = new Set<string>();
    configs.forEach((c: any) => {
      if (c.config_value === "true") {
        const pageKey = c.config_key
          .replace("page_access_", "")
          .replace(`_${user.role}`, "");
        const pathMap: Record<string, string> = {
          dashboard: '/dashboard', leads_list: '/leads-list', loans: '/loans',
          calling: '/calling', credit_reports: '/credit-reports', rc_limits: '/rc-limits',
          rc_limits_bills: '/rc-limits/bills', rc_limits_payment: '/rc-limits/payment',
          payouts: '/payouts', expenses: '/expenses',
          link_loan_finder: '/link-loan-finder', reports: '/reports', users: '/users',
          branches: '/branches', team: '/team', find_lender: '/find-lender',
          find_car_value: '/find-car-value', offline_disbursement: '/offline-disbursement',
        };
        if (pathMap[pageKey]) {
          allowed.add(pathMap[pageKey]);
          if (pageKey === 'dashboard') {
            allowed.add('/ops/dashboard');
            allowed.add('/loan-ops/dashboard');
          }
        }
      }
    });
    // The DSA review and DSA Management pages have no page-access key yet. The server limits what a sales
    // manager gets there, so keep them visible when a saved config would otherwise hide them.
    if (allowed.size > 0) { allowed.add('/dsa-applications'); allowed.add('/brokers'); }
    // If config exists but nothing is enabled, still don't blank out the sidebar
    return allowed.size > 0 ? allowed : null;
  }, [pageConfigs, user?.role]);

  if (!user) return [];

  const filteredNav = NAV_ITEMS.filter((item) => {
    if (user.role && !item.roles.includes(user.role)) return false;
    return true;
  }).map((item) => {
    if (item.children) {
      const children = item.children.filter((child) => {
        if (user.role && !child.roles.includes(user.role)) return false;

        if (!hasPermission(child.permission)) return false;

        if (allowedPaths && child.path && child.path !== '/loan' && !allowedPaths.has(child.path))
          return false;

        return true;
      });

      if (children.length === 0) return null;

      return {
        ...item,
        children,
      };
    }

    if (item.permission && !hasPermission(item.permission)) return null;

    if (allowedPaths && item.path && !allowedPaths.has(item.path)) return null;

    return item;
  }).filter(
    (item): item is NavItem =>
      item !== null && (!item.children || item.children.length > 0),
  );

  return filteredNav;
}

// Laptops and desktops get the top bar design; phones and tablets keep the earlier sidebar layout.
export default function DashboardLayout({ children }: { children: ReactNode }) {
  const isDesktop = useIsDesktop();
  return isDesktop ? <DesktopDashboardLayout>{children}</DesktopDashboardLayout> : <DashboardLayoutBefore>{children}</DashboardLayoutBefore>;
}

function DesktopDashboardLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const filteredNav = useNavItems();

  const isFullBleed = useMemo(() => {
    const path = location.pathname.toLowerCase();
    return (
      path === "/dashboard" ||
      path === "/" ||
      path === "/profile" ||
      path === "/leads-list" ||
      path === "/loans" ||
      path === "/add-lead" ||
      path === "/payouts" ||
      path.startsWith("/payouts") ||
      path === "/tools/emi-calculator" ||
      path.startsWith("/loans/") ||
      path.startsWith("/leads/")
    );
  }, [location.pathname]);

  const isPddManagement = location.pathname === "/pdd-management" || location.pathname.startsWith("/pdd-management/");

  if (!user) return null;

  const navTitle = location.pathname.endsWith("dashboard")
    ? `Welcome, ${user.name || "User"}`
    : undefined;

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-[#f4f8fd]">
      <div className={`flex-1 flex flex-col min-h-0 overflow-hidden relative ${isFullBleed ? "bg-[#f4f8fd]" : "bg-background"}`}>
        {/* Above page content and sticky table heads (z-40), below dialogs (z-50). */}
        <div className="relative z-[45]">
          <ScaledTopBar />
          <Navbar title={navTitle} slim showNotifications={false} showProfile={false} showTimeline={true} showExport={true} navigation={filteredNav} />
        </div>

        <main className={`flex-1 overflow-x-hidden ${isPddManagement ? "overflow-y-auto pb-20 md:overflow-hidden md:flex md:flex-col md:pt-0 md:pb-1" : "overflow-y-auto pb-20 md:pb-3"} ${isFullBleed ? "pt-0" : isPddManagement ? "pt-4 md:pt-0" : "pt-4"}`}>
          <div className={`animate-fade-in w-full ${isFullBleed ? "pl-6 pt-6 pr-6 m-0" : isPddManagement ? "page-container py-4 md:py-0 md:flex-1 md:min-h-0 md:flex md:flex-col" : "page-container py-4 xl:py-5"}`}>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
