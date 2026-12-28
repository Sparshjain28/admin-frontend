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
    <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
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
    return {
      bg: "bg-slate-50 border-slate-100 text-slate-500",
      label: stage || "Submitted",
    };
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] pb-28 font-sans overflow-x-hidden relative">
      {/* --- HEADER --- */}
      <div className="flex items-center justify-between px-4 pt-4 pb-4">
        <button
          onClick={() => navigate("/dashboard")}
          className="w-10 h-10 rounded-full bg-indigo-600 text-white flex items-center justify-center hover:bg-indigo-700 shadow-md transition-colors"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold text-slate-800">Leads</h1>
        <Sheet open={filtersOpen} onOpenChange={(open) => {
          if (open) setPendingFilters(activeFilters);
          setFiltersOpen(open);
        }}>
          <SheetTrigger asChild>
            <button
              type="button"
              aria-label={hasActiveFilters ? "Filters (active)" : "Filters"}
              className={`flex size-11 items-center justify-center rounded-full shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                hasActiveFilters
                  ? "bg-indigo-600 text-white hover:bg-indigo-700"
                  : "bg-indigo-50 text-indigo-600 hover:bg-indigo-100"
              }`}
            >
              <Filter size={18} aria-hidden="true" />
            </button>
          </SheetTrigger>
          <SheetContent
            side="top"
            className="max-h-[85dvh] overflow-y-auto rounded-b-2xl border-slate-100 bg-white px-4 pb-5 pt-[calc(1rem+env(safe-area-inset-top,0px))]
              [&>button]:top-[calc(1rem+env(safe-area-inset-top,0px))] [&>button]:flex [&>button]:size-11 [&>button]:items-center [&>button]:justify-center [&>button]:rounded-full
              [&>button]:text-indigo-600 [&>button]:focus:ring-indigo-500 [&>button[data-state=open]]:bg-indigo-50"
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
                  className="block h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base font-normal text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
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
                    className="block h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-base font-normal text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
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
                  className="min-h-11 flex-1 rounded-xl border border-indigo-100 bg-indigo-50 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  Reset
                </button>
                <button type="submit" className="min-h-11 flex-1 rounded-xl bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700">
                  Apply Filters
                </button>
              </div>
            </form>
          </SheetContent>
        </Sheet>
      </div>

      {/* --- SEGMENTED TABS --- */}
      <div className="px-4 mb-4">
        <div className="flex gap-2 overflow-x-auto no-scrollbar py-2 border-b border-slate-200">
          {/* Loans Tab */}
          <button
            type="button"
            aria-pressed={activeTab === "loans"}
            onClick={() => selectTab("loans")}
            className={`flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${activeTab === "loans"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-500 bg-white border border-slate-100"
              }`}
          >
            {activeTab === "loans" && (
              <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
            )}
            Loans
          </button>

          {/* Drafts Tab */}
          <button
            type="button"
            aria-pressed={activeTab === "drafts"}
            onClick={() => selectTab("drafts")}
            className={`flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${activeTab === "drafts"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-500 bg-white border border-slate-100"
              }`}
          >
            {activeTab === "drafts" && (
              <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
            )}
            Drafts
          </button>
        </div>
      </div>

      {/* --- SEARCH BAR --- */}
      <div className="px-4 mb-4 flex gap-2">
        <div className="flex-1 bg-white border border-slate-100 rounded-xl px-3 py-2.5 flex items-center gap-2.5 shadow-sm">
          <Search size={18} className="text-slate-400" />
          <input
            type="text"
            placeholder="Search by Lead Id, Name"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full text-sm outline-none text-slate-700 bg-transparent font-medium"
          />
        </div>
        <button
          onClick={() => navigate("/add-lead")}
          className="w-11 h-11 shrink-0 bg-gradient-to-tr from-[#E85D04] to-[#F48C06] rounded-xl flex items-center justify-center text-white shadow-md shadow-orange-500/20 active:scale-95 transition-transform"
        >
          <Plus size={22} strokeWidth={2.5} />
        </button>
      </div>

      {/* --- CONTENT LIST --- */}
      <div className="px-4 space-y-3">
        {/* Loading Spinner */}
        {((activeTab === "loans" && loansLoading) ||
          (activeTab === "drafts" && (leadsLoading || draftsLoading))) && (
            <div className="py-20 flex flex-col items-center justify-center space-y-3">
              <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
              <p className="text-xs text-slate-400 font-medium">
                Loading your files...
              </p>
            </div>
          )}

        {/* --- REAL LOAN APPLICATIONS CARDS --- */}
        {activeTab === "loans" && loansError && (
          <div className="space-y-2 py-10 text-center">
            <p role="alert" className="text-sm font-semibold text-foreground">Could not load loan applications.</p>
            <button
              type="button"
              onClick={() => void refetchLoans()}
              className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold text-indigo-600"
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
                loan.application_stage || "Submitted",
              );
              const initials =
                loan.applicant_name
                  ?.split(" ")
                  .map((n: string) => n[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase() || "SP";
              const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${loan.applicant_name || "Finonest"}`;
              const { product, plan } = caseTypeLabel(loan.case_type);
              const newCar = newCarName(loan);

              return (
                <div
                  key={loan.id}
                  onClick={() =>
                    setExpandedCardId(isExpanded ? null : loan.id)
                  }
                  className="bg-white rounded-2xl shadow-sm border border-slate-100/80 overflow-hidden cursor-pointer hover:shadow-md transition-shadow duration-200"
                >
                  {/* TOP ROW: Avatar + Name + Status */}
                  <div className="flex gap-3 items-center pt-3 pr-3 pl-3">
                    <div className="w-12 h-12 rounded-full bg-[#FFCA28] border-2 border-white flex items-center justify-center text-white shrink-0 overflow-hidden shadow-sm">
                      <img
                        src={avatarUrl}
                        alt={initials}
                        className="w-11 h-11 object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <h3 className="text-sm font-bold text-slate-800 leading-tight uppercase truncate">
                          {loan.applicant_name}
                        </h3>
                        <span
                          className={`text-[9px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${status.bg}`}
                        >
                          {status.label}
                        </span>
                      </div>
                      <p className={`text-[10px] font-medium text-slate-400 tracking-tight ${newCar ? "" : "truncate"}`}>
                        {newCar
                          ? `${newCar.car} ${newCar.variant}`.trim()
                          : loan.maker_model ||
                            loan.car_model ||
                            loan.car_make ||
                            loan.loan_number ||
                            String(loan.id)}
                      </p>
                    </div>
                  </div>

                  {/* FULL WIDTH: Product/Date grid */}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 px-3 pt-3 pb-3 mt-2 border-t border-slate-50 text-[11px] leading-tight">
                    <div>
                      <p className="text-slate-400 font-medium mb-0.5">
                        Product
                      </p>
                      <p className="font-bold text-slate-800 uppercase">
                        {product}
                        {plan ? ` (${plan})` : ""}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400 font-medium mb-0.5">
                        Date & Time
                      </p>
                      <p className="font-bold text-slate-800">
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
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-slate-400 font-medium mb-0.5">
                            Lender
                          </p>
                          <p className="font-bold text-slate-800 uppercase">
                            {loan.bank_name ||
                              loan.financier_name ||
                              "NOT ASSIGNED"}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-400 font-medium mb-0.5">
                            Remarks / Comments
                          </p>
                          <p className="font-bold text-slate-800 truncate">
                            {loan.remarks ||
                              loan.comments ||
                              "No remarks recorded"}
                          </p>
                        </div>
                      </div>
                      <div
                        className="flex items-center justify-between pt-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <a
                          href={`tel:${loan.mobile}`}
                          className="text-xs font-bold text-indigo-600 hover:text-indigo-800 transition-colors"
                        >
                          Connect with Customer
                        </a>
                        <button
                          onClick={() => navigate(`/loans/${getLoanUrlId(loan)}`)}
                          className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full text-[10px] font-bold shadow-sm"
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
            className="w-full py-3 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60"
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
                  .toUpperCase() || "SP";
              const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${draft.customer_name || "Finonest"}`;
              const newCar = newCarName(draft);

              return (
                <div
                  key={draft.id}
                  onClick={() =>
                    setExpandedCardId(isExpanded ? null : draft.id)
                  }
                  className="bg-white rounded-2xl shadow-sm border border-slate-100/80 overflow-hidden cursor-pointer hover:shadow-md transition-shadow duration-200"
                >
                  {/* TOP ROW: Avatar + Name + Status */}
                  <div className="flex gap-3 items-center pt-3 pr-3 pl-3">
                    <div className="w-12 h-12 rounded-full bg-[#FFCA28] border-2 border-white flex items-center justify-center text-white shrink-0 overflow-hidden shadow-sm">
                      <img
                        src={avatarUrl}
                        alt={initials}
                        className="w-11 h-11 object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <h3 className="text-sm font-bold text-slate-800 leading-tight uppercase truncate">
                          {draft.customer_name}
                        </h3>
                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-md border shrink-0 bg-amber-50 text-amber-700 border-amber-100">
                          {draft.isLeadDraft ? "DRAFT LEAD" : "SAVED DRAFT"}
                        </span>
                      </div>
                      <p className="text-[10px] font-medium text-slate-400 tracking-tight truncate">
                        {draft.phone}
                      </p>
                      {newCar && (
                        <p className="text-[10px] font-medium text-slate-400 tracking-tight">
                          {`${newCar.car} ${newCar.variant}`.trim()}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* FULL WIDTH: Product/Date grid */}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 px-3 pt-3 pb-3 mt-2 border-t border-slate-50 text-[11px] leading-tight">
                    <div>
                      <p className="text-slate-400 font-medium mb-0.5">
                        Product
                      </p>
                      <p className="font-bold text-slate-800 uppercase">
                        {caseTypeLabel(draft.case_type).product}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400 font-medium mb-0.5">
                        Date & Time
                      </p>
                      <p className="font-bold text-slate-800">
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
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-slate-400 font-medium mb-0.5">
                            Estimated Loan
                          </p>
                          <p className="font-bold text-slate-800">
                            ₹
                            {Number(draft.amount || 0).toLocaleString(
                              "en-IN",
                            )}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-400 font-medium mb-0.5">
                            Remarks / Comments
                          </p>
                          <p className="font-bold text-slate-800 truncate">
                            {draft.remarks || "No remarks recorded"}
                          </p>
                        </div>
                      </div>
                      <div
                        className="flex items-center justify-between pt-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <a
                          href={`tel:${draft.phone}`}
                          className="text-xs font-bold text-indigo-600 hover:text-indigo-800 transition-colors"
                        >
                          Connect with Customer
                        </a>
                        <button
                          onClick={() => {
                            if (draft.isLeadDraft) {
                              // For incomplete leads, redirect to AddLead with the exact step
                              navigate(`/add-lead?leadId=${draft.realId}&hasDraft=true&step=${draft.step}`);
                            } else {
                              navigate(
                                `/add-lead?leadId=${draft.realId || ""}&hasDraft=true&step=${draft.step}`,
                              );
                            }
                          }}
                          className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full text-[10px] font-bold shadow-sm"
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
