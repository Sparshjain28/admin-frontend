import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Home,
  List,
  UserPlus,
  Wallet,
} from "lucide-react";
import menuTyre from "@/assets/home/menu_tyre.webp";
import { useAuth } from "@/contexts/AuthContext";
import { useIsTablet } from "@/hooks/use-mobile";

// Phone: same numbers as the Auto Partner app's DrivePartnerBottomNav.
// Tablet: a little bigger, as in the Figma tablet frame (570 x 66).
const SIZES = {
  phone: { height: 62, maxWidth: 440, icon: 22, label: 12.5 },
  tablet: { height: 66, maxWidth: 570, icon: 24, label: 14 },
};
const SLOT_GAP = 4;
const SLOT_PAD = 6;
const BAR_PAD = 6;
const MENU_INSET = 3; // the menu button sits 3px inside the bar's top and right edges

// The bar's outline: a pill whose right end has a round "C" cut where the menu
// button sits (cut radius = the button's radius + 6).
const barPath = (width: number, height: number) => {
  const r = height / 2;
  const cx = width - r;
  const cut = height / 2 - MENU_INSET + 6;
  return [
    `M ${r} 0 L ${cx - cut} 0 Q ${cx - cut + 3} 0 ${cx - cut + 6} 4`,
    `A ${cut} ${cut} 0 0 0 ${cx - cut + 6} ${height - 4}`,
    `Q ${cx - cut + 3} ${height} ${cx - cut} ${height} L ${r} ${height}`,
    `A ${r} ${r} 0 0 1 ${r} 0 Z`,
  ].join(" ");
};
// Flutter Curves.easeOutBack: slides, overshoots a little, then settles.
const EASE_OUT_BACK = "cubic-bezier(0.175, 0.885, 0.32, 1.275)";
const DURATION_MS = 750;

export default function MobileBottomNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const size = SIZES[useIsTablet() ? "tablet" : "phone"];
  const BAR_HEIGHT = size.height;
  const MENU_SPACE = BAR_HEIGHT + 8; // right end of the bar, kept free for the menu button
  const menuButton = BAR_HEIGHT - MENU_INSET * 2;

  // Admin portal tabs: Accountant, Loan Ops and Ops team have their own home and leads pages.
  const isAccountant = user?.role === "accountant";
  const isLoanOps = user?.role === "loan_operations";
  const isOpsTeam = user?.role === "operation_team" || user?.role === "ops_team";

  // Active index calculation
  const getActiveIndex = () => {
    const path = location.pathname.toLowerCase();
    if (path === "/dashboard" || path === "/loan-ops/dashboard" || path === "/ops/dashboard" || path === "/") return 0;
    if (path === "/loans" || path.startsWith("/loans") || path === "/offline-disbursement" || path === "/leads-list" || path.startsWith("/leads") || path === "/ops/leads") return 1;
    if (isLoanOps ? path === "/add-lead" || path === "/add-lead/" : path.startsWith("/payouts")) return 2;
    return -1;
  };

  const activeIndex = getActiveIndex();

  const getHomePath = () => {
    if (isLoanOps) return "/loan-ops/dashboard";
    if (isOpsTeam) return "/ops/dashboard";
    return "/dashboard";
  };

  const tabs = [
    {
      index: 0,
      label: "Home",
      icon: Home,
      path: getHomePath(),
    },
    {
      index: 1,
      label: "Leads",
      icon: List,
      path: isAccountant ? "/ops/leads" : "/leads-list",
    },
    {
      index: 2,
      label: isLoanOps ? "Add Lead" : "Payouts",
      icon: isLoanOps ? UserPlus : Wallet,
      path: isLoanOps ? "/add-lead" : "/payouts",
    },
  ];

  // Slots and the pill are positioned from the bar width so that they all
  // animate with one curve and stay in sync (the equal gaps move as widths change).
  const navRef = useRef<HTMLElement>(null);
  const [barWidth, setBarWidth] = useState(0);
  const [animate, setAnimate] = useState(false);

  useLayoutEffect(() => {
    const el = navRef.current;
    if (!el) return;
    const measure = () => setBarWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Turn transitions on only after the first layout so nothing flies in on load.
  useEffect(() => {
    if (barWidth === 0) return;
    const id = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(id);
  }, [barWidth]);

  // The open tab is twice as wide as a closed one; together they fill the bar.
  // With no tab open (other pages) all three share it equally.
  const usable = Math.max(0, barWidth - BAR_PAD - MENU_SPACE - SLOT_GAP * (tabs.length - 1));
  const collapsedSlot = usable / (tabs.length + (activeIndex >= 0 ? 1 : 0));
  const widths = tabs.map((t) => (t.index === activeIndex ? collapsedSlot * 2 : collapsedSlot));
  const lefts = widths.map(
    (_, i) => BAR_PAD + SLOT_GAP * i + widths.slice(0, i).reduce((a, b) => a + b, 0),
  );
  const outline = barPath(barWidth, BAR_HEIGHT);

  const move = animate ? `${DURATION_MS}ms ${EASE_OUT_BACK}` : "0ms";

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 mx-auto pointer-events-auto" style={{ height: BAR_HEIGHT, maxWidth: size.maxWidth }}>
      {/* Main Glass Floating Navigation Bar Container */}
      <nav
        ref={navRef}
        className="absolute inset-0"
      >
        {barWidth > 0 && (
          <>
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-white/30 backdrop-blur-[10px]"
              style={{ clipPath: `path("${outline}")` }}
            />
            {/* Shadow outside the outline only, after the glass so its blur does not pick the shadow up */}
            <svg aria-hidden className="pointer-events-none absolute inset-0 overflow-visible" width={barWidth} height={BAR_HEIGHT}>
              <defs>
                <mask id="bottom-bar-outside" maskUnits="userSpaceOnUse" x={-60} y={-60} width={barWidth + 120} height={BAR_HEIGHT + 120}>
                  <rect x={-60} y={-60} width={barWidth + 120} height={BAR_HEIGHT + 120} fill="white" />
                  <path d={outline} fill="black" />
                </mask>
              </defs>
              <g mask="url(#bottom-bar-outside)">
                <path d={outline} fill="rgba(15,23,42,0.16)" transform="translate(0 6)" style={{ filter: "blur(12px)" }} />
              </g>
            </svg>
            <svg aria-hidden className="pointer-events-none absolute inset-0 overflow-visible" width={barWidth} height={BAR_HEIGHT}>
              <path d={outline} fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth={1.5} />
            </svg>
          </>
        )}

        {/* Single sliding orange pill */}
        {barWidth > 0 && (
          <div
            aria-hidden
            className="absolute top-2 rounded-full bg-gradient-to-b from-[#FFB088] to-[#FF7A45] shadow-[0_3px_12px_1px_rgba(255,122,69,0.4)] pointer-events-none"
            style={{
              height: BAR_HEIGHT - 16,
              width: Math.max(0, collapsedSlot * 2 - SLOT_PAD * 2),
              left: (activeIndex >= 0 ? lefts[activeIndex] : lefts[0]) + SLOT_PAD,
              opacity: activeIndex >= 0 ? 1 : 0,
              transition: `left ${move}, opacity 200ms ease-out`,
            }}
          />
        )}

        {barWidth > 0 &&
          tabs.map((tab, i) => {
            const IconComp = tab.icon;
            const isSelected = activeIndex === tab.index;

            return (
              <button
                key={tab.index}
                type="button"
                aria-label={tab.label}
                aria-current={isSelected ? "page" : undefined}
                onClick={() => navigate(tab.path)}
                className="absolute top-0 flex items-center justify-center overflow-hidden active:scale-95"
                style={{
                  height: BAR_HEIGHT,
                  left: lefts[i],
                  width: widths[i],
                  transition: `left ${move}, width ${move}`,
                }}
              >
                <IconComp
                  className="shrink-0"
                  size={size.icon}
                  strokeWidth={2.2}
                  style={{
                    color: isSelected ? "#FFFFFF" : "#475569",
                    transform: isSelected ? "scale(0.91)" : "scale(1)",
                    transition: `color ${DURATION_MS / 2}ms ease-out, transform ${DURATION_MS / 2}ms ease-out`,
                  }}
                />
                <span
                  className="ml-1 font-extrabold tracking-wide whitespace-nowrap text-white"
                  style={{
                    fontSize: size.label,
                    opacity: isSelected ? 1 : 0,
                    width: isSelected ? "auto" : 0,
                    // Label fades in once the pill is about half open, like Flutter.
                    transition: isSelected ? `opacity 300ms ease-out ${DURATION_MS / 2}ms` : "opacity 100ms",
                  }}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
      </nav>

      {/* Menu button: orange steering-wheel tyre art in the bar's cut, opens the drawer */}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event("openSidebar"))}
        className="absolute rounded-full shadow-[0_6px_16px_rgba(0,0,0,0.25)] active:scale-95 transition-transform motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A45]"
        style={{ top: MENU_INSET, right: MENU_INSET, width: menuButton, height: menuButton }}
        title="Open Drawer Menu"
        aria-label="Open menu"
      >
        <img src={menuTyre} alt="" width={menuButton} height={menuButton} className="block h-full w-full select-none" draggable={false} />
      </button>
    </div>
  );
}
