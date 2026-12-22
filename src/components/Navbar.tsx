import React, { useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useAuth, UserRole } from '@/contexts/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { getDashboardPath, ROLE_LABELS } from '@/lib/auth';
import { API_URL, getAuthHeaders } from '@/lib/api';
import { Download, LogOut, Eye, Share2, UserCircle, ArrowLeft } from 'lucide-react';
import NotificationBell from './NotificationBell';
import RoleSwitchButton from './RoleSwitchButton';
import { useDashboardContextSafe } from '@/contexts/DashboardContext';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from '@/components/ui/breadcrumb';

interface RouteCrumb {
  label: string;
  path?: string;
}

interface BreadcrumbNavItem extends RouteCrumb {
  children?: readonly RouteCrumb[];
}

const rcLimitsCrumb = { label: 'RC Limits', path: '/rc-limits' };

function getPageBreadcrumbs(path: string, userRole?: string): RouteCrumb[] {
  
  if (path === "/dashboard" || path === "/ops/dashboard" || path === "/loan-ops/dashboard") {
    return [{ label: "Dashboard", path: path }];
  }
  if (path === "/profile") {
    return [{ label: "Profile", path: "/profile" }];
  }
  
  const leadsLoansPath = '/loan';

  // Leads & Loans
  if (path === "/loan") {
    return [
      { label: "Leads & Loans", path: leadsLoansPath },
      { label: "Generate New Lead", path: "/loan" }
    ];
  }
  if (path === "/leads-list") {
    return [
      { label: "Leads & Loans", path: leadsLoansPath },
      { label: "Leads", path: "/leads-list" }
    ];
  }
  if (path === "/add-lead") {
    return [
      { label: "Leads & Loans", path: leadsLoansPath },
      { label: "Leads", path: "/leads-list" },
      { label: "Add Lead", path: "/add-lead" }
    ];
  }
  if (path.startsWith("/leads/")) {
    return [
      { label: "Leads & Loans", path: leadsLoansPath },
      { label: "Leads", path: "/leads-list" },
      { label: "Lead Details" }
    ];
  }
  if (path === "/loans") {
    if (userRole === 'loan_operations') {
      return [{ label: "Loan Apps", path: "/loans" }];
    }
    return [
      { label: "Leads & Loans", path: leadsLoansPath },
      { label: "Loan Apps", path: "/loans" }
    ];
  }
  if (path === "/loans/new") {
    if (userRole === 'loan_operations') {
      return [
        { label: "Loan Apps", path: "/loans" },
        { label: "New Loan", path: "/loans/new" }
      ];
    }
    return [
      { label: "Leads & Loans", path: leadsLoansPath },
      { label: "Loan Apps", path: "/loans" },
      { label: "New Loan", path: "/loans/new" }
    ];
  }
  if (path === "/loans/login-details") {
    if (userRole === 'loan_operations') {
      return [
        { label: "Loan Apps", path: "/loans" },
        { label: "Login Details", path: "/loans/login-details" }
      ];
    }
    return [
      { label: "Leads & Loans", path: leadsLoansPath },
      { label: "Loan Apps", path: "/loans" },
      { label: "Login Details", path: "/loans/login-details" }
    ];
  }
  if (path.startsWith("/loans/edit/")) {
    if (userRole === 'loan_operations') {
      return [
        { label: "Loan Apps", path: "/loans" },
        { label: "Edit Loan" }
      ];
    }
    return [
      { label: "Leads & Loans", path: leadsLoansPath },
      { label: "Loan Apps", path: "/loans" },
      { label: "Edit Loan" }
    ];
  }
  if (path.startsWith("/rc-limits/bills/ledger/") || path.startsWith("/rc-limits/ledger/") || path.startsWith("/rc-ledger/")) {
    return [
      rcLimitsCrumb,
      { label: "Bills", path: "/rc-limits/bills" },
      { label: "Payment Request" }
    ];
  }
  if (path.startsWith("/loans/") && path.endsWith("/payments")) {
    if (userRole === 'loan_operations') {
      return [
        rcLimitsCrumb,
        { label: "Bills", path: "/rc-limits/bills" },
        { label: "Payment Request" }
      ];
    }
    return [
      { label: "Leads & Loans", path: leadsLoansPath },
      { label: "Loan Apps", path: "/loans" },
      { label: "Payment Request" }
    ];
  }
  if (path.startsWith("/loans/")) {
    if (userRole === 'loan_operations') {
      return [
        { label: "Loan Apps", path: "/loans" },
        { label: "Loan Details" }
      ];
    }
    return [
      { label: "Leads & Loans", path: leadsLoansPath },
      { label: "Loan Apps", path: "/loans" },
      { label: "Loan Details" }
    ];
  }
  if (path === "/offline-disbursement") {
    return [
      { label: "Leads & Loans", path: leadsLoansPath },
      { label: "Offline Disbursement", path: "/offline-disbursement" }
    ];
  }

  // Team
  if (path === "/team") {
    return [{ label: "Team", path: "/team" }];
  }

  // Operations
  if (path === "/calling") {
    return [
      { label: "Operations", path: "/calling" },
      { label: "Calling", path: "/calling" }
    ];
  }
  if (path === "/credit-reports") {
    return [
      { label: "Operations", path: "/calling" },
      { label: "Credit Report", path: "/credit-reports" }
    ];
  }
  if (path === "/rc-limits") {
    return [rcLimitsCrumb];
  }
  if (path === "/rc-limits/bills") {
    return [
      rcLimitsCrumb,
      { label: "Bills", path: "/rc-limits/bills" }
    ];
  }
  if (path === "/rc-limits/payment") {
    return [
      rcLimitsCrumb,
      { label: "Payment", path: "/rc-limits/payment" }
    ];
  }
  if (path === "/payouts") {
    return [
      { label: "Payouts", path: "/payouts" }
    ];
  }
  if (path === "/expenses") {
    return [
      { label: "Expenses", path: "/expenses" }
    ];
  }

  if (path === "/link-loan-finder") {
    return [
      { label: "Operations", path: "/credit-reports" },
      { label: "Link Loan Finder", path: "/link-loan-finder" }
    ];
  }

  // Find My Tool
  if (path === "/find-lender") {
    return [
      { label: "Find My Tool", path: "/find-lender" },
      { label: "Find My Lender", path: "/find-lender" }
    ];
  }
  if (path === "/find-eligibility") {
    return [
      { label: "Find My Tool", path: "/find-lender" },
      { label: "Find My Eligibility", path: "/find-eligibility" }
    ];
  }
  if (path === "/find-car-value") {
    return [
      { label: "Find My Tool", path: "/find-lender" },
      { label: "Find My Car Value", path: "/find-car-value" }
    ];
  }

  // Administration
  if (path === "/reports") {
    return [
      { label: "Administration", path: "/reports" },
      { label: "Reports", path: "/reports" }
    ];
  }
  if (path === "/users") {
    return [
      { label: "Administration", path: "/reports" },
      { label: "Users", path: "/users" }
    ];
  }
  if (path === "/banks") {
    return [
      { label: "Administration", path: "/reports" },
      { label: "Banks / NBFC", path: "/banks" }
    ];
  }
  // DSA Applications is opened from DSA Management.
  if (path === "/dsa-applications" || path.startsWith("/dsa-applications/")) {
    return [
      { label: "Administration", path: "/reports" },
      { label: "DSA Management", path: "/brokers" },
      { label: "DSA Applications", path: "/dsa-applications" }
    ];
  }
  if (path === "/brokers") {
    return [
      { label: "Administration", path: "/reports" },
      { label: "DSA Management", path: "/brokers" }
    ];
  }
  if (path === "/branches") {
    return [
      { label: "Administration", path: "/reports" },
      { label: "Branches", path: "/branches" }
    ];
  }
  if (path === "/permissions") {
    return [
      { label: "Administration", path: "/reports" },
      { label: "Permissions", path: "/permissions" }
    ];
  }
  if (path === "/audit-logs") {
    return [
      { label: "Administration", path: "/reports" },
      { label: "Audit Logs", path: "/audit-logs" }
    ];
  }
  if (path === "/settings/loan-comparison-charges" || path === "/admin/loan-comparison-charges") {
    return [
      { label: "Administration", path: "/reports" },
      { label: "Loan Comparison Charges", path: "/settings/loan-comparison-charges" }
    ];
  }
  if (path === "/admin/api-usage") {
    return [
      { label: "API Management", path: "/admin/api-management" },
      { label: "API Usage", path: "/admin/api-usage" }
    ];
  }
  if (path === "/admin/api-usage-logs") {
    return [
      { label: "API Management", path: "/admin/api-management" },
      { label: "API Call Logs", path: "/admin/api-usage-logs" }
    ];
  }
  if (path === "/admin/api-integrations") {
    return [
      { label: "API Management", path: "/admin/api-management" },
      { label: "API Integrations", path: "/admin/api-integrations" }
    ];
  }
  if (path === "/admin/api-management") {
    return [
      { label: "API Management", path: "/admin/api-management" },
      { label: "API Management", path: "/admin/api-management" }
    ];
  }

  // Accountant Portal
  if (path === "/accountant/dashboard") {
    return [
      { label: "Accountant Ops Portal", path: "/accountant/dashboard" },
      { label: "Dashboard", path: "/accountant/dashboard" }
    ];
  }
  if (path === "/accountant/payments") {
    return [
      { label: "Accountant Ops Portal", path: "/accountant/dashboard" },
      { label: "Payments & Approvals", path: "/accountant/payments" }
    ];
  }
  if (path === "/accountant/disbursement-ledger") {
    return [
      { label: "Accountant Ops Portal", path: "/accountant/dashboard" },
      { label: "Disbursement Ledger", path: "/accountant/disbursement-ledger" }
    ];
  }
  if (path === "/accountant/folio") {
    return [
      { label: "Accountant Ops Portal", path: "/accountant/dashboard" },
      { label: "Bill Accounts", path: "/accountant/folio" }
    ];
  }
  if (path === "/accountant/folio-details") {
    return [
      { label: "Accountant Ops Portal", path: "/accountant/dashboard" },
      { label: "Bill Accounts", path: "/accountant/folio" },
      { label: "Folio Details", path: "/accountant/folio-details" }
    ];
  }
  if (path === "/accountant/bank-accounts") {
    return [
      { label: "Accountant Ops Portal", path: "/accountant/dashboard" },
      { label: "Bank Accounts", path: "/accountant/bank-accounts" }
    ];
  }
  if (path === "/payouts") {
    return [
      { label: userRole === 'accountant' ? "Accountant Ops Portal" : "Administration", path: userRole === 'accountant' ? "/accountant/dashboard" : "/reports" },
      { label: "Payouts", path: "/payouts" }
    ];
  }

  // Operation Team custom
  if (path === "/ops/leads") {
    return [{ label: "Leads", path: "/ops/leads" }];
  }
  if (path === "/ops/api-tools") {
    return [{ label: "API Tools", path: "/ops/api-tools" }];
  }
  if (path.startsWith("/ops/loans/")) {
    return [
      userRole === 'loan_operations' ? { label: "Loan Apps", path: "/loans" } : { label: "Leads", path: "/ops/leads" },
      { label: "Loan Details" }
    ];
  }

  const segment = path.split("/").pop() || "";
  const label = segment.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  return [{ label: label || "Dashboard" }];
}

function getBreadcrumbs(
  pathname: string,
  role?: string,
  navigation?: readonly BreadcrumbNavItem[],
): RouteCrumb[] {
  const path = pathname.replace(/\/+$/, "") || "/";
  const dashboard = { label: "Dashboard", path: getDashboardPath(role) };
  if (path === "/" || path === dashboard.path) return [dashboard];

  // Prefer the role's actual menu structure for pages with a visible menu entry.
  for (const item of navigation ?? []) {
    const child = item.children?.find((entry) => entry.path === path);
    if (child) {
      const section = item.label === rcLimitsCrumb.label
        ? rcLimitsCrumb
        : { label: item.label, path: item.path };
      return [dashboard, section, child];
    }
    if (item.path === path) return [dashboard, item];
  }

  return [dashboard, ...getPageBreadcrumbs(path, role)];
}

interface NavbarProps {
  title?: string;
  showTimeline?: boolean;
  showExport?: boolean;
  showNotifications?: boolean;
  showProfile?: boolean;
  navigation?: readonly BreadcrumbNavItem[];
  selectedManager?: number | null;
  onManagerChange?: (managerId: number | null) => void;
}

export default function Navbar({
  title,
  showTimeline = true,
  showExport = true,
  showNotifications = true,
  showProfile = true,
  navigation,
  selectedManager,
  onManagerChange
}: NavbarProps) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const mobileProfileRef = React.useRef<HTMLDivElement>(null);
  const desktopProfileRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        (!mobileProfileRef.current || !mobileProfileRef.current.contains(target)) &&
        (!desktopProfileRef.current || !desktopProfileRef.current.contains(target))
      ) {
        setProfileOpen(false);
      }
    };
    if (profileOpen) {
      // Use a small delay to prevent the same click that opened the menu from closing it
      const timer = setTimeout(() => {
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('touchstart', handleClickOutside);
      }, 50);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [profileOpen]);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // State for mobile 'More' menu
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const dashboardContext = useDashboardContextSafe();


  // Fetch managers list for admin
  const { data: managers = [] } = useQuery({
    queryKey: ['sales-managers'],
    queryFn: async () => {
      try {
        const response = await fetch(`${API_URL}/users/by-role?roles=sales_manager`, {
          headers: getAuthHeaders()
        });
        if (!response.ok) return [];
        return await response.json();
      } catch {
        return [];
      }
    },
    enabled: user?.role === 'admin',
  });

  // Listen to sidebar collapse state from localStorage or context
  React.useEffect(() => {
    const checkSidebarState = () => {
      const collapsed = localStorage.getItem('sidebarCollapsed') === 'true';
      setSidebarCollapsed(collapsed);
    };
    checkSidebarState();
    window.addEventListener('storage', checkSidebarState);
    return () => window.removeEventListener('storage', checkSidebarState);
  }, []);

  if (!user) return null;

  const initials = user.name
    ? user.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
    : user.email.slice(0, 2).toUpperCase();

  const handleLogout = async () => {
    if (await logout()) navigate('/login');
  };

  const isDashboard = location.pathname === '/dashboard';

  const breadcrumbs = getBreadcrumbs(location.pathname, user.role, navigation);
  const path = location.pathname.toLowerCase();
  const isLeadsPage = path === '/leads-list' ||
    path === '/ops/leads' ||
    path === '/add-lead' ||
    path.startsWith('/leads/');

  return (
    <header className={`sticky top-0 w-full border-b border-white/20 dark:border-white/5 justify-between px-3 lg:px-5 gap-2 lg:gap-4 shrink-0 shadow-sm z-[110] bg-white dark:bg-gray-900 backdrop-blur-sm transition-all duration-300 ${
      isLeadsPage
        ? 'hidden lg:flex lg:flex-row lg:items-center lg:h-14'
        : 'flex flex-col h-24 lg:flex-row lg:items-center lg:h-14'
    }`}>
      
      {/* MOBILE HEADER (lg:hidden) */}
      <div className="flex lg:hidden items-center justify-between w-full">
        <div className="flex items-center gap-3">
          {location.pathname !== '/dashboard' && location.pathname !== '/' && (
            <button 
              onClick={() => navigate(-1)}
              className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center text-slate-600 hover:bg-slate-100 border border-slate-100 transition-colors"
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <h1 className="text-base font-bold text-slate-800 dark:text-white capitalize">
            {location.pathname === '/dashboard' || location.pathname === '/' 
              ? 'Dashboard' 
              : (breadcrumbs[breadcrumbs.length - 1]?.label || 'Finonest')
            }
          </h1>
        </div>

        {showProfile && (
          <div className="relative" ref={mobileProfileRef}>
            <button
              onClick={() => setProfileOpen(!profileOpen)}
              className="w-8 h-8 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600 font-bold text-xs shadow-sm border border-indigo-100 hover:bg-indigo-100 transition-all"
            >
              {initials}
            </button>
            {profileOpen && (
              <>
                <div className="fixed inset-0 z-[115]" onClick={() => setProfileOpen(false)} />
                <div className="absolute right-0 top-10 w-56 glass-panel border border-slate-100 dark:border-slate-800 rounded-2xl shadow-xl z-[120] overflow-hidden transform origin-top-right transition-all backdrop-blur-2xl bg-white dark:bg-gray-900">
                  <div className="p-4 border-b border-slate-100 dark:border-slate-800">
                    <p className="text-sm font-bold text-slate-800 dark:text-white truncate">User Account</p>
                    <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">{user.role ? ROLE_LABELS[user.role as UserRole] : 'No role'}{(user as any).primary_role && (user as any).primary_role !== user.role ? ` · ${ROLE_LABELS[(user as any).primary_role as UserRole] || (user as any).primary_role} account` : ''}</p>
                  </div>
                  <div className="p-2">
                    <button
                      onClick={() => {
                        navigate('/profile');
                        setProfileOpen(false);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-3 text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-all"
                    >
                      <UserCircle size={18} />
                      View Profile
                    </button>
                    <RoleSwitchButton onBeforeSwitch={() => setProfileOpen(false)} />
                    <button
                      onClick={async (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setProfileOpen(false);
                        await handleLogout();
                      }}
                      className="w-full flex items-center gap-3 px-4 py-3 text-sm font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-700 dark:hover:text-red-300 rounded-xl transition-all"
                      title="Logout"
                    >
                      <LogOut size={18} />
                      Logout
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* DESKTOP HEADER (hidden lg:flex) */}
      <div className="hidden lg:flex flex-1 items-center justify-between w-full min-w-0 gap-2 lg:gap-4">
        {/* Dashboard title or current page hierarchy */}
        <div className="flex-1 min-w-0 flex items-center overflow-hidden py-1">
          {isDashboard && title ? (
            <h1 className="text-xs sm:text-sm lg:text-base font-bold text-foreground truncate">
              {title}
            </h1>
          ) : (
            <Breadcrumb className="min-w-0 overflow-x-auto scrollbar-none py-1">
              <BreadcrumbList className="flex-nowrap whitespace-nowrap font-semibold sm:gap-1.5">
                {breadcrumbs.map((crumb, idx) => {
                  const isLast = idx === breadcrumbs.length - 1;
                  return (
                    <React.Fragment key={`${idx}-${crumb.label}`}>
                      {idx > 0 && <BreadcrumbSeparator className="shrink-0 text-muted-foreground/60" />}
                      <BreadcrumbItem className="shrink-0">
                        {isLast ? (
                          <span aria-current="page" className="font-bold text-foreground">{crumb.label}</span>
                        ) : crumb.path ? (
                          <BreadcrumbLink asChild className="hover:text-primary hover:underline underline-offset-4">
                            <Link to={crumb.path}>{crumb.label}</Link>
                          </BreadcrumbLink>
                        ) : (
                          <span>{crumb.label}</span>
                        )}
                      </BreadcrumbItem>
                    </React.Fragment>
                  );
                })}
              </BreadcrumbList>
            </Breadcrumb>
          )}
        </div>

        {/* Desktop-only side actions (Timeline, Export, Notifications, Profile) */}
        <div className="hidden lg:flex items-center gap-2 lg:gap-4 shrink-0">
          {/* Timeline & Export — dashboard only */}
          {isDashboard && dashboardContext && showTimeline && showExport && (
            <div className="flex items-center gap-2">
              {user?.role === 'admin' && (
                <select
                  value={selectedManager || ''}
                  onChange={(e) => onManagerChange?.(e.target.value ? Number(e.target.value) : null)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-200/50 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:shadow-md transition-all cursor-pointer"
                >
                  <option value="">All Sales Managers</option>
                  {managers.map((manager: any) => (
                    <option key={manager.id} value={manager.id}>
                      {manager.full_name} ({manager.user_id})
                    </option>
                  ))}
                </select>
              )}

              <select
                value={dashboardContext.timeline}
                onChange={(e) => dashboardContext.setTimeline(e.target.value)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-200/50 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:shadow-md transition-all cursor-pointer"
              >
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="this_month">This Month</option>
                <option value="last_month">Last Month</option>
                <option value="this_year">This Year</option>
                <option value="custom">Custom</option>
              </select>

              <div className="relative">
                <button
                  onClick={() => setExportMenuOpen(!exportMenuOpen)}
                  className="p-1.5 rounded-lg bg-white/80 dark:bg-gray-800 border border-gray-200/50 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:text-primary hover:shadow-md transition-all"
                  title="Export Dashboard"
                >
                  <Download size={16} />
                </button>
                {exportMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-[115]" onClick={() => setExportMenuOpen(false)} />
                    <div className="absolute right-0 top-10 w-48 glass-panel border border-white/20 dark:border-white/5 rounded-xl shadow-xl z-[120] overflow-hidden">
                      <button
                        onClick={() => {
                          dashboardContext.setIsGeneratingPDF(true);
                          setExportMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/10 transition-all border-b border-white/10"
                      >
                        <Download size={14} />
                        Download PDF
                      </button>
                      <button
                        onClick={() => {
                          dashboardContext.handleViewDashboard?.();
                          setExportMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/10 transition-all border-b border-white/10"
                      >
                        <Eye size={14} />
                        View PDF
                      </button>
                      <button
                        onClick={() => {
                          dashboardContext.handleShareDashboard?.();
                          setExportMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/10 transition-all"
                      >
                        <Share2 size={14} />
                        Share PDF
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Notifications Bell */}
          {showNotifications && (
            <div className="bg-white/80 dark:bg-gray-800 rounded-full p-1.5 shadow-sm border border-gray-200/50 dark:border-gray-700 hover:shadow-md transition-colors cursor-pointer group">
              <div className="text-gray-600 group-hover:text-primary transition-colors">
                <NotificationBell />
              </div>
            </div>
          )}

          {/* Profile Avatar */}
          {showProfile && (
            <div className="relative" ref={desktopProfileRef}>
              <button
                onClick={() => setProfileOpen(!profileOpen)}
                className="w-8 h-8 rounded-full bg-white dark:bg-gray-800 flex items-center justify-center text-primary font-bold text-xs shadow-sm border border-gray-200/50 dark:border-gray-700 hover:shadow-md transition-all"
              >
                {initials}
              </button>
              {profileOpen && (
                <>
                  <div className="absolute right-0 top-12 lg:top-14 w-56 glass-panel border border-white/20 dark:border-white/5 rounded-2xl shadow-xl z-[120] overflow-hidden transform origin-top-right transition-all backdrop-blur-2xl bg-white/10 dark:bg-black/20">
                    <div className="p-4 border-b border-white/10">
                      <p className="text-sm font-bold text-gray-900 dark:text-white truncate">User Account</p>
                      <p className="text-xs font-semibold text-primary dark:text-primary">{user.role ? ROLE_LABELS[user.role as UserRole] : 'No role'}{(user as any).primary_role && (user as any).primary_role !== user.role ? ` · ${ROLE_LABELS[(user as any).primary_role as UserRole] || (user as any).primary_role} account` : ''}</p>
                    </div>
                    <div className="p-2">
                      {location.pathname !== '/dashboard' && (
                        <button
                          onClick={() => {
                            navigate(-1);
                            setProfileOpen(false);
                          }}
                          className="w-full flex items-center gap-3 px-4 py-3 text-sm font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/10 rounded-xl transition-all"
                        >
                          <ArrowLeft size={18} />
                          Back
                        </button>
                      )}
                      <button
                        onClick={() => {
                          navigate('/profile');
                          setProfileOpen(false);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-3 text-sm font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/10 rounded-xl transition-all"
                      >
                        <UserCircle size={18} />
                        View Profile
                      </button>
                      <RoleSwitchButton onBeforeSwitch={() => setProfileOpen(false)} />
                      <button
                        onClick={async (e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setProfileOpen(false);
                          await handleLogout();
                        }}
                        className="w-full flex items-center gap-3 px-4 py-3 text-sm font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-700 dark:hover:text-red-300 rounded-xl transition-all"
                      >
                        <LogOut size={18} />
                        Logout
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
