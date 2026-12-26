import { ChevronLeft } from "lucide-react";
import { ds, dsFont } from "@/components/mobile-home/tokens";
import JourneyRoad from "./JourneyRoad";

/**
 * Top of every mobile lead screen (Auto Loans app `JourneyScaffold` header):
 * a pale-sky band with rounded bottom corners holding the back button, the
 * eyebrow + title, and the road. It bleeds to the screen edges (-mx-4 / -mt-4
 * cancel the form's own padding) and clears the status bar / notch.
 * Mobile only; the desktop form keeps its own header.
 */
export default function JourneyHeader({
  eyebrow,
  title,
  progress,
  onBack,
}: {
  eyebrow: string;
  title: string;
  progress: number;
  onBack: () => void;
}) {
  return (
    <div
      className="md:hidden -mx-4 -mt-4 mb-5 rounded-b-[32px] px-4 pb-5"
      style={{ background: ds.band, paddingTop: "calc(env(safe-area-inset-top, 0px) + 18px)" }}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border transition-transform active:scale-95 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{ background: ds.surface, borderColor: ds.inkBorder, color: ds.ink, outlineColor: ds.tealDark }}
        >
          <ChevronLeft size={22} strokeWidth={2.4} />
        </button>
        <div className="min-w-0" style={{ fontFamily: dsFont }}>
          <p className="truncate text-[11px] font-extrabold uppercase" style={{ color: ds.tealDark, letterSpacing: "1.6px" }}>
            {eyebrow}
          </p>
          <h2 className="truncate text-[22px] font-extrabold uppercase leading-tight" style={{ color: ds.ink }}>
            {title}
          </h2>
        </div>
      </div>
      <div className="mt-[18px]">
        <JourneyRoad progress={progress} />
      </div>
    </div>
  );
}
