import { ArrowRight } from "lucide-react";
import { ds, dsFont } from "@/components/mobile-home/tokens";

/**
 * Exact match for Flutter `CarLoader.inline`:
 * the trackerCar bouncing twice per 1200ms loop with 3 exhaust smoke puffs
 * drifting backward and fading out. Respects `prefers-reduced-motion`.
 */
function CarLoaderInline({ color }: { color: string }) {
  return (
    <span className="relative inline-flex h-[18px] w-[54px] shrink-0 items-center justify-end overflow-visible" aria-hidden>
      <style>{`
        @keyframes finonestCarBob {
          0%, 50%, 100% { transform: translateY(0); }
          25%, 75% { transform: translateY(-1.4px); }
        }
        @keyframes finonestSmoke1 {
          0% { transform: translate(0, 0) scale(0.7); opacity: 0.65; }
          100% { transform: translate(-18px, -4px) scale(1.7); opacity: 0; }
        }
        @keyframes finonestSmoke2 {
          0% { transform: translate(0, 0) scale(0.6); opacity: 0.55; }
          100% { transform: translate(-15px, -2px) scale(1.5); opacity: 0; }
        }
        @keyframes finonestSmoke3 {
          0% { transform: translate(0, 0) scale(0.65); opacity: 0.5; }
          100% { transform: translate(-20px, -5px) scale(1.8); opacity: 0; }
        }
        .finonest-car-bob { animation: finonestCarBob 1.2s ease-in-out infinite; }
        .finonest-smoke-1 { animation: finonestSmoke1 1.2s linear infinite; }
        .finonest-smoke-2 { animation: finonestSmoke2 1.2s linear 0.4s infinite; }
        .finonest-smoke-3 { animation: finonestSmoke3 1.2s linear 0.8s infinite; }
        @media (prefers-reduced-motion: reduce) {
          .finonest-car-bob, .finonest-smoke-1, .finonest-smoke-2, .finonest-smoke-3 {
            animation: none;
          }
        }
      `}</style>
      {/* Exhaust smoke puffs behind the car */}
      <span
        className="finonest-smoke-1 pointer-events-none absolute bottom-[3px] left-[19px] h-[4px] w-[4px] rounded-full"
        style={{ background: color, opacity: 0.55 }}
      />
      <span
        className="finonest-smoke-2 pointer-events-none absolute bottom-[4px] left-[19px] h-[3.5px] w-[3.5px] rounded-full"
        style={{ background: color, opacity: 0.45 }}
      />
      <span
        className="finonest-smoke-3 pointer-events-none absolute bottom-[3px] left-[19px] h-[4px] w-[4px] rounded-full"
        style={{ background: color, opacity: 0.4 }}
      />
      {/* TrackerCar SVG (34x20 aspect ratio) */}
      <svg
        viewBox="0 0 34 20"
        width={30}
        height={18}
        className="finonest-car-bob relative z-10"
      >
        <path
          d="M3 13l3-6a3 3 0 0 1 2.7-1.7h12.6a3 3 0 0 1 2.4 1.2l3.3 4.5 3.2.7A2 2 0 0 1 32 13.6V16H3z"
          fill={color}
        />
        <path d="M10 7h6v4H8.5zM18 7h4l2.5 4H18z" fill="#FFFFFF" opacity="0.32" />
        <circle cx="9" cy="16" r="2.8" fill="#FFFFFF" stroke={color} strokeWidth="1.6" />
        <circle cx="25" cy="16" r="2.8" fill="#FFFFFF" stroke={color} strokeWidth="1.6" />
      </svg>
    </span>
  );
}

/**
 * Full-width primary action (Auto Loans app `DriveButton`): teal pill with an
 * arrow. While `busy` it shows the moving CarLoader animation and stays locked,
 * so a double tap sends one request. `disabled` greys it out when the step's
 * own rule says it cannot go on yet.
 */
export default function DriveButton({
  label,
  busyLabel = "Please wait…",
  busy = false,
  disabled = false,
  onClick,
}: {
  label: string;
  busyLabel?: string;
  busy?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      aria-busy={busy}
      className="flex h-14 w-full items-center justify-center gap-3 rounded-[20px] text-[17px] font-extrabold transition-transform active:scale-[0.99] disabled:opacity-50 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      style={{ background: ds.teal, color: ds.ink, fontFamily: dsFont, outlineColor: ds.tealDark }}
    >
      {busy ? (
        <>
          <span>{busyLabel}</span>
          <CarLoaderInline color={ds.ink} />
        </>
      ) : (
        <>
          <span>{label}</span>
          <span
            aria-hidden
            className="flex h-9 w-9 items-center justify-center rounded-full"
            style={{ background: "rgba(14,116,144,0.18)" }}
          >
            <ArrowRight size={18} strokeWidth={2.5} />
          </span>
        </>
      )}
    </button>
  );
}
