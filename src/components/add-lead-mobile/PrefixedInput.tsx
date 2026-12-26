import type { InputHTMLAttributes } from "react";
import { ds, dsFont } from "@/components/mobile-home/tokens";

// "plate" = Indian number plate (blue IND strip); "pan" = dark PAN strip.
const PREFIX = {
  plate: { text: "IND", background: "#1D4ED8" },
  pan: { text: "PAN", background: ds.ink },
} as const;

/**
 * The app's labelled input with a coloured strip on the left (vehicle number
 * plate / PAN card), in big spaced capitals. Everything else (value, events,
 * `required`, `maxLength`…) is passed straight to the <input>.
 */
export default function PrefixedInput({
  label,
  variant,
  ...input
}: { label: string; variant: keyof typeof PREFIX } & InputHTMLAttributes<HTMLInputElement>) {
  const prefix = PREFIX[variant];
  return (
    <label className="block" style={{ fontFamily: dsFont }}>
      <span className="mb-2 block text-[14px] font-semibold" style={{ color: ds.slateDark }}>
        {label}
      </span>
      <span
        className="flex h-[54px] overflow-hidden rounded-[14px] border-2 focus-within:ring-2"
        style={{ borderColor: ds.ink, ["--tw-ring-color" as string]: `${ds.teal}55` }}
      >
        <span
          aria-hidden
          className="flex w-[48px] shrink-0 items-center justify-center text-[11px] font-extrabold tracking-wide text-white"
          style={{ background: prefix.background }}
        >
          {prefix.text}
        </span>
        <input
          {...input}
          className="min-w-0 flex-1 bg-white px-4 text-[21px] font-extrabold uppercase tracking-[0.12em] outline-none placeholder:font-semibold placeholder:tracking-normal placeholder:normal-case placeholder:text-[15px]"
          style={{ color: ds.ink }}
        />
      </span>
    </label>
  );
}
