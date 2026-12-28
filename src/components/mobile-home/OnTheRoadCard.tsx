import { ds, dsFont } from "./tokens";

export type RoadStat = { value: number; label: string };

/**
 * The lead pipeline drawn as a road with one stop per stage
 * (Flutter Connect-2 OnTheRoadCard). Shows a skeleton while loading and a
 * "Try again" when the figures could not be fetched.
 */
export default function OnTheRoadCard({
  stats,
  loading,
  error,
  onRetry,
}: {
  stats: RoadStat[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  const summary = loading
    ? "Lead pipeline, loading"
    : `Lead pipeline: ${stats.map((s) => `${s.value} ${s.label}`).join(", ")}`;

  return (
    <div
      className="rounded-[22px] border px-4 pt-[18px] pb-4"
      style={{ background: ds.surface, borderColor: ds.line, fontFamily: dsFont }}
    >
      <div className="relative h-10 rounded-[20px]" style={{ background: ds.asphalt }} aria-hidden>
        <div
          className="absolute left-[18px] right-[18px] top-[19px] h-[2px]"
          style={{ backgroundImage: `repeating-linear-gradient(to right, ${ds.gold} 0 12px, transparent 12px 22px)` }}
        />
        <div className="absolute inset-0 flex">
          {stats.map((s, i) => {
            const last = i === stats.length - 1;
            return (
              <div key={s.label} className="flex flex-1 items-center justify-center">
                <span
                  className="block h-[26px] w-[26px] rounded-full"
                  style={{
                    background: last ? ds.gold : ds.surface,
                    border: `4px solid ${last ? ds.surface : ds.teal}`,
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>

      {error ? (
        <div className="mt-3 flex items-center justify-between gap-3" role="alert">
          <p className="text-[12px]" style={{ color: ds.slateDark }}>
            Couldn't load your leads.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="shrink-0 rounded-full px-3 py-1.5 text-[12px] font-bold"
            style={{ color: ds.tealDark, background: ds.band }}
          >
            Try again
          </button>
        </div>
      ) : (
        <div className="mt-3 flex" role="group" aria-label={summary}>
          {stats.map((s) => (
            <div key={s.label} className="flex min-w-0 flex-1 flex-col items-center" aria-hidden>
              {loading ? (
                <span className="my-1 block h-[22px] w-8 animate-pulse rounded" style={{ background: ds.line }} />
              ) : (
                <span className="text-[22px] font-extrabold leading-tight" style={{ color: ds.ink }}>
                  {s.value}
                </span>
              )}
              <span
                className="mt-0.5 max-w-full truncate text-[11px] font-semibold"
                style={{ color: ds.slateDark }}
              >
                {s.label}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
