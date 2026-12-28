import { useState } from "react";
import { Check, Info, MapPin } from "lucide-react";
import { resolveImageUrl } from "@/lib/api";
import { ds, dsFont } from "@/components/mobile-home/tokens";

export type LenderCardData = {
  name: string;
  logoUrl?: string;
  upto: string; // e.g. "Upto ₹4.05L"
  roi: string;
  emi: string;
  tenure: string;
  branch?: string;
  scheme?: string;
  recommended: boolean;
  ineligible: boolean;
  reasons: string[];
  breNote: boolean;
  selected: boolean;
};

/**
 * One lender in the Auto Loans app's "Lender line-up": logo, name and top
 * amount, ROI / EMI / tenure, the nearest branch, then Share and Apply.
 * Tapping the card selects the lender (the website's card tap); Apply selects
 * and moves on. All figures arrive already worked out by the lender step.
 */
export default function LenderCard({
  data,
  onSelect,
  onApply,
  onShare,
}: {
  data: LenderCardData;
  onSelect: () => void;
  onApply: () => void;
  onShare: () => void;
}) {
  const [logoFailed, setLogoFailed] = useState(false);
  const [showReasons, setShowReasons] = useState(false);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={data.selected}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`relative mb-3 cursor-pointer rounded-[22px] border-2 p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${data.ineligible ? "opacity-80" : ""}`}
      style={{ background: ds.surface, borderColor: data.selected ? ds.teal : ds.line, fontFamily: dsFont, outlineColor: ds.tealDark }}
    >
      {(data.recommended || data.ineligible) && (
        <span
          className="absolute right-5 top-0 rounded-b-md px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider"
          style={data.ineligible ? { background: "#E2E8F0", color: ds.slateDark } : { background: "#FEF3C7", color: "#B45309" }}
        >
          {data.ineligible ? "Ineligible" : "Recommended"}
        </span>
      )}

      <div className="flex items-center gap-3 pt-1.5">
        <span className="flex h-11 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border bg-white p-1" style={{ borderColor: ds.line }}>
          {data.logoUrl && !logoFailed ? (
            <img src={resolveImageUrl(data.logoUrl)} alt="" className="h-full w-full object-contain" onError={() => setLogoFailed(true)} />
          ) : (
            <span className="text-[12px] font-extrabold" style={{ color: ds.slateDark }}>
              {data.name.substring(0, 2).toUpperCase()}
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-extrabold" style={{ color: ds.ink }}>
            {data.name}
            {data.breNote && <span className="text-red-500">*</span>}
          </span>
          <span className="block text-[14px] font-bold" style={{ color: ds.tealDark }}>
            {data.upto}
          </span>
        </span>
        <span
          aria-hidden
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2"
          style={{ background: data.selected ? ds.teal : ds.surface, borderColor: data.selected ? ds.teal : ds.inkBorder }}
        >
          {data.selected && <Check size={14} strokeWidth={3.5} color={ds.ink} />}
        </span>
      </div>

      {data.scheme && (
        <p className="mt-2 text-[12px] font-medium" style={{ color: ds.slateDark }}>
          Selected scheme: {data.scheme}
        </p>
      )}

      <dl className="mt-3 grid grid-cols-3 gap-2">
        {[
          { label: "Rate of interest", value: data.roi },
          { label: "EMI / month", value: data.emi, accent: true },
          { label: "Tenure", value: data.tenure },
        ].map((f) => (
          <div key={f.label} className="min-w-0">
            <dt className="text-[12px]" style={{ color: ds.slateDark }}>
              {f.label}
            </dt>
            <dd className="mt-0.5 break-words text-[14px] font-extrabold leading-snug" style={{ color: f.accent ? ds.tealDark : ds.ink }}>
              {f.value}
            </dd>
          </div>
        ))}
      </dl>

      {data.branch && (
        <p className="mt-3 flex items-center gap-1.5 text-[13px]" style={{ color: ds.slateDark }}>
          <MapPin size={15} aria-hidden className="shrink-0" />
          <span className="truncate">Nearest branch: {data.branch}</span>
        </p>
      )}

      {data.ineligible && data.reasons.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowReasons((v) => !v);
            }}
            aria-expanded={showReasons}
            className="flex items-center gap-1 text-[12px] font-bold"
            style={{ color: ds.slateDark }}
          >
            <Info size={13} aria-hidden /> Why not eligible
          </button>
          {showReasons && (
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[12px]" style={{ color: ds.slateDark }}>
              {data.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-4 flex gap-2.5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onShare();
          }}
          className="h-12 flex-1 rounded-[14px] border-2 text-[15px] font-bold"
          style={{ borderColor: ds.line, color: ds.tealDark, background: ds.surface }}
        >
          Share
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onApply();
          }}
          className="h-12 flex-[1.4] rounded-[14px] text-[16px] font-extrabold"
          style={{ background: ds.teal, color: ds.ink }}
        >
          Apply
        </button>
      </div>

      {data.breNote && (
        <p className="mt-2 text-center text-[10px]" style={{ color: ds.slate }}>
          *The calculation is done according to our lender policy.
        </p>
      )}
    </div>
  );
}
