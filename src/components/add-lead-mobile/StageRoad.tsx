import { ds } from "@/components/mobile-home/tokens";

export type RoadStage = {
  stops: readonly [string, string, string, string];
  /** 0..3 index of the current stage */
  index: number;
  rejected?: boolean;
};

export function loanStageToRoad(stage?: string): RoadStage {
  const s = (stage || "").toUpperCase();
  if (s.includes("DISBURSED")) {
    return { stops: ["Lead", "Login", "Sanction", "Disbursed"], index: 3 };
  }
  if (s.includes("REJECTED")) {
    return { stops: ["Lead", "Login", "Sanction", "Rejected"], index: 2, rejected: true };
  }
  if (s.includes("APPROVED") || s.includes("SANCTION")) {
    return { stops: ["Lead", "Login", "Sanction", "Disbursed"], index: 2 };
  }
  if (s.includes("LOGIN")) {
    return { stops: ["Lead", "Login", "Sanction", "Disbursed"], index: 1 };
  }
  return { stops: ["Lead", "Login", "Sanction", "Disbursed"], index: 0 };
}

export function draftStepToRoad(step?: number): RoadStage {
  const n = Number(step || 1);
  const index = n >= 7 ? 3 : n === 6 ? 2 : n >= 4 ? 1 : 0;
  return { stops: ["Lead", "Lender", "KYC", "Submit"], index };
}

const STOP_POSITIONS = ["10%", "36%", "64%", "90%"] as const;

/**
 * Compact 4-stop 3D asphalt road tracker with an angled 3D car resting on it,
 * used on Loans and Drafts cards instead of a small status pill.
 */
export default function StageRoad({
  stops,
  index,
  rejected = false,
}: RoadStage) {
  const clamped = Math.max(0, Math.min(3, index));
  const carLeft = STOP_POSITIONS[clamped];
  const bodyTop = rejected ? "#FB7185" : "#22D3EE";
  const bodyBottom = rejected ? "#E11D48" : "#0284C7";
  const bodyDark = rejected ? "#9F1239" : "#0369A1";

  return (
    <div
      className="px-6 pt-3 pb-1.5"
      role="img"
      aria-label={`Current stage: ${stops[clamped]}`}
    >
      <div className="relative mx-auto w-[92%] overflow-visible">
        {/* 3D asphalt road */}
        <div
          className="relative h-[22px] rounded-full border border-[#07111A]"
          style={{
            background: "linear-gradient(180deg, #162B3D 0%, #0B1924 65%, #07111A 100%)",
            boxShadow:
              "inset 0 2px 4px rgba(0,0,0,0.65), inset 0 -1px 1px rgba(255,255,255,0.08), 0 2px 6px rgba(11,25,36,0.22)",
          }}
          aria-hidden
        >
          {/* Subtle top road edge highlight */}
          <div className="pointer-events-none absolute inset-x-3 top-[2px] h-[1px] rounded-full bg-white/10" />
          {/* Dashed center lane */}
          <div
            className="absolute left-3 right-3 top-1/2 -translate-y-1/2 h-[2px] opacity-90"
            style={{
              backgroundImage: `repeating-linear-gradient(to right, ${ds.gold} 0 8px, transparent 8px 15px)`,
            }}
          />
        </div>

        {/* 3/4-angled 3D car sitting on the road */}
        <div
          className="pointer-events-none absolute -top-[9px] -translate-x-1/2 transition-all duration-300"
          style={{ left: carLeft }}
          aria-hidden
        >
          <svg viewBox="0 0 46 28" width={38} height={23} className="drop-shadow-[0_3px_3px_rgba(0,0,0,0.45)]">
            <defs>
              <linearGradient id={`carBody-${rejected ? "r" : "c"}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={bodyTop} />
                <stop offset="100%" stopColor={bodyBottom} />
              </linearGradient>
            </defs>
            {/* Ground contact shadow */}
            <ellipse cx="23" cy="23.5" rx="18" ry="2.6" fill="#000000" opacity="0.45" />
            {/* Lower side skirt / 3D depth */}
            <path
              d="M6 18.5L8.5 13l5-5.2c1.1-1.1 2.6-1.8 4.2-1.8h10.5c1.7 0 3.3.7 4.4 2l3.8 4.4 4.2 1.2c1.4.4 2.4 1.6 2.4 3.1v2.8c0 .8-.7 1.5-1.5 1.5H7.5c-.8 0-1.5-.7-1.5-1.5v-1z"
              fill={bodyDark}
            />
            {/* Main sculpted 3D body */}
            <path
              d="M5 17.5l2.3-5.2 4.8-5.3c1.1-1.2 2.6-1.9 4.3-1.9h10.6c1.7 0 3.3.7 4.4 2l3.7 4.3 4.3 1.1c1.4.4 2.6 1.6 2.6 3.1v2.4c0 .8-.7 1.5-1.5 1.5H6.5c-.8 0-1.5-.7-1.5-1.5v-.5z"
              fill={`url(#carBody-${rejected ? "r" : "c"})`}
            />
            {/* Roof highlight */}
            <path
              d="M15.2 6.3h11.2c1 0 2 .4 2.7 1.1l1.2 1.2H13.5l1.7-2.3z"
              fill="#FFFFFF"
              opacity="0.28"
            />
            {/* Tinted 3D windshield + side windows */}
            <path
              d="M13.2 11.4l2.7-3.6c.4-.5 1-.8 1.6-.8h4.5v4.4h-8.8z"
              fill="#0B1924"
              opacity="0.72"
            />
            <path
              d="M23.4 7h4.2c.8 0 1.6.4 2.1 1l2.8 3.4h-9.1V7z"
              fill="#0B1924"
              opacity="0.8"
            />
            {/* Windshield glass glint */}
            <path d="M25.2 7.6l2.4 3.2h-1.2l-2.3-3.2h1.1z" fill="#FFFFFF" opacity="0.35" />
            {/* Headlight */}
            <ellipse cx="40.2" cy="15.2" rx="1.6" ry="1.1" fill="#FEF08A" />
            {/* Front & rear 3D alloy wheels */}
            <circle cx="13" cy="20.5" r="3.7" fill="#0F172A" stroke="#E2E8F0" strokeWidth="1.2" />
            <circle cx="13" cy="20.5" r="1.4" fill="#94A3B8" />
            <circle cx="33.5" cy="20.5" r="3.7" fill="#0F172A" stroke="#E2E8F0" strokeWidth="1.2" />
            <circle cx="33.5" cy="20.5" r="1.4" fill="#94A3B8" />
          </svg>
        </div>
      </div>

      <div className="mx-auto mt-1.5 flex w-[92%] items-center justify-between px-0.5">
        {stops.map((label, i) => {
          const isCurrent = i === clamped;
          const isPast = i < clamped;
          return (
            <span
              key={label}
              className={`text-[10px] leading-none tracking-tight ${
                isCurrent
                  ? rejected
                    ? "font-extrabold text-rose-600"
                    : "font-extrabold text-slate-800"
                  : isPast
                    ? "font-semibold text-slate-600"
                    : "font-medium text-slate-400"
              }`}
            >
              {label}
            </span>
          );
        })}
      </div>
    </div>
  );
}
