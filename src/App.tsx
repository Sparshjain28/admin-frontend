import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { DsaFileViewerHost } from "@/pages/dsa/DsaFileViewerHost";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import React, { Suspense, lazy, useEffect, useState } from "react";
import { isCvCase } from "@/lib/cv/rules";
import { isTractorCase } from "@/lib/tractor/rules";
import { DesktopLockContext, isDesktopScreen, useIsDesktop, useIsTablet } from "@/hooks/use-mobile";
import { cleanupDigilocker } from "@/lib/digilockerCleanup";
import { AuthProvider, useAuth, type AppUser } from "@/contexts/AuthContext";
import { WEB_COOKIE_AUTH_ENABLED } from "@/lib/api";
import { useScreenshotProtection } from "@/hooks/useScreenshotProtection";
import DashboardLayout from "@/components/DashboardLayout";
const Login = lazy(() => import("@/pages/Login"));
const Signup = lazy(() => import("@/pages/Signup"));
const SSOCallback = lazy(() => import("@/pages/SSOCallback"));
const ForgotMpin = lazy(() => import("@/pages/ForgotMpin"));
const SetPermanentMpin = lazy(() => import("@/pages/SetPermanentMpin"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const MobileDashboard = lazy(() => import("@/components/MobileDashboard"));
const Loans = lazy(() => import("@/pages/Loans"));
const CreateLoan = lazy(() => import("@/pages/CreateLoan"));
const LoanLoginDetails = lazy(() => import("@/pages/LoanLoginDetails"));
const LoanDetail = lazy(() => import("@/pages/LoanDetail"));
const EditLoan = lazy(() => import("@/pages/EditLoan"));
const LoanPaymentRequest = lazy(() => import("@/pages/LoanPaymentRequest"));
const OfflineDisbursement = lazy(() => import("@/pages/OfflineDisbursement"));

const UserManagement = lazy(() => import("@/pages/UserManagement"));
const BankManagement = lazy(() => import("@/pages/BankManagement"));
const BrokerManagement = lazy(() => import("@/pages/BrokerManagement"));
const DsaPerformance = lazy(() => import("@/pages/DsaPerformance"));
const DsaProfile = lazy(() => import("@/pages/DsaProfile"));
const BranchManagement = lazy(() => import("@/pages/BranchManagement"));
const BranchManagers = lazy(() => import("@/pages/BranchManagers"));
const Commission = lazy(() => import("@/pages/Commission"));
const Reports = lazy(() => import("@/pages/Reports"));
const AddLead = lazy(() => import("@/pages/AddLead"));
const CvLead = lazy(() => import("@/pages/cv/CvLead"));
const TractorLead = lazy(() => import("@/pages/tractor/TractorLead"));
// The earlier Add Lead page: phones and tablets still use it, and new car leads on every screen.
const PartnerPageShell = lazy(() => import("@/components/PartnerTopBar").then(m => ({ default: m.PartnerPageShell })));
const ChooseLoanProduct = lazy(() => import("@/pages/ChooseLoanProduct"));
const DsaPartnerDashboard = lazy(() => import("@/pages/DsaPartnerDashboard"));
const LeadsList = lazy(() => import("@/pages/LeadsList"));
const LeadDetail = lazy(() => import("@/pages/LeadDetail"));
const FieldPermissions = lazy(() => import("@/pages/FieldPermissions"));
const DashboardPermissions = lazy(() => import("@/pages/DashboardPermissions"));
const PayoutManagement = lazy(() => import("@/pages/PayoutManagement"));
const ExpenseManagement = lazy(() => import("@/pages/ExpenseManagement"));
const SmApprovalsInbox = lazy(() => import("@/pages/sm/SmApprovalsInbox"));
const SmEarningsVerification = lazy(() => import("@/pages/sm/SmEarningsVerification"));
const RCLimitBills = lazy(() => import("@/pages/RCLimitBills"));
const RCLimitPayments = lazy(() => import("@/pages/RCLimitPayments"));
const LoanComparisonChargesPage = lazy(() => import("@/pages/LoanComparisonChargesPage"));

const AuditLogPage = lazy(() => import("@/pages/AuditLogPage"));
const TeamUsers = lazy(() => import("@/pages/TeamUsers"));
const ReactivationRequests = lazy(() => import("@/pages/ReactivationRequests"));
const LinkLoanFinder = lazy(() => import("@/pages/LinkLoanFinder"));
const FolioLedger = lazy(() => import("@/pages/FolioLedger"));
const FindMyLender = lazy(() => import("@/pages/FindMyLender"));
const FindMyEligibility = lazy(() => import("@/pages/FindMyEligibility"));
const FindMyCarValue = lazy(() => import("@/pages/FindMyCarValue"));
const AdminNearbyBranches = lazy(() => import("@/pages/AdminNearbyBranches"));
const LenderAnalysis = lazy(() => import("@/pages/LenderAnalysis"));
const AccountantDashboard = lazy(() => import("@/pages/AccountantDashboard"));
const FolioAccounts = lazy(() => import("@/pages/FolioAccounts"));
const AccountPayments = lazy(() => import("@/pages/AccountPayments"));
const DBView = lazy(() => import("@/pages/DBView"));
const BankAccounts = lazy(() => import("@/pages/BankAccounts"));
const DisbursementLedger = lazy(() => import("@/pages/DisbursementLedger"));
const RCTemplatePage = lazy(() => import("@/pages/RCTemplatePage"));
const RCTemplateViewer = lazy(() => import("@/pages/RCTemplateViewer"));
const UserProfile = lazy(() => import("@/pages/UserProfile"));
const ProfileSetup = lazy(() => import("@/pages/ProfileSetup"));
const VisitingCard = lazy(() => import("@/pages/VisitingCard"));
const Certificate = lazy(() => import("@/pages/Certificate"));
const DocsToShare = lazy(() => import("@/pages/DocsToShare"));
const EMICalculator = lazy(() => import("@/pages/EMICalculator"));
const CallingManagement = lazy(() => import("@/pages/CallingManagement"));
const StandaloneCreditReports = lazy(() => import("@/pages/StandaloneCreditReports"));
const ApiUsage = lazy(() => import("@/pages/ApiUsage"));
const AdminApiUsage = lazy(() => import("@/pages/AdminApiUsage"));
const ApiIntegrations = lazy(() => import("@/pages/ApiIntegrations"));
const OperationsLogin = lazy(() => import("@/pages/OperationsLogin"));
const OperationsDashboard = lazy(() => import("@/pages/OperationsDashboard"));
const LoanOperationsDashboard = lazy(() => import("@/pages/LoanOperationsDashboard"));
const OperationsLeads = lazy(() => import("@/pages/OperationsLeads"));
const OpsApiTools = lazy(() => import("@/pages/OpsApiTools"));
const LoansApiIntegration = lazy(() => import("@/pages/LoansApiIntegration"));
const ProductManagement = lazy(() => import("@/pages/ProductManagement"));
const PDDTracking = lazy(() => import("@/pages/PDDTracking"));
const FolioDetails = lazy(() => import("@/pages/FolioDetails"));
const DownloadDocuments = lazy(() => import("@/pages/DownloadDocuments"));
const NotFound = lazy(() => import("./pages/NotFound"));
const AccountDeletion = lazy(() => import("@/pages/AccountDeletion"));
const DsaApplications = lazy(() => import("@/pages/DsaApplications"));
import LoanSelection from "./pages/category/LoanSelection";


const queryClient = new QueryClient();

function ProtectedRoute({ children, bare = false }: { children: React.ReactNode; bare?: boolean }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center">
        <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-muted-foreground text-sm">Loading…</p>
      </div>
    </div>
  );
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'operation_team' || user.role === 'ops_team') return <Navigate to="/ops/dashboard" replace />;
  if (user.role === 'accountant') return <Navigate to="/accountant/dashboard" replace />;
  // bare: the page draws its own navigation, so it skips the sidebar layout.
  return bare ? <>{children}</> : <DashboardLayout>{children}</DashboardLayout>;
}

// DSA applications: admin, or a user the server names as a reviewer (the server checks every request too).
const canReviewDsaApps = (user: AppUser) => user.role === 'admin' || Boolean(user.can_review_dsa_applications);

function RoleProtectedRoute({ children, allowedRoles, allowUser }: { children: React.ReactNode; allowedRoles: string[]; allowUser?: (user: AppUser) => boolean }) {
  const { user, isLoading } = useAuth();

  if (isLoading) return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center">
        <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-muted-foreground text-sm">Loading…</p>
      </div>
    </div>
  );

  if (!user) return <Navigate to="/login" replace />;
  const normalizedRole = user.role?.toLowerCase() || '';
  if (!allowedRoles.includes(normalizedRole) && !allowUser?.(user)) {
    if (normalizedRole === 'loan_operations') return <Navigate to="/loan-ops/dashboard" replace />;
    if (normalizedRole === 'operation_team' || normalizedRole === 'ops_team') return <Navigate to="/ops/dashboard" replace />;
    if (normalizedRole === 'accountant') return <Navigate to="/accountant/dashboard" replace />;
    return <Navigate to="/dashboard" replace />;
  }

  return <DashboardLayout>{children}</DashboardLayout>;
}

// Laptops: admin, manager and sales manager get the field app's new dashboard (to try it out);
// on tablets the same roles get the field app's tablet home. Phones (the phone home inside the
// earlier dashboard) and the other roles keep the earlier dashboard and its redirects.
const NEW_DASHBOARD_ROLES = ['admin', 'manager', 'sales_manager'];
function DashboardHome() {
  const isDesktop = useIsDesktop();
  const isTablet = useIsTablet();
  const { user } = useAuth();
  if (isTablet && !isDesktop && user && NEW_DASHBOARD_ROLES.includes(user.role)) {
    return <ProtectedRoute><MobileDashboard layout="tablet" /></ProtectedRoute>;
  }
  return isDesktop && user && NEW_DASHBOARD_ROLES.includes(user.role) ? (
    <ProtectedRoute bare><DsaPartnerDashboard /></ProtectedRoute>
  ) : (
    <ProtectedRoute><Dashboard /></ProtectedRoute>
  );
}

function LoanTypeRoute() {
  const isDesktop = useIsDesktop();
  return isDesktop ? <Navigate to="/add-lead" replace /> : <ProtectedRoute><LoanSelection /></ProtectedRoute>;
}

// Any of these in the link means the product is known or an existing lead is being opened.
const ADD_LEAD_FORM_PARAMS = ['case_type', 'car', 'leadId', 'reapply_lead_id', 'reapply_loan', 'step', 'bankId'];

// Desktop: a new lead starts on "Choose a loan product", then the form with the top bar.
// Phones and tablets open the earlier form directly. New car keeps the earlier form everywhere.
function AddLeadRoute() {
  // Decided once, so turning a tablet does not swap the page and lose what was typed. The layout
  // around the page follows the same choice (DesktopLockContext), so it never shows half of each.
  const [isDesktop] = useState(isDesktopScreen);
  const [searchParams] = useSearchParams();
  const hasFormParams = ADD_LEAD_FORM_PARAMS.some(name => searchParams.has(name));
  if (isDesktop && !hasFormParams) {
    return <ProtectedRoute bare><PartnerPageShell><ChooseLoanProduct /></PartnerPageShell></ProtectedRoute>;
  }
  let page: React.ReactNode;
  // New car and used car: the same redesigned Add Lead page.
  if (searchParams.get('case_type') === 'new_car_purchase') {
    page = isDesktop ? <ProtectedRoute bare><PartnerPageShell><AddLead /></PartnerPageShell></ProtectedRoute> : <ProtectedRoute><AddLead compactLook /></ProtectedRoute>;
  } else if (searchParams.get('car') === 'tractor' || isTractorCase(searchParams.get('case_type'))) {
    page = isDesktop ? <ProtectedRoute bare><PartnerPageShell><TractorLead /></PartnerPageShell></ProtectedRoute> : <ProtectedRoute><TractorLead /></ProtectedRoute>;
  } else if (searchParams.get('car') === 'cv' || isCvCase(searchParams.get('case_type'))) {
    page = isDesktop ? <ProtectedRoute bare><PartnerPageShell><CvLead /></PartnerPageShell></ProtectedRoute> : <ProtectedRoute><CvLead /></ProtectedRoute>;
  } else if (isDesktop) {
    page = <ProtectedRoute bare><PartnerPageShell><AddLead /></PartnerPageShell></ProtectedRoute>;
  } else if (searchParams.get('car') !== 'used') {
    // Phones and tablets: every other Add Lead link is the Used Car flow in its phone/tablet look
    // ("car=used" marks the product; a new car draft switches itself to the new car link once it loads).
    const params = new URLSearchParams(searchParams);
    params.set('car', 'used');
    page = <Navigate to={`/add-lead?${params}`} replace />;
  } else {
    page = <ProtectedRoute><AddLead compactLook /></ProtectedRoute>;
  }
  return <DesktopLockContext.Provider value={isDesktop}>{page}</DesktopLockContext.Provider>;
}

function RoleDashboardRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  switch (user.role) {
    case 'accountant':
      return <Navigate to="/accountant/dashboard" replace />;
    case 'loan_operations':
      return <Navigate to="/loan-ops/dashboard" replace />;
    case 'operation_team':
    case 'ops_team':
      return <Navigate to="/ops/dashboard" replace />;
    default:
      return <Navigate to="/dashboard" replace />;
  }
}

function RootRedirect() {
  const { isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">Loading…</p>
        </div>
      </div>
    );
  }

  return <RoleDashboardRedirect />;
}

function LeadDetailRedirect() {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={`/loans/${id}`} replace />;
}

function AppRoutes() {
  const auth = useAuth();
  const location = useLocation();
  useScreenshotProtection();

  if (!auth.currentPortal) {
    return <NotFound />;
  }

  // Clean up any stray DigiLocker buttons that leaked into document.body on route change
  useEffect(() => {
    cleanupDigilocker();
  }, [location.pathname]);

  // Set data-role attribute on HTML element for accountant role
  React.useEffect(() => {
    if (auth.user?.role === 'accountant') {
      document.documentElement.setAttribute('data-role', 'accountant');
    } else {
      document.documentElement.removeAttribute('data-role');
    }
  }, [auth.user?.role]);

  if (auth.isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">Loading…</p>
        </div>
      </div>
    );
  }

  const { user } = auth;
  const pathname = location.pathname.toLowerCase().replace(/\/+$/, "");
  if (WEB_COOKIE_AUTH_ENABLED && user?.must_change_mpin && pathname !== "/set-permanent-mpin" &&
    pathname !== "/sso" && !pathname.startsWith("/download-documents/")) {
    return <Navigate to="/set-permanent-mpin" replace />;
  }
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">Loading…</p>
        </div>
      </div>
    }>
      <Routes>
        <Route path="/ops-login" element={user ? <RoleDashboardRedirect /> : <OperationsLogin />} />
        <Route path="/loan-ops/dashboard" element={
          <RoleProtectedRoute allowedRoles={['loan_operations']}>
            <LoanOperationsDashboard />
          </RoleProtectedRoute>
        } />
        <Route path="/ops/dashboard" element={
          <RoleProtectedRoute allowedRoles={['operation_team', 'ops_team']}>
            <OperationsDashboard />
          </RoleProtectedRoute>
        } />
        {/* Laptops: Add Lead starts with its own product choice. Phones and tablets keep the loan type page. */}
        <Route path="/loan" element={<LoanTypeRoute />} />
        <Route path="/ops/leads" element={
          <RoleProtectedRoute allowedRoles={['operation_team', 'accountant']}>
            <OperationsLeads />
          </RoleProtectedRoute>
        } />
        <Route path="/ops/api-tools" element={
          <RoleProtectedRoute allowedRoles={['operation_team']}>
            <OpsApiTools />
          </RoleProtectedRoute>
        } />
        <Route path="/pdd-management" element={
          <RoleProtectedRoute allowedRoles={['admin', 'sales_manager', 'operation_team', 'loan_operations']}>
            <PDDTracking />
          </RoleProtectedRoute>
        } />
        <Route path="/ops/loans/:id" element={
          <RoleProtectedRoute allowedRoles={['operation_team', 'loan_operations', 'accountant']}>
            <LoanDetail />
          </RoleProtectedRoute>
        } />
        <Route path="/download-documents/:id" element={<Suspense fallback={<div>Loading...</div>}><DownloadDocuments /></Suspense>} />
        <Route path="/sso" element={<SSOCallback />} />
        <Route path="/login" element={user ? <RoleDashboardRedirect /> : <Login />} />
        <Route path="/signup" element={<Navigate to="/login" replace />} />
        <Route path="/join/:token" element={user ? <RoleDashboardRedirect /> : <Signup />} />
        <Route path="/forgot-mpin" element={user ? <RoleDashboardRedirect /> : <ForgotMpin />} />
        {WEB_COOKIE_AUTH_ENABLED && <Route path="/set-permanent-mpin" element={
          !user ? <Navigate to="/login" replace /> :
          user.must_change_mpin ? <SetPermanentMpin /> : <RoleDashboardRedirect />
        } />}
        <Route path="/dashboard" element={<DashboardHome />} />
        <Route path="/loans" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'loan_operations']}>
            <Loans />
          </RoleProtectedRoute>
        } />
        <Route path="/loans/new" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'loan_operations']}>
            <CreateLoan />
          </RoleProtectedRoute>
        } />
        <Route path="/loans/login-details" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'loan_operations']}>
            <LoanLoginDetails />
          </RoleProtectedRoute>
        } />
        <Route path="/loans/edit/:id" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'loan_operations']}>
            <EditLoan />
          </RoleProtectedRoute>
        } />
        <Route path="/loans/:id" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'loan_operations', 'operation_team', 'accountant']}>
            <LoanDetail />
          </RoleProtectedRoute>
        } />
        <Route path="/loans/:id/payments" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'loan_operations', 'accountant', 'operation_team']}>
            <LoanPaymentRequest />
          </RoleProtectedRoute>
        } />
        <Route path="/rc-limits/ledger/:id" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'loan_operations', 'accountant', 'operation_team']}>
            <LoanPaymentRequest />
          </RoleProtectedRoute>
        } />
        <Route path="/rc-limits/bills/ledger/:id" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'loan_operations', 'accountant', 'operation_team']}>
            <LoanPaymentRequest />
          </RoleProtectedRoute>
        } />
        <Route path="/rc-ledger/:id" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'loan_operations', 'accountant', 'operation_team']}>
            <LoanPaymentRequest />
          </RoleProtectedRoute>
        } />
        <Route path="/add-lead" element={<AddLeadRoute />} />
        <Route path="/leads-list" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'loan_operations']}>
            <LeadsList />
          </RoleProtectedRoute>
        } />
        <Route path="/leads/:id" element={<ProtectedRoute><LeadDetail /></ProtectedRoute>} />
        <Route path="/lead-detail/:id" element={<ProtectedRoute><LeadDetailRedirect /></ProtectedRoute>} />
        <Route path="/offline-disbursement" element={
          <RoleProtectedRoute allowedRoles={['admin', 'sales_manager', 'loan_operations', 'operation_team']}>
            <OfflineDisbursement />
          </RoleProtectedRoute>
        } />

        <Route path="/users" element={<RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager']}><UserManagement /></RoleProtectedRoute>} />
        <Route path="/banks" element={<RoleProtectedRoute allowedRoles={['admin']}><BankManagement /></RoleProtectedRoute>} />
        <Route path="/brokers" element={<RoleProtectedRoute allowedRoles={['admin', 'sales_manager']}><BrokerManagement /></RoleProtectedRoute>} />
        <Route path="/brokers/:id/performance" element={<RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager']}><DsaPerformance /></RoleProtectedRoute>} />
        <Route path="/brokers/:id/profile" element={<RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager']}><DsaProfile /></RoleProtectedRoute>} />
        <Route path="/branches" element={<RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager']}><BranchManagement /></RoleProtectedRoute>} />
        <Route path="/branches/:id/managers" element={<RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager']}><BranchManagers /></RoleProtectedRoute>} />
        <Route path="/commission" element={<RoleProtectedRoute allowedRoles={['admin']}><Commission /></RoleProtectedRoute>} />
        <Route path="/reports" element={<RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager']}><Reports /></RoleProtectedRoute>} />
        <Route path="/permissions" element={<RoleProtectedRoute allowedRoles={['admin']}><FieldPermissions /></RoleProtectedRoute>} />
        <Route path="/dashboard-permissions" element={<RoleProtectedRoute allowedRoles={['admin']}><DashboardPermissions /></RoleProtectedRoute>} />

        <Route path="/payouts" element={
          <RoleProtectedRoute allowedRoles={['admin', 'accountant']}>
            <PayoutManagement />
          </RoleProtectedRoute>
        } />
        <Route path="/sm/approvals" element={
          <RoleProtectedRoute allowedRoles={['admin', 'sales_manager', 'manager', 'accountant']}>
            <SmApprovalsInbox />
          </RoleProtectedRoute>
        } />
        <Route path="/approvals/rc-payments" element={
          <RoleProtectedRoute allowedRoles={['admin', 'sales_manager', 'manager', 'accountant']}>
            <SmApprovalsInbox />
          </RoleProtectedRoute>
        } />
        <Route path="/sm/earnings" element={
          <RoleProtectedRoute allowedRoles={['admin', 'sales_manager', 'manager', 'accountant']}>
            <SmEarningsVerification />
          </RoleProtectedRoute>
        } />
        <Route path="/approvals/earnings" element={
          <RoleProtectedRoute allowedRoles={['admin', 'sales_manager', 'manager', 'accountant']}>
            <SmEarningsVerification />
          </RoleProtectedRoute>
        } />
        {/* Temporarily disabled - uncomment to re-enable in future
        <Route path="/expenses" element={<ProtectedRoute><ExpenseManagement /></ProtectedRoute>} />
        */}
        <Route path="/rc-limits" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'operation_team', 'loan_operations', 'accountant']}>
            <RCLimitBills />
          </RoleProtectedRoute>
        } />
        <Route path="/rc-limits/bills" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'operation_team', 'loan_operations', 'accountant']}>
            <RCLimitBills />
          </RoleProtectedRoute>
        } />
        <Route path="/rc-limits/payment" element={
          <RoleProtectedRoute allowedRoles={['accountant']}>
            <RCLimitPayments />
          </RoleProtectedRoute>
        } />

        <Route path="/admin/api-management" element={<RoleProtectedRoute allowedRoles={['admin']}><LoansApiIntegration /></RoleProtectedRoute>} />
        <Route path="/find-car-value" element={<RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'loan_operations']}><FindMyCarValue /></RoleProtectedRoute>} />
        <Route path="/link-loan-finder" element={<RoleProtectedRoute allowedRoles={['admin', 'sales_manager']}><LinkLoanFinder /></RoleProtectedRoute>} />
        <Route path="/find-lender" element={<ProtectedRoute><FindMyLender /></ProtectedRoute>} />
        <Route path="/find-eligibility" element={
          <RoleProtectedRoute allowedRoles={['admin']}>
            <FindMyEligibility />
          </RoleProtectedRoute>
        } />
        <Route path="/admin/nearby-branches" element={<RoleProtectedRoute allowedRoles={['admin']}><AdminNearbyBranches /></RoleProtectedRoute>} />
        <Route path="/admin/lender-analysis" element={<RoleProtectedRoute allowedRoles={['admin']}><LenderAnalysis /></RoleProtectedRoute>} />
        <Route path="/settings/loan-comparison-charges" element={<RoleProtectedRoute allowedRoles={['admin']}><LoanComparisonChargesPage /></RoleProtectedRoute>} />
        <Route path="/admin/loan-comparison-charges" element={<RoleProtectedRoute allowedRoles={['admin']}><LoanComparisonChargesPage /></RoleProtectedRoute>} />

        <Route path="/audit-logs" element={<RoleProtectedRoute allowedRoles={['admin']}><AuditLogPage /></RoleProtectedRoute>} />
        <Route path="/team" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'operation_team', 'loan_operations']}>
            <TeamUsers />
          </RoleProtectedRoute>
        } />
        <Route path="/reactivation-requests" element={
          <RoleProtectedRoute allowedRoles={['admin']}>
            <ReactivationRequests />
          </RoleProtectedRoute>
        } />
        <Route path="/rc-template/:loanId" element={<ProtectedRoute><RCTemplatePage /></ProtectedRoute>} />
        <Route path="/rc-template-viewer" element={<ProtectedRoute><RCTemplateViewer /></ProtectedRoute>} />
        <Route path="/profile" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'operation_team', 'loan_operations', 'accountant']}>
            <UserProfile />
          </RoleProtectedRoute>
        } />
        <Route path="/tools/visiting-card" element={<ProtectedRoute><VisitingCard /></ProtectedRoute>} />
        <Route path="/tools/certificate" element={<ProtectedRoute><Certificate /></ProtectedRoute>} />
        <Route path="/tools/docs-to-share" element={<ProtectedRoute><DocsToShare /></ProtectedRoute>} />
        <Route path="/tools/emi-calculator" element={<ProtectedRoute><EMICalculator /></ProtectedRoute>} />
        <Route path="/profile-setup" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager', 'operation_team', 'loan_operations', 'accountant']}>
            <ProfileSetup />
          </RoleProtectedRoute>
        } />
        {/* Reviewers (admin and the users the server names) see every application; the ops roles see the status of their invites only. */}
        <Route path="/dsa-applications" element={
          <RoleProtectedRoute allowedRoles={['operation_team', 'ops_team', 'loan_operations']} allowUser={canReviewDsaApps}>
            <DsaApplications />
          </RoleProtectedRoute>
        } />
        <Route path="/dsa-applications/:id" element={
          <RoleProtectedRoute allowedRoles={[]} allowUser={canReviewDsaApps}>
            <DsaApplications />
          </RoleProtectedRoute>
        } />
        {/* Temporarily disabled - uncomment to re-enable in future
        <Route path="/calling" element={
          <RoleProtectedRoute allowedRoles={['admin', 'manager', 'sales_manager']}>
            <CallingManagement />
          </RoleProtectedRoute>
        } />
        */}
        <Route path="/credit-reports" element={
          <RoleProtectedRoute allowedRoles={['admin', 'sales_manager', 'manager', 'operation_team', 'loan_operations']}>
            <StandaloneCreditReports />
          </RoleProtectedRoute>
        } />
                <Route path="/admin/api-usage" element={
          <RoleProtectedRoute allowedRoles={['admin']}>
            <ApiUsage />
          </RoleProtectedRoute>
        } />
        <Route path="/admin/api-usage-logs" element={
          <RoleProtectedRoute allowedRoles={['admin']}>
            <AdminApiUsage />
          </RoleProtectedRoute>
        } />
        <Route path="/admin/api-integrations" element={
          <RoleProtectedRoute allowedRoles={['admin']}>
            <ApiIntegrations />
          </RoleProtectedRoute>
        } />
        <Route path="/product-management" element={
          <RoleProtectedRoute allowedRoles={['admin']}>
            <ProductManagement />
          </RoleProtectedRoute>
        } />
        
        {/* Accountant Portal */}
        <Route path="/accountant/dashboard" element={
          <RoleProtectedRoute allowedRoles={['admin', 'accountant']}>
            <AccountantDashboard />
          </RoleProtectedRoute>
        } />
        <Route path="/accountant/folio" element={
          <RoleProtectedRoute allowedRoles={['admin', 'accountant']}>
            <FolioAccounts />
          </RoleProtectedRoute>
        } />
        <Route path="/accountant/folio-details" element={
          <RoleProtectedRoute allowedRoles={['admin', 'accountant', 'sales_manager', 'operation_team', 'loan_operations', 'manager']}>
            <FolioDetails />
          </RoleProtectedRoute>
        } />
        <Route path="/accountant/payments" element={
          <RoleProtectedRoute allowedRoles={['admin', 'accountant', 'sales_manager', 'operation_team', 'loan_operations', 'manager']}>
            <AccountPayments />
          </RoleProtectedRoute>
        } />
        <Route path="/accountant/ledger" element={
          <RoleProtectedRoute allowedRoles={['admin', 'accountant']}>
            <FolioLedger />
          </RoleProtectedRoute>
        } />
        {/* Temporarily disabled - uncomment to re-enable in future
        <Route path="/accountant/bank-accounts" element={<RoleProtectedRoute allowedRoles={['admin', 'accountant']}><BankAccounts /></RoleProtectedRoute>} />
        <Route path="/accountant/disbursement-ledger" element={<RoleProtectedRoute allowedRoles={['admin', 'accountant']}><DisbursementLedger /></RoleProtectedRoute>} />
        <Route path="/accountant/db-view" element={<RoleProtectedRoute allowedRoles={['admin', 'accountant']}><DBView /></RoleProtectedRoute>} />
        */}

        {/* Account Deletion (Public - Google Play requirement) */}
        <Route path="/account-deletion" element={<AccountDeletion />} />

        {/* <Route path="/bank-accounts" element={<BankAccounts />} /> */}
        <Route path="/" element={<RootRedirect />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <DsaFileViewerHost />
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

