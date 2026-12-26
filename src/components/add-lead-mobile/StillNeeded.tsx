import { useEffect, useRef } from "react";
import { AlertCircle } from "lucide-react";
import { dsFont } from "@/components/mobile-home/tokens";

/**
 * Shown under a "Next" button while the step is not finished: it names what is
 * still missing instead of leaving the button silently dead. When the user taps
 * Next anyway (`attention` flips to true) it turns red and scrolls into view.
 */
export default function StillNeeded({ items, attention }: { items: string[]; attention: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (attention) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [attention]);

  if (items.length === 0) return null;
  return (
    <div
      ref={ref}
      role={attention ? "alert" : undefined}
      className="mt-3 flex gap-2 rounded-[14px] border px-3 py-2.5 text-[13px] leading-snug"
      style={{
        fontFamily: dsFont,
        background: attention ? "#FEF2F2" : "#FFF7ED",
        borderColor: attention ? "#FCA5A5" : "#FED7AA",
        color: attention ? "#B91C1C" : "#9A3412",
      }}
    >
      <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
      <p>
        <span className="font-bold">Still needed: </span>
        {items.join(", ")}
      </p>
    </div>
  );
}
