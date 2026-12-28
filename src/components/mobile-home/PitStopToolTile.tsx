import { ds, dsFont } from "./tokens";

// One "Pit stop tools" shortcut: artwork in a circle with a 3px white ring and a
// soft shadow, label underneath (Flutter Connect-2 PitStopToolTile).
export default function PitStopToolTile({
  label,
  image,
  background,
  onClick,
}: {
  label: string;
  image: string;
  background: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-w-0 flex-1 flex-col items-center transition-transform active:scale-95 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 rounded-xl"
      style={{ outlineColor: ds.tealDark }}
    >
      <span
        className="flex aspect-square w-full max-w-[66px] items-center justify-center overflow-hidden rounded-full p-1.5"
        style={{
          background,
          border: `3px solid ${ds.surface}`,
          boxShadow: "0 4px 12px rgba(11,25,36,0.12)",
        }}
      >
        <img src={image} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />
      </span>
      <span
        className="mt-2 text-center text-[11px] font-semibold leading-[1.25]"
        style={{ color: ds.ink, fontFamily: dsFont }}
      >
        {label}
      </span>
    </button>
  );
}
