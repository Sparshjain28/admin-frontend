import { useEffect, useLayoutEffect, useRef, useState } from "react";
import PayoutGauge from "./PayoutGauge";
import { ds, dsFont } from "./tokens";

export type MetricCard = {
  label: string;
  amount: string;
  secondary: string;
  loading: boolean;
  action: string;
  ariaLabel: string;
  onOpen: () => void;
};

// Card height as in the Auto Partner app; the deck numbers are from Flutter Connect-2.
const CARD_HEIGHT = 113;
const STACK_OFFSET = 12; // how far the card behind sits below the front one
const STACK_SHRINK = 0.06; // and how much smaller it is
const SWIPE_MIN = 30; // px of travel (up/down or sideways) that counts as a swipe
const ANIM_MS = 300;
const WHEEL_MIN = 40; // px of wheel / trackpad travel (either direction) that changes the card
const WHEEL_COOLDOWN_MS = 600; // one card per wheel / trackpad gesture

// How far through the current month we are (0..100). Drives the gauge needle;
// there is no target figure in the system, so no "% of target" label.
const monthProgress = () => {
  const now = new Date();
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return (now.getDate() / days) * 100;
};

// The card behind is cut down to the strip that peeks out under the front
// card, so it never shows through the translucent front card (no "card inside
// a card" outline). 13px of the scaled card ≈ the 12px peek.
const BACK_CLIP = CARD_HEIGHT - 13;
// The front card's clip reaches past its edges so the keyboard focus ring
// (drawn outside the card) is not cut off.
const depthClip = (depth: number) =>
  depth === 0 ? "inset(-6px -6px -6px -6px)" : `inset(${BACK_CLIP}px -6px -6px -6px)`;

const depthTransform = (depth: number) =>
  `translateY(${depth * STACK_OFFSET}px) scale(${1 - depth * STACK_SHRINK})`;

/**
 * Shrinks the amount to fit its column instead of cutting it off
 * (Flutter `FittedBox(fit: BoxFit.scaleDown)`), up to 24px.
 */
function FitAmount({ text }: { text: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState(24);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const span = textRef.current;
    if (!box || !span) return;
    const fit = () => {
      // Measured at 24px, then scaled down if it overflows.
      span.style.fontSize = "24px";
      const natural = span.scrollWidth;
      const avail = box.clientWidth;
      const next = natural > avail && natural > 0 ? Math.max(12, (24 * avail) / natural) : 24;
      span.style.fontSize = `${next}px`;
      setSize(next);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, [text]);

  return (
    <div ref={boxRef} className="mt-1 w-full overflow-hidden">
      <span
        ref={textRef}
        className="inline-block whitespace-nowrap font-extrabold leading-[1.25]"
        style={{ color: ds.ink, letterSpacing: "-0.4px", fontSize: size }}
      >
        {text}
      </span>
    </div>
  );
}

function CardBody({ card, progress }: { card: MetricCard; progress: number }) {
  return (
    <div className="flex h-full w-full items-center gap-[14px]">
      <PayoutGauge percent={progress} />
      <div className="flex min-w-0 flex-1 flex-col justify-center" style={{ fontFamily: dsFont }}>
        <p className="truncate text-[12px] font-semibold uppercase" style={{ color: ds.slate, letterSpacing: "0.4px" }}>
          {card.label}
        </p>
        {card.loading ? (
          <div className="mt-1 h-[26px] w-[130px] max-w-full animate-pulse rounded-md" style={{ background: ds.inkBorder }} />
        ) : (
          <FitAmount text={card.amount} />
        )}
        <p className="mt-2 flex flex-wrap gap-x-2 gap-y-0.5 text-[12px]">
          <span style={{ color: ds.slate }}>{card.secondary}</span>
          <span className="font-bold" style={{ color: ds.tealDark }}>
            {card.action}
          </span>
        </p>
      </div>
    </div>
  );
}

// Translucent plate (white at 60%, Flutter `_metricCardDecoration`) so the
// blurred Finonest mark and the road-dash line show through the card.
const plateClass = "absolute inset-x-0 top-0 rounded-[24px] border py-1.5 px-4 text-left";
const plateStyle = {
  height: CARD_HEIGHT,
  background: "rgba(255,255,255,0.6)",
  borderColor: ds.inkBorder,
  transformOrigin: "bottom center",
} as const;

type Anim = { dir: 1 | -1; ghost: number; id: number };

/**
 * Payout and Disbursed as a looping deck (Flutter Connect-2 `_buildMetricStack`):
 * the current card in front and the other one peeking out underneath, smaller.
 * Swiping up (or left) lifts the front card away (fading out) while the one behind rises
 * into its place; swiping down (or right) runs it backwards. Tapping the front card opens it.
 */
export default function MetricStack({ cards }: { cards: MetricCard[] }) {
  const [front, setFront] = useState(0);
  const [anim, setAnim] = useState<Anim | null>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const deckRef = useRef<HTMLDivElement>(null);
  const count = cards.length;
  const progress = monthProgress();

  useEffect(() => {
    if (!anim) return;
    const t = window.setTimeout(() => setAnim(null), ANIM_MS);
    return () => window.clearTimeout(t);
  }, [anim]);

  const step = (dir: 1 | -1) => {
    // Up: the old front is the one that lifts away. Down: the incoming card's
    // copy fades out at the back while it drops in from above.
    const next = (front + dir + count) % count;
    setAnim({ dir, ghost: dir === 1 ? front : next, id: Date.now() });
    setFront(next);
  };

  // Mouse wheel / trackpad: a scroll over the deck, up/down or sideways, changes the card,
  // like Flutter's vertical PageView. One card per gesture (the cooldown stops
  // one trackpad flick from flipping it several times). Native, non-passive
  // listener so the page does not scroll at the same time.
  const stepRef = useRef(step);
  stepRef.current = step;
  useEffect(() => {
    const el = deckRef.current;
    if (!el) return;
    let acc = 0;
    let lockedUntil = 0;
    const onWheel = (e: WheelEvent) => {
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (!delta) return;
      e.preventDefault();
      const now = Date.now();
      if (now < lockedUntil) return;
      acc += delta;
      if (Math.abs(acc) >= WHEEL_MIN) {
        stepRef.current(acc > 0 ? 1 : -1);
        acc = 0;
        lockedUntil = now + WHEEL_COOLDOWN_MS;
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <div className="relative">
      <div
        // Clipped so a card lifting away never draws over the greeting.
        className="relative select-none overflow-hidden"
        // The deck takes every swipe direction itself (tablets swipe sideways), so the browser does not pan here.
        style={{ height: CARD_HEIGHT + STACK_OFFSET, touchAction: "none" }}
        ref={deckRef}
        // Pointer events cover finger swipes and mouse drags alike; the longer direction decides.
        onPointerDown={(e) => {
          dragStart.current = { x: e.clientX, y: e.clientY };
          swiped.current = false;
        }}
        onPointerUp={(e) => {
          if (dragStart.current === null) return;
          const dx = e.clientX - dragStart.current.x;
          const dy = e.clientY - dragStart.current.y;
          dragStart.current = null;
          const along = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
          if (Math.abs(along) >= SWIPE_MIN) {
            swiped.current = true;
            step(along < 0 ? 1 : -1);
          }
        }}
        onPointerCancel={() => {
          dragStart.current = null;
        }}
      >
        {cards.map((card, i) => {
          const depth = (i - front + count) % count;
          const isFront = depth === 0;
          // The card that changes place "through" the ghost moves without a
          // slide: up = old front reappears at the back; down = new front drops in.
          const special = anim && i === anim.ghost;
          const animClass = special ? (anim.dir === 1 ? "ms-fade-in" : "ms-drop-in") : "";
          return (
            <button
              key={card.label}
              type="button"
              tabIndex={isFront ? 0 : -1}
              aria-hidden={!isFront}
              aria-label={card.ariaLabel}
              onClick={() => {
                if (swiped.current) {
                  swiped.current = false;
                  return;
                }
                if (isFront) card.onOpen();
              }}
              className={`${plateClass} ${animClass} ${special ? "" : "transition-[transform,clip-path] duration-300 ease-out"} motion-reduce:transition-none motion-reduce:animate-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2`}
              style={{
                ...plateStyle,
                zIndex: count - depth,
                transform: depthTransform(depth),
                clipPath: depthClip(depth),
                outlineColor: ds.tealDark,
                pointerEvents: isFront ? "auto" : "none",
              }}
            >
              {/* A card at the back shows only its plate; its figures fade in as it comes forward. */}
              <div
                className="h-full w-full transition-opacity duration-300 motion-reduce:transition-none"
                style={{ opacity: isFront ? 1 : 0 }}
              >
                <CardBody card={card} progress={progress} />
              </div>
            </button>
          );
        })}

        {anim && (
          <div
            key={anim.id}
            aria-hidden
            className={`${plateClass} pointer-events-none motion-reduce:hidden ${anim.dir === 1 ? "ms-lift-out" : "ms-fade-out"}`}
            style={{
              ...plateStyle,
              zIndex: anim.dir === 1 ? count + 1 : 0,
              transform: anim.dir === 1 ? depthTransform(0) : depthTransform(1),
              clipPath: depthClip(anim.dir === 1 ? 0 : 1),
            }}
          >
            {anim.dir === 1 && <CardBody card={cards[anim.ghost]} progress={progress} />}
          </div>
        )}
      </div>

      {/* Inside the card's right edge, so the card keeps the full width. */}
      <div
        className="absolute right-0 top-0 z-10 flex w-5 flex-col items-center justify-center gap-1.5"
        style={{ height: CARD_HEIGHT }}
      >
        {cards.map((card, i) => {
          const active = i === front;
          return (
            <button
              key={card.label}
              type="button"
              aria-label={`Show ${card.ariaLabel}`}
              aria-pressed={active}
              onClick={() => {
                if (!active) step(i > front ? 1 : -1);
              }}
              className="flex w-5 items-center justify-center py-0.5"
            >
              <span
                className="block w-[5px] rounded-[3px] transition-all duration-200 motion-reduce:transition-none"
                style={{ height: active ? 16 : 6, background: active ? ds.tealDark : ds.inkBorder }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
