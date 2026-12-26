import { ds, dsFont } from "@/components/mobile-home/tokens";

export type SnapshotFact = { label: string; value: string; tone?: "good" | "warn" | "bad" };

const toneColor = (tone?: SnapshotFact["tone"]) =>
  tone === "good" ? "#059669" : tone === "warn" ? "#D97706" : tone === "bad" ? "#DC2626" : ds.ink;

/**
 * The app's RC check result: the number plate, a "Vehicle snapshot" card with
 * badges, the car's name and three key tiles, then a list of the other RC facts.
 * Display only; every value comes from the website's own RC / valuation data.
 */
export default function VehicleSnapshot({
  plate,
  title,
  badges,
  tiles,
  rows,
}: {
  plate: string;
  title: string;
  badges: string[];
  tiles: SnapshotFact[];
  rows: SnapshotFact[];
}) {
  return (
    <div className="space-y-4" style={{ fontFamily: dsFont }}>
      <div className="flex justify-center">
        <span className="flex h-11 overflow-hidden rounded-[10px] border-2" style={{ borderColor: ds.ink }}>
          <span className="flex w-9 items-center justify-center text-[10px] font-extrabold text-white" style={{ background: "#1D4ED8" }}>
            IND
          </span>
          <span className="flex items-center bg-white px-3.5 text-[20px] font-extrabold tracking-[0.1em]" style={{ color: ds.ink }}>
            {plate}
          </span>
        </span>
      </div>

      <div className="rounded-[22px] border-2 p-4" style={{ background: ds.surface, borderColor: ds.inkBorder }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] font-bold uppercase tracking-wide" style={{ color: ds.slate }}>
            Vehicle snapshot
          </span>
          <span className="flex flex-wrap gap-1.5">
            {badges.map((b) => (
              <span key={b} className="rounded-md px-2 py-1 text-[11px] font-bold text-white" style={{ background: "#10B981" }}>
                {b}
              </span>
            ))}
          </span>
        </div>
        <h3 className="mt-3 text-[20px] font-extrabold leading-tight" style={{ color: ds.ink }}>
          {title}
        </h3>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {tiles.map((t) => (
            <div key={t.label} className="min-w-0 overflow-hidden rounded-[14px] border px-2 py-2.5" style={{ background: "#F1F6FB", borderColor: ds.inkBorder }}>
              <p className="truncate text-[12px]" style={{ color: ds.slateDark }}>
                {t.label}
              </p>
              <p className="mt-0.5 whitespace-nowrap text-[clamp(12px,3.6vw,15px)] font-extrabold tracking-tight" style={{ color: toneColor(t.tone) }}>
                {t.value}
              </p>
            </div>
          ))}
        </div>
      </div>

      <dl className="rounded-[22px] border px-4" style={{ background: ds.surface, borderColor: ds.line }}>
        {rows.map((r, i) => (
          <div
            key={r.label}
            className={`flex items-center justify-between gap-3 py-3 ${i > 0 ? "border-t" : ""}`}
            style={{ borderColor: ds.line }}
          >
            <dt className="text-[14px]" style={{ color: ds.slateDark }}>
              {r.label}
            </dt>
            <dd className="min-w-0 truncate text-right text-[14px] font-bold" style={{ color: toneColor(r.tone) }}>
              {r.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
