import { API_URL, getAuthHeaders } from '@/lib/api';
import { useProtectedUploadUrl } from '@/lib/protectedUpload';
import { useState, useMemo, useRef, type CSSProperties } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { isIndividualExecutiveUser } from "@/lib/auth";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import NotificationBell from "@/components/NotificationBell";
import { TopBarSearch } from "@/components/PartnerTopBar";
import MetricStack, { type MetricCard } from "@/components/mobile-home/MetricStack";
import RideTypeCard from "@/components/mobile-home/RideTypeCard";
import { RIDE_TYPES, type RideType } from "@/components/mobile-home/rides";
import PitStopToolTile from "@/components/mobile-home/PitStopToolTile";
import OnTheRoadCard from "@/components/mobile-home/OnTheRoadCard";
import { ds, dsFont, formatInr, formatInrCompact, sectionTitleStyle } from "@/components/mobile-home/tokens";

import visitingCardIcon from "@/assets/visiting_card_icon.png";
import carValueArt from "@/assets/home/tool_car_val_3d.webp";
import emiArt from "@/assets/home/tool_emi_3d.webp";
import lenderArt from "@/assets/home/tool_lender_3d.webp";
import mascotAvatar from "@/assets/home/finoboy_avatar.webp";
import finonestMark from "@/assets/home/finonest_mark.webp";
import otherLoanArt from "@/assets/home/card_other_loan.svg";

const STATS_TIMEOUT_MS = 15_000;
const LOANS_LIMIT = 2000; // the most rows /loans returns

// Only the fields the slides read from /payouts/earnings and /loans.
type EarningRow = {
  status?: string;
  net_amount?: number | string | null;
  amount?: number | string | null;
  disbursement_date?: string | null;
  created_at?: string | null;
};
type LoanRow = { application_stage?: string; loan_amount?: number | string | null; disbursement_date?: string | null };

// Same four tools and routes as before; only the artwork and labels changed.
const PIT_STOP_TOOLS = [
  { label: "Resale value", image: carValueArt, background: "#E6F8EF", path: "/find-car-value" },
  { label: "EMI calc", image: emiArt, background: "#F1E9FF", path: "/tools/emi-calculator" },
  { label: "Find lender", image: lenderArt, background: "#E9F1FF", path: "/find-lender" },
  { label: "Visiting card", image: visitingCardIcon, background: "#E9F1FF", path: "/tools/visiting-card" },
];

// Phone and tablet home: a sixth card, "Other Loan", as on the laptop "Choose a loan product" page (coming soon).
const HOME_RIDES: RideType[] = [
  ...RIDE_TYPES,
  { title: "Other Loan", tagline: "More loan options", color: "#8E7CF8", art: otherLoanArt, comingSoon: true },
];

// Phone and tablet home, the same everywhere: New Car opens the Add Lead form with "New Car - Purchase"
// chosen; Used Car opens the Used Car Loan page (Add New Lead + lenders), which /loans shows when
// opened with state { view: "lenders" }, tablets included.
const NEW_CAR_LINK = "/add-lead?case_type=new_car_purchase";
const CV_LINK = "/add-lead?car=cv";
const TRACTOR_LINK = "/add-lead?car=tractor";

// Sonner's top offset (16px under 600px wide, else 32px) and the plate's height (smaller on phones,
// index.css): the "coming soon" plate stops just above the "Pick a ride" heading.
const toastTop = () => (window.innerWidth < 600 ? 16 : 32);
const plateHeight = () => (window.innerWidth < 768 ? 47 : 67);
const PLATE_GAP = 8;

// "On the road" stop -> loan stages counted under it.
// Rejected and cancelled loans are left out.
const ROAD_STEPS = [
  { label: "New leads", stages: ["SUBMITTED"] },
  { label: "Logged in", stages: ["LOGIN", "IN_PROCESS"] },
  { label: "Sanctioned", stages: ["APPROVED"] },
  { label: "Disbursed", stages: ["DISBURSED"] },
];

const isThisMonth = (date?: string | null) => {
  if (!date) return false;
  const at = new Date(date);
  const now = new Date();
  return at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth();
};

const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning,";
  if (hour < 17) return "Good afternoon,";
  return "Good evening,";
};

/** "tablet": the same pieces laid out for a 768-1023px screen (Figma "Tablet / DSA · Partner Dashboard"). */
export default function MobileDashboard({ layout = "phone" }: { layout?: "phone" | "tablet" }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const canViewPayouts = user?.role === "dsa" || isIndividualExecutiveUser(user);

  const [photoLoadFailed, setPhotoLoadFailed] = useState(false);
  // Phone header: while the search is open it takes the row and the greeting and name step aside.
  const [searchOpen, setSearchOpen] = useState(false);
  const rideSectionRef = useRef<HTMLElement>(null);
  const { url: resolvedPhotoUrl } = useProtectedUploadUrl(user?.photo_path?.trim());

  // ─── Fetch System Configuration & Page Permissions ───────────────────────
  useQuery({
    queryKey: ["system-config"],
    queryFn: async () => {
      const res = await fetch(`${API_URL}/config`, {
        headers: getAuthHeaders(),
      });
      return res.ok ? res.json() : [];
    },
    staleTime: 60_000,
    enabled: !!user,
  });

  // ─── Live Balance, Earnings & Stats (Flutter main branch parity) ───────────
  const {
    data: loans,
    isLoading: loansLoading,
    isError: loansError,
    refetch: refetchLoans,
  } = useQuery<LoanRow[]>({
    queryKey: ["dsa-dash-loans", user?.id],
    queryFn: async () => {
      const res = await fetch(`${API_URL}/loans`, {
        headers: getAuthHeaders(),
        signal: AbortSignal.timeout(STATS_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`loans ${res.status}`);
      return res.json();
    },
    retry: 1,
    staleTime: 30_000,
    enabled: !!user,
  });

  const {
    data: earnings,
    isLoading: earningsLoading,
    isError: earningsError,
  } = useQuery<EarningRow[]>({
    queryKey: ["earnings-mobile", user?.id],
    queryFn: async () => {
      const res = await fetch(`${API_URL}/payouts/earnings`, {
        headers: getAuthHeaders(),
        signal: AbortSignal.timeout(STATS_TIMEOUT_MS),
      });
      if (res.status === 403) return []; // roles without payouts have no earnings
      if (!res.ok) throw new Error(`earnings ${res.status}`);
      return res.json();
    },
    retry: 1,
    enabled: canViewPayouts,
  });

  // Approved and paid earnings: this month's (by the earning's own date) and the total.
  const { payoutThisMonth, payoutTillDate } = useMemo(() => {
    let month = 0;
    let total = 0;
    for (const e of Array.isArray(earnings) ? earnings : []) {
      if (!["approved", "confirmed", "paid"].includes((e.status || "").toLowerCase())) continue;
      const amount = Number(e.net_amount ?? e.amount) || 0;
      total += amount;
      if (isThisMonth(e.disbursement_date || e.created_at)) month += amount;
    }
    return { payoutThisMonth: month, payoutTillDate: total };
  }, [earnings]);

  // Both figures come from the same list the Loans page shows, so they always agree.
  // The month goes by disbursement date; a disbursed loan without one only counts in the total.
  const { disbursedThisMonth, disbursedInList } = useMemo(() => {
    let month = 0;
    let total = 0;
    for (const loan of Array.isArray(loans) ? loans : []) {
      if (loan.application_stage !== "DISBURSED") continue;
      const amount = Number(loan.loan_amount) || 0;
      total += amount;
      if (isThisMonth(loan.disbursement_date)) month += amount;
    }
    return { disbursedThisMonth: month, disbursedInList: total };
  }, [loans]);

  // The loans list is cut off at LOANS_LIMIT rows. Only then are the totals and stage
  // counts read from the all-time stats instead of the list.
  const loansCutOff = (loans?.length ?? 0) >= LOANS_LIMIT;
  const {
    data: pipeline,
    isLoading: pipelineLoading,
    isError: pipelineError,
    refetch: refetchPipeline,
  } = useQuery<{
    stageBreakdown?: { stage: string; count: number | string }[];
    allTimeDisbursed?: { amount?: number | string };
  }>({
    queryKey: ["dsa-dash-stats-all-time", user?.id],
    queryFn: async () => {
      const res = await fetch(`${API_URL}/dashboard/stats?timeline=all_time`, {
        headers: getAuthHeaders(),
        signal: AbortSignal.timeout(STATS_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`pipeline stats ${res.status}`);
      return res.json();
    },
    retry: 1,
    staleTime: 30_000,
    enabled: !!user && loansCutOff,
  });

  const disbursedTillDate = loansCutOff ? Number(pipeline?.allTimeDisbursed?.amount) || 0 : disbursedInList;
  const figuresLoading = loansLoading || (loansCutOff && pipelineLoading);
  const figuresError = loansError || (loansCutOff && pipelineError);

  // "On the road": where every lead stands right now (not a date range).
  const roadStats = useMemo(() => {
    const rows = loansCutOff
      ? (pipeline?.stageBreakdown ?? [])
      : (Array.isArray(loans) ? loans : []).map((loan) => ({ stage: loan.application_stage, count: 1 }));
    return ROAD_STEPS.map(({ label, stages }) => ({
      label,
      value: rows
        .filter((row) => stages.includes(String(row.stage).toUpperCase()))
        .reduce((sum, row) => sum + (Number(row.count) || 0), 0),
    }));
  }, [loans, loansCutOff, pipeline]);

  const photoUrl = !photoLoadFailed ? resolvedPhotoUrl : null;

  // Commission and withdrawal metrics are available only to eligible partners.
  const metricCards: MetricCard[] = [
    ...(canViewPayouts ? [{
      label: "Payout · This month",
      // On a failed load show a dash, never a misleading ₹0.
      amount: earningsError ? "—" : `₹${formatInr(payoutThisMonth)}`,
      secondary: earningsError ? "Couldn't load figures" : `Till date ₹${formatInrCompact(payoutTillDate)}`,
      loading: earningsLoading,
      action: "Withdraw ›",
      ariaLabel: "Payout this month",
      onOpen: () => navigate("/payouts"),
    }] : []),
    {
      label: "Disbursed · This month",
      amount: loansError ? "—" : `₹${formatInr(disbursedThisMonth)}`,
      secondary: figuresError ? "Couldn't load figures" : `Till date ₹${formatInrCompact(disbursedTillDate)}`,
      loading: figuresLoading,
      action: "View loans ›",
      ariaLabel: "Disbursed this month",
      onOpen: () => navigate("/loans"),
    },
  ];

  // Every ride opens the same page the old Loans card did.
  const openLoans = () => navigate("/loans");
  // "Coming soon" as a number plate on chains, hanging down to the "Pick a ride" heading and no lower.
  const showComingSoon = (ride: RideType) => {
    const headingTop = rideSectionRef.current?.getBoundingClientRect().top ?? 0;
    const drop = Math.max(0, Math.round(headingTop - toastTop() - plateHeight() - PLATE_GAP));
    toast.info(`${ride.title}: coming soon`, {
      id: "ride-coming-soon",
      className: "plate-toast plate-hang",
      style: { "--plate-drop": `${drop}px` } as CSSProperties,
    });
  };
  const rideColumns = Array.from({ length: Math.ceil(HOME_RIDES.length / 2) }, (_, c) =>
    HOME_RIDES.slice(c * 2, c * 2 + 2),
  );

  const openRide = (ride: RideType) => {
    if (ride.title === "New Car") navigate(NEW_CAR_LINK, { state: { from: "/dashboard", newLead: Date.now() } });
    else if (ride.title === "Used Car") navigate("/loans", { state: { from: "/dashboard", view: "lenders" } });
    else if (ride.title === "Commercial Vehicle") navigate(CV_LINK, { state: { from: "/dashboard", newLead: Date.now() } });
    else if (ride.title === "Tractor") navigate(TRACTOR_LINK, { state: { from: "/dashboard", newLead: Date.now() } });
    else openLoans();
  };

  if (layout === "tablet") {
    const tabletTitleStyle = { ...sectionTitleStyle, fontSize: "22px", letterSpacing: "-0.4px" };
    return (
      // The layout pads full-bleed pages by 24px from 640px up; the tablet home runs edge to edge.
      <div className="-mx-6 -mt-6 pb-6" style={{ background: ds.page, fontFamily: dsFont }}>
        <header className="relative z-20 rounded-b-[32px] px-[26px] pb-[26px] pt-[19px]" style={{ background: ds.band }}>
          {/* Same decoration as the phone header, clipped on its own so the notification popup is not. */}
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-b-[32px]">
            <img src={finonestMark} alt="" className="absolute inset-x-0 top-[18px] h-[calc(100%-36px)] w-full max-w-none object-contain opacity-30 blur-[5px]" />
          </div>

          <div className="relative flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate("/profile")}
              aria-label="Open profile"
              className="flex min-w-0 flex-1 items-center gap-[18px] text-left"
            >
              <span
                className="flex h-[60px] w-[60px] shrink-0 items-center justify-center overflow-hidden rounded-full"
                style={{ background: ds.avatar, border: `2.5px solid ${ds.avatarRing}` }}
              >
                <img
                  src={photoUrl || mascotAvatar}
                  alt=""
                  className="h-full w-full object-cover"
                  onError={photoUrl ? () => setPhotoLoadFailed(true) : undefined}
                />
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-medium" style={{ color: ds.slate }}>
                  {greeting()}
                </span>
                <span className="mt-0.5 block truncate text-[24px] font-extrabold leading-tight tracking-[-0.5px]" style={{ color: ds.ink }}>
                  {user?.name || "User"}
                </span>
              </span>
            </button>
            <div className="flex items-center gap-[9px]">
              <TopBarSearch variant="tile" />
              <NotificationBell variant="tile" />
            </div>
          </div>

          <div className="relative mt-[22px]">
            <MetricStack key={String(canViewPayouts)} cards={metricCards} />
          </div>
        </header>

        <div className="px-[26px]">
          <section ref={rideSectionRef} aria-labelledby="pick-a-ride" className="mt-6">
            <h2 id="pick-a-ride" className="uppercase" style={tabletTitleStyle}>
              Pick a ride to finance
            </h2>
            <div className="mt-[18px] grid grid-cols-3 gap-4">
              {HOME_RIDES.map((ride) => (
                <div key={ride.title} className="h-[182px]">
                  <RideTypeCard ride={ride} onClick={() => openRide(ride)} onComingSoon={() => showComingSoon(ride)} variant="corner" />
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="pit-stop-tools" className="mt-[29px]">
            <h2 id="pit-stop-tools" className="uppercase" style={tabletTitleStyle}>
              Pit stop tools
            </h2>
            <div className="mt-[18px] flex items-start gap-4">
              {PIT_STOP_TOOLS.map((tool) => (
                <PitStopToolTile
                  key={tool.label}
                  label={tool.label}
                  image={tool.image}
                  background={tool.background}
                  onClick={() => navigate(tool.path)}
                />
              ))}
            </div>
          </section>

          <section aria-labelledby="on-the-road" className="mt-7">
            <div className="flex items-center justify-between gap-3">
              <h2 id="on-the-road" className="uppercase" style={tabletTitleStyle}>
                On the road
              </h2>
              <button
                type="button"
                onClick={() => navigate("/leads-list")}
                className="py-2 text-[14px] font-bold"
                style={{ color: ds.tealDark }}
              >
                All leads ›
              </button>
            </div>
            <div className="mt-3">
              <OnTheRoadCard
                stats={roadStats}
                loading={figuresLoading}
                error={figuresError}
                onRetry={() => {
                  void refetchLoans();
                  if (loansCutOff) void refetchPipeline();
                }}
              />
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full font-sans overflow-hidden flex flex-col" style={{ background: ds.page }}>
      <style>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>

      {/* Main Scroll Container */}
      <div className="relative z-10 flex-1 flex flex-col overflow-y-auto no-scrollbar">
        {/* Header band: blurred Finonest mark, road-dash line, greeting and metric deck */}
        <header
          className="relative z-20 shrink-0 rounded-b-[32px] px-4 pb-3"
          // Clear of the status bar / notch (the page uses viewport-fit=cover),
          // like Flutter's `topPadding + 14`.
          style={{ background: ds.band, paddingTop: "calc(env(safe-area-inset-top, 0px) + 14px)" }}
        >
          {/* Decoration is clipped on its own so the notification popup is not. */}
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-b-[32px]">
            {/* Starts below the status bar (Flutter `topPadding + 18`) so its top is never cut. */}
            <img
              src={finonestMark}
              alt=""
              className="absolute inset-x-0 w-full max-w-none object-contain opacity-30 blur-[5px]"
              style={{
                top: "calc(env(safe-area-inset-top, 0px) + 18px)",
                height: "calc(100% - env(safe-area-inset-top, 0px) - 36px)",
              }}
            />
            <div
              className="absolute inset-x-0 bottom-[64px] h-1"
              style={{ backgroundImage: "repeating-linear-gradient(to right, rgba(11,30,54,0.08) 0 22px, transparent 22px 40px)" }}
            />
          </div>

          <div className="relative flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/profile")}
              aria-label="Open profile"
              className={`${searchOpen ? "hidden" : "flex"} min-w-0 flex-1 items-center gap-3 text-left`}
            >
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full"
                style={{ background: ds.avatar, border: `2.5px solid ${ds.avatarRing}` }}
              >
                {/* The partner's photo; our mascot when there is none or it does not load. */}
                <img
                  src={photoUrl || mascotAvatar}
                  alt=""
                  className="h-full w-full object-cover"
                  onError={photoUrl ? () => setPhotoLoadFailed(true) : undefined}
                />
              </span>
              <span className="min-w-0" style={{ fontFamily: dsFont }}>
                <span className="block text-[12px]" style={{ color: ds.slate }}>
                  {greeting()}
                </span>
                <span className="mt-0.5 block truncate text-[17px] font-extrabold" style={{ color: ds.ink }}>
                  {user?.name || "User"}
                </span>
              </span>
            </button>
            <div className={`flex items-center gap-[9px] ${searchOpen ? "min-w-0 flex-1" : ""}`}>
              <TopBarSearch variant="tile" fill onExpandedChange={setSearchOpen} />
              <NotificationBell variant="tile" />
            </div>
          </div>

          <div className="relative mt-[18px]">
            <MetricStack key={String(canViewPayouts)} cards={metricCards} />
          </div>
        </header>

        <div className="flex-1 pt-5 pb-5 relative z-10">
          {/* Pick a ride to finance: two cards per column, scrolled sideways */}
          <section ref={rideSectionRef} aria-labelledby="pick-a-ride">
            <h2 id="pick-a-ride" className="px-4 uppercase" style={sectionTitleStyle}>
              Pick a ride to finance
            </h2>
            <div className="mt-3.5 flex h-[310px] gap-3 overflow-x-auto px-4 scroll-px-4 no-scrollbar snap-x">
              {rideColumns.map((column) => (
                <div key={column[0].title} className="flex w-[200px] shrink-0 snap-start flex-col gap-3">
                  {column.map((ride) => (
                    <div key={ride.title} className="min-h-0 flex-1">
                      <RideTypeCard ride={ride} onClick={() => openRide(ride)} onComingSoon={() => showComingSoon(ride)} variant="corner" />
                    </div>
                  ))}
                  {column.length === 1 && <div className="flex-1" aria-hidden />}
                </div>
              ))}
            </div>
          </section>

          <div className="px-4">
            {/* Pit stop tools */}
            <section aria-labelledby="pit-stop-tools" className="mt-7">
              <h2 id="pit-stop-tools" className="uppercase" style={sectionTitleStyle}>
                Pit stop tools
              </h2>
              <div className="mt-3.5 flex items-start gap-2">
                {PIT_STOP_TOOLS.map((tool) => (
                  <PitStopToolTile
                    key={tool.label}
                    label={tool.label}
                    image={tool.image}
                    background={tool.background}
                    onClick={() => navigate(tool.path)}
                  />
                ))}
              </div>
            </section>

            {/* On the road: where the partner's leads stand now */}
            <section aria-labelledby="on-the-road" className="mt-7">
              <div className="flex items-center justify-between gap-3">
                <h2 id="on-the-road" className="uppercase" style={sectionTitleStyle}>
                  On the road
                </h2>
                <button
                  type="button"
                  onClick={() => navigate("/leads-list")}
                  className="py-2 text-[13px] font-bold"
                  style={{ color: ds.tealDark, fontFamily: dsFont }}
                >
                  All leads ›
                </button>
              </div>
              <div className="mt-3">
                <OnTheRoadCard
                  stats={roadStats}
                  loading={figuresLoading}
                  error={figuresError}
                  onRetry={() => {
                    void refetchLoans();
                    if (loansCutOff) void refetchPipeline();
                  }}
                />
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
