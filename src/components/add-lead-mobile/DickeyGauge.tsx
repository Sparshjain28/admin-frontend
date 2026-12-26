import { ds, dsFont } from "@/components/mobile-home/tokens";

/** The app's "DICKEY LOAD x / n" fuel gauge: one segment per compulsory document, E to F. */
export default function DickeyGauge({ loaded, total }: { loaded: number; total: number }) {
  return (
    <div
      className="rounded-[22px] border-2 px-4 py-3.5"
      style={{ background: ds.surface, borderColor: ds.inkBorder, fontFamily: dsFont }}
      role="img"
      aria-label={`${loaded} of ${total} compulsory documents loaded`}
    >
      <div className="flex items-center justify-between" aria-hidden>
        <span className="text-[13px] font-bold uppercase tracking-[0.12em]" style={{ color: ds.slate }}>
          Dickey load
        </span>
        <span className="text-[20px] font-extrabold" style={{ color: ds.ink }}>
          {loaded} / {total}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-1.5" aria-hidden>
        <span className="text-[12px] font-bold" style={{ color: ds.slate }}>
          E
        </span>
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className="h-3 flex-1 rounded-full border"
            style={{ background: i < loaded ? ds.teal : "#E6F1FA", borderColor: i < loaded ? ds.teal : ds.inkBorder }}
          />
        ))}
        <span className="text-[12px] font-bold" style={{ color: ds.slate }}>
          F
        </span>
      </div>
    </div>
  );
}
