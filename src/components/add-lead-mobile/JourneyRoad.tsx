import { Check } from "lucide-react";
import { ds, dsFont } from "@/components/mobile-home/tokens";

// The website's 7 steps in three stretches (see `journeyProgress`).
export const JOURNEY_STOPS = ["Customer & car", "Lender & income", "Docs & review"] as const;

// Road geometry (px).
const POST = 20; // signpost size
const EDGE = 9; // signpost / finish inset from the road's ends
const CAR_W = 40; // car width (the app's 34×20 tracker car, scaled)
const FINISH = 20; // chequered finish size

/** The Auto Loans app's tracker car (`DsIcons.trackerCar`), side view. */
function TrackerCar() {
  return (
    <svg viewBox="0 0 34 20" width={CAR_W} height={(CAR_W * 20) / 34} aria-hidden>
      <path d="M3 13l3-6a3 3 0 0 1 2.7-1.7h12.6a3 3 0 0 1 2.4 1.2l3.3 4.5 3.2.7A2 2 0 0 1 32 13.6V16H3z" fill="#00BED8" />
      <path d="M10 7h6v4H8.5zM18 7h4l2.5 4H18z" fill="#0B1924" opacity="0.55" />
      <circle cx="9" cy="16" r="3" fill="#FFFFFF" stroke="#0B1924" strokeWidth="2" />
      <circle cx="25" cy="16" r="3" fill="#FFFFFF" stroke="#0B1924" strokeWidth="2" />
    </svg>
  );
}

/** The app's 3×3 chequered finish square; lights up once the journey is done. */
function Finish({ reached }: { reached: boolean }) {
  return (
    <span
      className="grid grid-cols-3 grid-rows-3 overflow-hidden rounded-[5px] border-2"
      style={{ width: FINISH, height: FINISH, borderColor: reached ? ds.gold : ds.asphaltLine }}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span
          key={i}
          style={{
            background:
              (Math.floor(i / 3) + (i % 3)) % 2 === 0 ? (reached ? ds.surface : ds.slate) : ds.asphaltDark,
          }}
        />
      ))}
    </span>
  );
}

/**
 * The lead journey's progress drawn as a road (Auto Loans app `JourneyRoad`):
 * three equal stretches, each starting at a signpost, and a chequered finish.
 * The car drives from just past the first signpost (so it never hides it) to
 * just before the finish as `progress` runs 0 → 1 (stage 1 is 0–⅓, stage 2
 * ⅓–⅔, stage 3 ⅔–1).
 */
export default function JourneyRoad({ progress, stops = JOURNEY_STOPS }: { progress: number; stops?: readonly string[] }) {
  // `stops`: one signpost per stop (default: the three stretches). With more than three, only the current stop's name shows under the road.
  const n = stops.length;
  const p = Math.min(1, Math.max(0, progress));
  const finished = p >= 1;
  const stage = finished ? n - 1 : Math.min(n - 1, Math.floor(p * n + 1e-9));
  const carStart = EDGE + POST + 2;
  const carTravel = `(100% - ${carStart + CAR_W + FINISH + EDGE + 4}px)`;

  return (
    <div role="img" aria-label={finished ? "Application complete" : `Stage ${stage + 1} of ${n}: ${stops[stage]}`}>
      <div
        className="relative h-[46px] rounded-full border"
        style={{ background: ds.asphalt, borderColor: ds.asphaltDark }}
        aria-hidden
      >
        <div
          className="absolute left-5 right-5 top-[21px] h-[2px]"
          style={{ backgroundImage: `repeating-linear-gradient(to right, ${ds.gold} 0 10px, transparent 10px 18px)` }}
        />
        {stops.map((stop, i) => {
          const state = finished || i < stage ? "done" : i === stage ? "current" : "ahead";
          return (
            <span
              key={stop}
              className="absolute top-1/2 flex -translate-y-1/2 items-center justify-center rounded-full border-[3px]"
              style={{
                width: POST,
                height: POST,
                left: `calc(${EDGE}px + ${(i / n) * 100}% - ${(i / n) * 2 * EDGE}px)`,
                background: state === "done" ? ds.teal : state === "current" ? ds.surface : ds.asphaltDark,
                borderColor: state === "ahead" ? ds.asphaltLine : ds.teal,
              }}
            >
              {state === "done" && <Check size={10} strokeWidth={4} color={ds.ink} />}
            </span>
          );
        })}
        <span className="absolute top-1/2 -translate-y-1/2" style={{ right: EDGE }}>
          <Finish reached={finished} />
        </span>
        <span
          className="absolute top-1/2 -translate-y-[45%] transition-[left] duration-700 ease-in-out motion-reduce:transition-none"
          style={{ left: `calc(${carStart}px + ${carTravel} * ${p})` }}
        >
          <TrackerCar />
        </span>
      </div>
      {n > 3 ? (
        <p className="mt-2 truncate text-[12px] font-bold" style={{ fontFamily: dsFont, color: ds.ink }} aria-hidden>
          <span style={{ color: ds.slate }}>{finished ? n : stage + 1}/{n}</span> · {stops[stage]}
        </p>
      ) : (
      <div className="mt-2 flex" aria-hidden>
        {stops.map((stop, i) => (
          <span
            key={stop}
            className="flex-1 truncate text-center text-[12px] font-bold"
            style={{ fontFamily: dsFont, color: i <= stage ? ds.ink : ds.slate }}
          >
            {stop}
          </span>
        ))}
      </div>
      )}
    </div>
  );
}
