import { ds } from "./tokens";

// 112x74 speedometer: half-circle track, teal progress arc, five rim ticks and
// a needle. `percent` is 0..100. Decorative only (hidden from screen readers).
const CX = 56;
const CY = 62;
const R = 46;

export default function PayoutGauge({ percent }: { percent: number }) {
  const p = Math.min(100, Math.max(0, percent)) / 100;
  const angle = Math.PI + Math.PI * p;
  const end = { x: CX + R * Math.cos(angle), y: CY + R * Math.sin(angle) };
  const tip = { x: CX + 36 * Math.cos(angle), y: CY + 36 * Math.sin(angle) };
  const track = `M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`;
  const progress = `M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${end.x} ${end.y}`;

  return (
    <svg viewBox="0 0 112 74" aria-hidden className="h-[74px] w-[112px] shrink-0">
      <path d={track} fill="none" stroke={ds.band} strokeWidth={10} strokeLinecap="round" />
      {p > 0 && <path d={progress} fill="none" stroke={ds.teal} strokeWidth={10} strokeLinecap="round" />}
      <g stroke={ds.slate} strokeWidth={2} strokeLinecap="round">
        <line x1={24} y1={62} x2={29} y2={62} />
        <line x1={56} y1={30} x2={56} y2={35} />
        <line x1={83} y1={62} x2={88} y2={62} />
        <line x1={33} y1={39} x2={36.5} y2={42.5} />
        <line x1={79} y1={39} x2={75.5} y2={42.5} />
      </g>
      <line x1={CX} y1={CY} x2={tip.x} y2={tip.y} stroke={ds.ink} strokeWidth={3} strokeLinecap="round" />
      <circle cx={CX} cy={CY} r={7} fill={ds.ink} />
      <circle cx={CX} cy={CY} r={3} fill={ds.surface} />
    </svg>
  );
}
