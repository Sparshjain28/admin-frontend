import { ArrowRight } from "lucide-react";
import { toast } from "sonner";
import type { RideType } from "./rides";
import { ds, dsFont } from "./tokens";

// White mixed with `share` of the product colour (Flutter Color.lerp).
const tint = (hex: string, share: number) => `color-mix(in srgb, ${hex} ${share * 100}%, white)`;

type Props = {
  ride: RideType;
  onClick: () => void;
  /** "corner": the phone look, same as the Auto Partner app. Default: centred (desktop dashboard). */
  variant?: "centered" | "corner";
  /** Replaces the default "coming soon" popup (the tablet home hangs it as a number plate). */
  onComingSoon?: () => void;
};

export default function RideTypeCard({ ride, onClick, variant = "centered", onComingSoon }: Props) {
  // One shared id, so repeated taps replace the message instead of piling up.
  const handleClick = ride.comingSoon
    ? onComingSoon ?? (() => toast.info(`${ride.title}: coming soon`, { id: "ride-coming-soon" }))
    : onClick;

  if (variant === "corner") {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-label={`${ride.title}. ${ride.tagline}`}
        className="relative block h-full w-full overflow-hidden rounded-[20px] border text-left transition-transform active:scale-[0.98] motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{
          // Glow from the bottom-right corner: 1.2 x the 149px card height, as in Flutter.
          background: `radial-gradient(circle 179px at 100% 100%, ${ride.color}, ${ride.color}70 50%, ${ride.color}00), ${ds.surface}`,
          borderColor: ds.line,
          fontFamily: dsFont,
          outlineColor: ds.tealDark,
        }}
      >
        <img
          src={ride.art}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute -right-1 bottom-1 h-[60%] w-[64%] object-contain object-right-bottom"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
        <span className="absolute left-3 right-[30%] top-3" aria-hidden>
          <span className="line-clamp-2 text-[15px] font-extrabold leading-[1.15]" style={{ color: ds.ink }}>
            {ride.title}
          </span>
          <span className="mt-1 line-clamp-2 text-[11.5px] font-medium leading-[1.3]" style={{ color: ds.slateDark }}>
            {ride.tagline}
          </span>
        </span>
        <span
          className="absolute bottom-3 left-3 flex h-[30px] w-[30px] items-center justify-center rounded-full"
          style={{ background: ds.teal, color: ds.ink }}
          aria-hidden
        >
          <ArrowRight size={15} strokeWidth={2.6} />
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`${ride.title}. ${ride.tagline}`}
      className="flex h-full w-full flex-col items-center overflow-hidden rounded-2xl px-2 pt-3 pb-1.5 text-center transition-transform active:scale-[0.98] motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      style={{
        background: `linear-gradient(to bottom, ${tint(ride.color, 0.12)}, ${tint(ride.color, 0.34)})`,
        fontFamily: dsFont,
        outlineColor: ds.tealDark,
      }}
    >
      <span
        // Long names ("Commercial Vehicle") get a smaller size so they stay on one line.
        className={`w-full truncate font-bold leading-[1.15] ${ride.title.length > 14 ? "text-[12.5px]" : "text-[15px]"}`}
        style={{ color: ds.ink }}
        aria-hidden
      >
        {ride.title}
      </span>
      <span className="mt-[3px] w-full truncate text-[11px] font-medium" style={{ color: ds.slateDark }} aria-hidden>
        {ride.tagline}
      </span>
      <span className="mt-1.5 flex min-h-0 w-full flex-1 items-end justify-center">
        <img
          src={ride.art}
          alt=""
          loading="lazy"
          decoding="async"
          className="max-h-full max-w-full object-contain object-bottom"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      </span>
    </button>
  );
}
