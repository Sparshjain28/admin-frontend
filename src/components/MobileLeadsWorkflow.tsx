import React, { useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getLoanUrlId } from "@/lib/resourceUrl";
import { caseTypeLabel, newCarName } from "@/lib/caseTypeRules";
import { toast } from "sonner";
import {
  ArrowLeft,
  Plus,
  Filter,
  Home,
  List,
  FileText,
  User,
  CreditCard,
  HandCoins,
  Eye,
  ArrowRight,
  Menu,
  Search,
  Download,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { STAGE_LABELS } from "@/types/applicationStages";
import StageRoad, { draftStepToRoad, loanStageToRoad } from "@/components/add-lead-mobile/StageRoad";
import { useIsTablet } from "@/hooks/use-mobile";

type LeadsTab = "loans" | "drafts";

const emptyFilters = { status: "", caseType: "" };
const loanCaseTypes = [
  { value: "Purchase", label: "Purchase" },
  { value: "Refinance", label: "Refinance" },
  { value: "BT", label: "BT" },
  { value: "top-up,top_up,top up,topup", label: "Top-Up" },
];

type LoanPage = { data: any[]; total: number; totalPages: number };

export default function MobileLeadsWorkflow() {
  const navigate = useNavigate();
  const { user } = useAuth();
  // Tablets (768-1023px): wider band and the cards in two columns.
  const isTablet = useIsTablet();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeTab: LeadsTab = requestedTab === "drafts" ? "drafts" : "loans";
  const [searchQuery, setSearchQuery] = useState("");
  const [filters, setFilters] = useState<Record<LeadsTab, typeof emptyFilters>>({
    loans: emptyFilters,
    drafts: emptyFilters,
  });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pendingFilters, setPendingFilters] = useState(emptyFilters);
  const activeFilters = filters[activeTab];
  const hasActiveFilters = Boolean(activeFilters.status || activeFilters.caseType);
  const search = searchQuery.trim();
  const [expandedCardId, setExpandedCardId] = useState<string | number | null>(
    null,
  );

  function selectTab(tab: LeadsTab) {
    const nextParams = new URLSearchParams(searchParams);
    if (tab === "loans") nextParams.delete("tab");
    else nextParams.set("tab", tab);
    setSearchParams(nextParams, { replace: true, preventScrollReset: true });
    setExpandedCardId(null);
  }

  // Fetch standard Leads using the official api utility
  const { data: leads = [], isLoading: leadsLoading } = useQuery<any[]>({
    queryKey: ["leads"],
    queryFn: async () => {
      return api.get("/leads");
    },
    enabled: !!user && activeTab !== "loans",
  });

  const {
    data: loanPages,
    isLoading: loansLoading,
    isLoadingError: loansError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch: refetchLoans,
  } = useInfiniteQuery({
    queryKey: ["loans", "mobile-leads", user?.id, search, filters.loans],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ page: String(pageParam), limit: "20" });
      if (search) params.set("search", search);
      if (filters.loans.status) params.set("application_stage", filters.loans.status);
      if (filters.loans.caseType) params.set("case_type", filters.loans.caseType);
      return api.get<LoanPage>(`/loans?${params.toString()}`);
    },
    getNextPageParam: (lastPage, _pages, lastPageParam) =>
      lastPageParam < lastPage.totalPages ? lastPageParam + 1 : undefined,
    enabled: !!user && activeTab === "loans",
  });

  const filteredLoans = React.useMemo(() => {
    const byId = new Map<number | string, any>();
    for (const page of loanPages?.pages ?? []) {
      for (const loan of page.data || []) {
        if (!byId.has(loan.id)) byId.set(loan.id, loan);
      }
    }
    return [...byId.values()];
  }, [loanPages]);

  const statusOptions = {
    loans: Object.entries(STAGE_LABELS).map(([value, label]) => ({ value, label })),
    drafts: [
      { value: "lead", label: "Draft Lead" },
      { value: "saved", label: "Saved Draft" },
    ],
  }[activeTab];

  const filterLabel = activeTab === "loans" ? "Application Stage" : "Draft Type";

  function applyFilters(nextFilters: typeof emptyFilters) {
    setFilters((current) => ({ ...current, [activeTab]: nextFilters }));
    setExpandedCardId(null);
    setFiltersOpen(false);
  }

  // Fetch Drafts ("Save for later") using the official api utility
  const { data: drafts = [], isLoading: draftsLoading } = useQuery<any[]>({
    queryKey: ["drafts"],
    queryFn: async () => {
      return api.get("/loan-drafts");
    },
    enabled: !!user && activeTab === "drafts",
  });

  // Combine draft leads and standalone drafts under the "Drafts" tab
  const combinedDrafts = React.useMemo(() => {
    if (activeTab !== "drafts") return [];

    // 1. Leads in SUBMITTED stage (which the desktop UI maps to "Draft")
    const submittedLeads = leads
      .filter((l: any) => {
        if (l.converted_to_loan) return false;
        return !l.application_stage || l.application_stage === "SUBMITTED";
      })
      .map((l) => ({
        id: `lead-draft-${l.id}`,
        realId: l.id,
        navId: l.public_id || l.id,
        customer_id: l.customer_id,
        customer_name: l.customer_name,
        phone: l.phone,
        city: l.city,
        amount: l.loan_amount_required || 0,
        sourcing_person_name: l.sourcing_person_name,
        vehicle_number: l.vehicle_number || l.vehicle_no || "",
        updated_at: l.created_at,
        isLeadDraft: true,
        case_type: l.case_type || "PURCHASE",
        maker_name: l.maker_name,
        maker_model: l.maker_model,
        model_variant_name: l.model_variant_name,
        remarks: l.remarks || "No remarks recorded",
        step: l.current_step || l.step || 1,
        isStandaloneDraft: false,
      }));

    // 2. Standalone drafts from loan_drafts table
    const uniqueDraftsMap = new Map();
    
    // Sort drafts by updated_at descending so we process the newest first
    const sortedDrafts = [...drafts].sort((a, b) => 
      new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime()
    );

    sortedDrafts.forEach(d => {
      // Ignore completely blank auto-saved drafts
      if (!d.lead_id && !d.form_data?.phone && !d.form_data?.customer_name) {
        return;
      }

      // Use lead_id if it exists. If not, use phone or customer name.
      const key = d.lead_id 
        ? `lead_${d.lead_id}` 
        : `phone_${d.form_data?.phone || d.form_data?.customer_name}`;
      if (!uniqueDraftsMap.has(key)) {
        uniqueDraftsMap.set(key, d);
      }
    });

    // Standalone drafts from loan_drafts table
    const standaloneDrafts = Array.from(uniqueDraftsMap.values()).map((d) => ({
      id: `standalone-draft-${d.id}`,
      realId: d.lead_id,
      navId: d.lead_public_id || d.lead_id,
      customer_id: null,
      customer_name: d.form_data?.customer_name || "Draft Application",
      phone: d.form_data?.phone || "No phone info",
      city: d.form_data?.city || "",
      amount: d.form_data?.loan_amount_required || 0,
      sourcing_person_name: null,
      vehicle_number: d.form_data?.vehicle_number || d.form_data?.vehicle_no || "",
      updated_at: d.updated_at,
      isStandaloneDraft: true,
      case_type: d.form_data?.case_type || "PURCHASE",
      remarks: d.remarks || "No remarks recorded",
      step: d.current_step || d.form_data?.step || d.step || 1,
      isLeadDraft: false,
    }));

    // Filter out submittedLeads that already have a standalone draft
    const standaloneLeadIds = new Set(standaloneDrafts.map(d => d.realId).filter(id => id !== null));
    const uniqueSubmittedLeads = submittedLeads.filter(l => !standaloneLeadIds.has(l.realId));

    let items = [...uniqueSubmittedLeads, ...standaloneDrafts];
    
    // Final deduplication by vehicle number (keep newest)
    const uniqueByVehicle = new Map();
    items.forEach(item => {
      const vNum = item.vehicle_number?.trim().toUpperCase();
      if (vNum) {
        if (!uniqueByVehicle.has(vNum)) {
          uniqueByVehicle.set(vNum, item);
        } else {
          // If we already have one with this vehicle number, keep the newer one
          const existing = uniqueByVehicle.get(vNum);
          if (new Date(item.updated_at).getTime() > new Date(existing.updated_at).getTime()) {
            uniqueByVehicle.set(vNum, item);
          }
        }
      } else {
        // Items without vehicle number are kept using their unique ID
        uniqueByVehicle.set(item.id, item);
      }
    });
    
    items = Array.from(uniqueByVehicle.values());

    if (searchQuery.trim() !== "") {
      const q = searchQuery.toLowerCase();
      items = items.filter(
        (draft) =>
          draft.customer_name?.toLowerCase().includes(q) ||
          draft.phone?.includes(q),
      );
    }

    if (filters.drafts.status) {
      items = items.filter((draft) => (draft.isLeadDraft ? "lead" : "saved") === filters.drafts.status);
    }

    return items;
  }, [leads, drafts, activeTab, user, searchQuery, filters.drafts.status]);

  const renderEmptyState = () => (
    <div className="col-span-2 flex flex-col items-center justify-center py-20 px-6 text-center">
      <h3 className="text-xl font-bold text-slate-800 mb-2">
        No Applications Found
      </h3>
      <p className="text-sm text-slate-500 max-w-[280px] mb-6 leading-relaxed">
        {search || hasActiveFilters
          ? "Try a different search or clear your filters."
          : "Add a new application to get started."}
      </p>
      <button
        onClick={() => navigate("/add-lead")}
        className="px-6 py-3 border-2 border-orange-500 text-orange-500 rounded-xl font-bold text-sm bg-white hover:bg-orange-50 active:scale-95 transition-all flex items-center gap-2"
      >
        <Plus size={16} strokeWidth={2.5} /> Add new lead
      </button>
    </div>
  );

  // Status styling map helper
  const getStatusStyle = (stage: string) => {
    const s = (stage || "").toUpperCase();
    if (s.includes("DISBURSED"))
      return {
        bg: "bg-emerald-50 border-emerald-100 text-emerald-600",
        label: "Disbursed",
      };
    if (s.includes("REJECTED"))
      return {
        bg: "bg-rose-50 border-rose-100 text-rose-600",
        label: "Rejected",
      };
    if (s.includes("APPROVED"))
      return {
        bg: "bg-teal-50 border-teal-100 text-teal-600",
        label: "Approved",
      };
    if (s.includes("LOGIN"))
      return { bg: "bg-blue-50 border-blue-100 text-blue-600", label: "Login" };
    if (s.includes("IN_PROCESS"))
      return {
        bg: "bg-amber-50 border-amber-100 text-amber-600",
        label: "In Process",
      };
    if (s.includes("REWORK"))
      return {
        bg: "bg-orange-50 border-orange-100 text-orange-600",
        label: "Rework",
      };
    if (s.includes("CANCELLED"))
      return {
        bg: "bg-slate-100 border-slate-200 text-slate-500",
        label: "Cancelled",
      };
    return {
      bg: "bg-slate-50 border-slate-100 text-slate-500",
      label: "Submitted",
    };
  };

  // "₹8.00 L" for lakhs, plain rupees below a lakh; nothing when there is no amount.
  const formatAmount = (value: unknown) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return "";
    return n >= 100000 ? `₹${(n / 100000).toFixed(2)} L` : `₹${n.toLocaleString("en-IN")}`;
  };

  return (
    // Edge to edge: the phone/tablet layout pads full-bleed pages by 24px from 640px (sm:pl-6 sm:pt-6 sm:pr-6); this page cancels it so the band meets the screen edges.
    <div className="min-h-screen bg-[#F4F7FB] pb-28 font-sans overflow-x-hidden relative sm:-mx-6 sm:-mt-6">
      {/* --- HEADER, SEARCH, TABS: one light band --- */}
      <div className={`bg-[#E2ECF8] space-y-3 ${isTablet ? "rounded-b-[32px] px-6 pt-6 pb-5" : "rounded-b-[28px] px-4 pt-4 pb-4"}`}>
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate("/dashboard")}
          aria-label="Back to dashboard"
          className="w-11 h-11 rounded-[14px] bg-white text-[#0B1E36] flex items-center justify-center shadow-sm active:scale-95 transition-transform"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-extrabold uppercase tracking-wide text-[#0B1E36]">My Leads</h1>
        <Sheet open={filtersOpen} onOpenChange={(open) => {
          if (open) setPendingFilters(activeFilters);
          setFiltersOpen(open);
        }}>
          <SheetTrigger asChild>
            <button
              type="button"
              aria-label={hasActiveFilters ? "Filters (active)" : "Filters"}
              className={`flex size-11 items-center justify-center rounded-[14px] shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2CC0D8] ${
                hasActiveFilters
                  ? "bg-[#0B1E36] text-white"
                  : "bg-white text-[#0B1E36]"
              }`}
            >
              <Filter size={18} aria-hidden="true" />
            </button>
          </SheetTrigger>
          <SheetContent
            side="top"
            className="max-h-[85dvh] overflow-y-auto rounded-b-2xl border-slate-100 bg-white px-4 pb-5 pt-[calc(1rem+env(safe-area-inset-top,0px))]
              [&>button]:top-[calc(1rem+env(safe-area-inset-top,0px))] [&>button]:flex [&>button]:size-11 [&>button]:items-center [&>button]:justify-center [&>button]:rounded-full
              [&>button]:text-[#0E7490] [&>button]:focus:ring-[#2CC0D8] [&>button[data-state=open]]:bg-[#E2ECF8]"
          >
            <SheetTitle className="flex min-h-11 items-center pr-12 text-slate-800">Filters</SheetTitle>
            <SheetDescription className="sr-only">Filter the leads in the current tab.</SheetDescription>
            <form
              className="mt-4 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                applyFilters(pendingFilters);
              }}
            >
              <label className="block space-y-1.5 text-sm font-semibold text-slate-700">
                <span>{filterLabel}</span>
                <select
                  value={pendingFilters.status}
                  onChange={(event) => setPendingFilters({ ...pendingFilters, status: event.target.value })}
                  className="block h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base font-normal text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2CC0D8]"
                >
                  <option value="">All</option>
                  {statusOptions.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
              {activeTab === "loans" && (
                <label className="block space-y-1.5 text-sm font-semibold text-slate-700">
                  <span>Case Type</span>
                  <select
                    value={pendingFilters.caseType}
                    onChange={(event) => setPendingFilters({ ...pendingFilters, caseType: event.target.value })}
                    className="block h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base font-normal text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2CC0D8]"
                  >
                    <option value="">All Case Types</option>
                    {loanCaseTypes.map(({ value, label }) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
              )}
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => applyFilters(emptyFilters)}
                  className="min-h-11 flex-1 rounded-xl border border-[#BAE6FD] bg-[#E2ECF8] text-sm font-semibold text-[#0B1E36] hover:bg-[#D3E3F5]"
                >
                  Reset
                </button>
                <button type="submit" className="min-h-11 flex-1 rounded-xl bg-[#0B1E36] text-sm font-semibold text-white hover:bg-[#1E293B]">
                  Apply Filters
                </button>
              </div>
            </form>
          </SheetContent>
        </Sheet>
      </div>

      <div className="flex gap-2">
        <div className="flex-1 bg-white border border-[#BAE6FD] rounded-[16px] px-3.5 h-12 flex items-center gap-2.5">
          <Search size={18} className="text-[#64748B]" />
          <input
            type="text"
            placeholder="Search by Lead Id, Name"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full text-sm outline-none text-[#0B1E36] placeholder:text-[#64748B] bg-transparent font-medium"
          />
        </div>
        <button
          onClick={() => navigate("/add-lead")}
          aria-label="Add new lead"
          className="w-12 h-12 shrink-0 bg-gradient-to-tr from-[#E85D04] to-[#F48C06] rounded-[16px] flex items-center justify-center text-white shadow-md shadow-orange-500/20 active:scale-95 transition-transform"
        >
          <Plus size={22} strokeWidth={2.5} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1 bg-white rounded-[18px] p-1">
          <button
            type="button"
            aria-pressed={activeTab === "loans"}
            onClick={() => selectTab("loans")}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-[14px] text-sm font-bold transition-all ${
              activeTab === "loans"
                ? "bg-[#2CC0D8] text-[#0B1E36] shadow-sm"
                : "text-[#475569]"
            }`}
          >
            {activeTab !== "loans" && <List size={15} className="text-[#64748B]" />}
            Loans
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "drafts"}
            onClick={() => selectTab("drafts")}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-[14px] text-sm font-bold transition-all ${
              activeTab === "drafts"
                ? "bg-[#2CC0D8] text-[#0B1E36] shadow-sm"
                : "text-[#475569]"
            }`}
          >
            {activeTab !== "drafts" && <FileText size={15} className="text-[#64748B]" />}
            Drafts
          </button>
      </div>
      </div>

      {/* --- CONTENT LIST --- */}
      <div className={isTablet ? "px-6 pt-5 grid grid-cols-2 gap-4 items-start" : "px-4 pt-4 space-y-3"}>
        {/* Loading Spinner */}
        {((activeTab === "loans" && loansLoading) ||
          (activeTab === "drafts" && (leadsLoading || draftsLoading))) && (
            <div className="col-span-2 py-20 flex flex-col items-center justify-center space-y-3">
              <div className="w-8 h-8 border-4 border-[#BAE6FD] border-t-[#0E7490] rounded-full animate-spin"></div>
              <p className="text-xs text-slate-400 font-medium">
                Loading your files...
              </p>
            </div>
          )}

        {/* --- REAL LOAN APPLICATIONS CARDS --- */}
        {activeTab === "loans" && loansError && (
          <div className="col-span-2 space-y-2 py-10 text-center">
            <p role="alert" className="text-sm font-semibold text-foreground">Could not load loan applications.</p>
            <button
              type="button"
              onClick={() => void refetchLoans()}
              className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold text-[#0E7490]"
            >
              Try Again
            </button>
          </div>
        )}
        {activeTab === "loans" &&
          !loansLoading &&
          !loansError &&
          (filteredLoans.length === 0
            ? renderEmptyState()
            : filteredLoans.map((loan) => {
              const isExpanded = expandedCardId === loan.id;
              const status = getStatusStyle(
                loan.application_stage || "SUBMITTED",
              );
              const roadStage = loanStageToRoad(loan.application_stage || "Submitted");
              const initials =
                loan.applicant_name
                  ?.split(" ")
                  .map((n: string) => n[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase() || "?";
              const { product, plan } = caseTypeLabel(loan.case_type);
              const newCar = newCarName(loan);

              return (
                <div
                  key={loan.id}
                  onClick={() =>
                    setExpandedCardId(isExpanded ? null : loan.id)
                  }
                  className={`relative bg-white rounded-[20px] shadow-sm border overflow-hidden cursor-pointer hover:shadow-md transition-all duration-200 ${
                    isExpanded
                      ? "border-[#BAE6FD] ring-1 ring-[#2CC0D8]/20"
                      : "border-[#E2E8F0]"
                  }`}
                >
                  {isExpanded && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-[#2CC0D8]"
                    />
                  )}
                  {/* TOP ROW: Avatar + Name + Status */}
                  <div className="flex gap-3 items-center pt-3 pr-3 pl-3">
                    <div className="w-12 h-12 rounded-full bg-[#F0B442] flex items-center justify-center text-[#0B1E36] text-sm font-extrabold shrink-0">
                      {initials}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-[15px] font-bold text-[#0B1E36] leading-tight truncate mb-0.5">
                        {loan.applicant_name}
                      </h3>
                      <p className={`text-[10px] font-medium text-slate-400 tracking-tight ${newCar ? "" : "truncate"}`}>
                        {newCar
                          ? `${newCar.car} ${newCar.variant}`.trim()
                          : [
                              // Used car: the RC number first, then the model.
                              String(loan.vehicle_number || "").trim().toUpperCase(),
                              loan.maker_model || loan.car_model || loan.car_make,
                            ]
                              .filter(Boolean)
                              .join(" · ") ||
                            loan.loan_number ||
                            String(loan.id)}
                      </p>
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-1">
                      {formatAmount(loan.loan_amount) && (
                        <span className="text-[15px] font-extrabold text-[#0B1E36] leading-tight">
                          {formatAmount(loan.loan_amount)}
                        </span>
                      )}
                      <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${status.bg}`}>
                        {status.label}
                      </span>
                    </div>
                  </div>

                  {/* ROAD TRACKER: Current loan stage */}
                  <StageRoad {...roadStage} />

                  {/* FULL WIDTH: lender · product, date (no labels: the values say what they are) */}
                  <div className="flex items-center justify-between gap-3 px-3 py-2.5 mt-2 border-t border-[#E2E8F0] text-[11px] leading-tight">
                    <div className="min-w-0">
                      <p className="font-bold text-[#0B1E36] capitalize">
                        {loan.bank_name || loan.financier_name || "Not assigned"}
                        {" · "}
                        {product}
                        {plan ? ` (${plan})` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold text-[#0B1E36]">
                        {loan.created_at
                          ? new Date(loan.created_at).toLocaleDateString(
                            "en-IN",
                            {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            },
                          )
                          : "—"}
                      </p>
                    </div>
                  </div>

                  {/* FULL WIDTH: Expandable section */}
                  {isExpanded && (
                    <div className="px-3 pt-3 pb-3 border-t border-slate-100 text-[11px] space-y-3">
                      <div>
                        <p className="text-[#64748B] font-medium mb-0.5">
                          Remarks / Comments
                        </p>
                        <p className="font-bold text-[#0B1E36] truncate">
                          {loan.remarks ||
                            loan.comments ||
                            "No remarks recorded"}
                        </p>
                      </div>
                      <div
                        className="flex items-center justify-between pt-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <a
                          href={`tel:${loan.mobile}`}
                          className="text-xs font-bold text-[#0E7490] hover:text-[#0B1E36] transition-colors"
                        >
                          Connect with Customer
                        </a>
                        <button
                          onClick={() => navigate(`/loans/${getLoanUrlId(loan)}`)}
                          className="px-3 py-1 bg-[#0B1E36] hover:bg-[#1E293B] text-white rounded-full text-[10px] font-bold shadow-sm"
                        >
                          View Detail
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            }))}

        {activeTab === "loans" && hasNextPage && (
          <button
            type="button"
            onClick={() => void fetchNextPage()}
            disabled={isFetchingNextPage}
            className="col-span-2 w-full py-3 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60"
          >
            {isFetchingNextPage ? "Loading..." : `Load More (${filteredLoans.length} of ${loanPages?.pages[0]?.total ?? 0})`}
          </button>
        )}

        {/* --- COMBINED DRAFTS CARDS --- */}
        {activeTab === "drafts" &&
          !leadsLoading &&
          !draftsLoading &&
          (combinedDrafts.length === 0
            ? renderEmptyState()
            : combinedDrafts.map((draft) => {
              const isExpanded = expandedCardId === draft.id;
              const initials =
                draft.customer_name
                  ?.split(" ")
                  .map((n: string) => n[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase() || "?";
              const newCar = newCarName(draft);

              return (
                <div
                  key={draft.id}
                  onClick={() =>
                    setExpandedCardId(isExpanded ? null : draft.id)
                  }
                  className={`relative bg-white rounded-[20px] shadow-sm border overflow-hidden cursor-pointer hover:shadow-md transition-all duration-200 ${
                    isExpanded
                      ? "border-[#BAE6FD] ring-1 ring-[#2CC0D8]/20"
                      : "border-[#E2E8F0]"
                  }`}
                >
                  {isExpanded && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-[#2CC0D8]"
                    />
                  )}
                  {/* TOP ROW: Avatar + Name + Status */}
                  <div className="flex gap-3 items-center pt-3 pr-3 pl-3">
                    <div className="w-12 h-12 rounded-full bg-[#F0B442] flex items-center justify-center text-[#0B1E36] text-sm font-extrabold shrink-0">
                      {initials}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-[15px] font-bold text-[#0B1E36] leading-tight truncate mb-0.5">
                        {draft.customer_name}
                      </h3>
                      <p className="text-[10px] font-medium text-slate-400 tracking-tight truncate">
                        {/* Used car drafts: RC number (once entered) before the phone. */}
                        {!newCar && draft.vehicle_number
                          ? `${String(draft.vehicle_number).trim().toUpperCase()} · ${draft.phone}`
                          : draft.phone}
                      </p>
                      {newCar && (
                        <p className="text-[10px] font-medium text-slate-400 tracking-tight">
                          {`${newCar.car} ${newCar.variant}`.trim()}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-1">
                      {formatAmount(draft.amount) && (
                        <span className="text-[15px] font-extrabold text-[#0B1E36] leading-tight">
                          {formatAmount(draft.amount)}
                        </span>
                      )}
                      <span className="px-2.5 py-0.5 rounded-full border text-[10px] font-bold bg-amber-50 border-amber-100 text-amber-600">
                        {draft.isLeadDraft ? "Draft lead" : "Saved draft"}
                      </span>
                    </div>
                  </div>

                  {/* ROAD TRACKER: Current draft step */}
                  <StageRoad {...draftStepToRoad(draft.step)} />

                  {/* FULL WIDTH: product, date */}
                  <div className="flex items-center justify-between gap-3 px-3 py-2.5 mt-2 border-t border-[#E2E8F0] text-[11px] leading-tight">
                    <div className="min-w-0">
                      <p className="font-bold text-[#0B1E36] capitalize">
                        {caseTypeLabel(draft.case_type).product}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold text-[#0B1E36]">
                        {new Date(draft.updated_at).toLocaleDateString(
                          "en-IN",
                          { day: "numeric", month: "short", year: "numeric" },
                        )}
                      </p>
                    </div>
                  </div>

                  {/* FULL WIDTH: Expandable section */}
                  {isExpanded && (
                    <div className="px-3 pt-3 pb-3 border-t border-slate-100 text-[11px] space-y-3">
                      <div>
                        <p className="text-[#64748B] font-medium mb-0.5">
                          Remarks / Comments
                        </p>
                        <p className="font-bold text-[#0B1E36] truncate">
                          {draft.remarks || "No remarks recorded"}
                        </p>
                      </div>
                      <div
                        className="flex items-center justify-between pt-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <a
                          href={`tel:${draft.phone}`}
                          className="text-xs font-bold text-[#0E7490] hover:text-[#0B1E36] transition-colors"
                        >
                          Connect with Customer
                        </a>
                        <button
                          onClick={() => {
                            if (draft.isLeadDraft) {
                              // For incomplete leads, redirect to AddLead with the exact step
                              navigate(`/add-lead?leadId=${draft.navId || draft.realId}&hasDraft=true&step=${draft.step}`);
                            } else {
                              navigate(
                                `/add-lead?leadId=${draft.navId || draft.realId || ""}&hasDraft=true&step=${draft.step}`,
                              );
                            }
                          }}
                          className="px-3 py-1 bg-[#0B1E36] hover:bg-[#1E293B] text-white rounded-full text-[10px] font-bold shadow-sm"
                        >
                          Continue
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            }))}
      </div>
    </div>
  );
}
