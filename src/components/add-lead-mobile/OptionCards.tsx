import type { LucideIcon } from "lucide-react";
import { Check } from "lucide-react";
import { ds, dsFont } from "@/components/mobile-home/tokens";

export type Option = { value: string; title: string; subtitle?: string; icon?: LucideIcon };

/**
 * One-choice list as tappable cards (Auto Loans app option rows): optional icon
 * tile, title + subtitle, and a round tick on the right. `columns={2}` lays
 * short options side by side (e.g. Owned / Rented).
 */
export default function OptionCards({
  label,
  hint,
  options,
  value,
  onChange,
  error,
  columns = 1,
}: {
  label?: string;
  hint?: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
  columns?: 1 | 2;
}) {
  return (
    <fieldset style={{ fontFamily: dsFont }}>
      {label && (
        <legend className="text-[17px] font-extrabold uppercase" style={{ color: ds.ink }}>
          {label}
        </legend>
      )}
      {hint && (
        <p className="mt-1 text-[14px]" style={{ color: ds.slateDark }}>
          {hint}
        </p>
      )}
      <div
        role="radiogroup"
        aria-label={label}
        className={`${label || hint ? "mt-3" : ""} grid gap-2.5 ${columns === 2 ? "grid-cols-2" : "grid-cols-1"}`}
      >
        {options.map((o) => {
          const selected = value === o.value;
          const Icon = o.icon;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(o.value)}
              className="flex w-full items-center gap-3 rounded-[18px] border-2 px-3.5 py-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{ background: ds.surface, borderColor: selected ? ds.teal : ds.line, outlineColor: ds.tealDark }}
            >
              {Icon && (
                <span
                  aria-hidden
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"
                  style={{ background: selected ? ds.teal : "#EAF4FB", color: selected ? ds.ink : ds.tealDark }}
                >
                  <Icon size={19} strokeWidth={2} />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block break-words text-[15px] font-bold" style={{ color: ds.ink }}>
                  {o.title}
                </span>
                {o.subtitle && (
                  <span className="mt-0.5 block text-[12.5px]" style={{ color: ds.slateDark }}>
                    {o.subtitle}
                  </span>
                )}
              </span>
              <span
                aria-hidden
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2"
                style={{ background: selected ? ds.teal : ds.surface, borderColor: selected ? ds.teal : ds.inkBorder }}
              >
                {selected && <Check size={14} strokeWidth={3.5} color={ds.ink} />}
              </span>
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[12px] font-semibold text-red-600">
          {error}
        </p>
      )}
    </fieldset>
  );
}
