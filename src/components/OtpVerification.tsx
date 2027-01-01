import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ClipboardPaste } from 'lucide-react';

export type OtpResult = 'verified' | 'wrong' | 'expired' | 'locked' | 'error';

type Props = {
  mobile: string;
  /** Checks the code on the server. */
  onVerify: (code: string) => Promise<OtpResult>;
  /** Called once the tick has been shown. */
  onVerified: () => void;
  /** Sends a new code. */
  onResend: () => Promise<boolean>;
  onStatusChange?: (busy: boolean) => void;
  /** Whose phone the code went to, as said on screen ("customer" unless given). */
  person?: string;
};

type Phase = 'typing' | 'checking' | 'failed' | 'verified';

const LENGTH = 6;
const RESEND_SECONDS = 30;
const INK = '#161514';
const GREY = '#EDEDEF';
const GREEN = '#3FA65A';
const RED = '#C9303E';

const MESSAGES: Record<Exclude<OtpResult, 'verified' | 'wrong'>, string> = {
  expired: 'This code has expired. Please resend a new one.',
  locked: 'Too many attempts. Please resend a new code.',
  error: 'We could not check the code right now. Please try again.',
};

// Drawing area: two thick round-ended lines are the two halves of the code. The same lines
// move closer while checking, then fold and thin out into the tick.
const VIEW = { w: 300, h: 130 };
const MID = { x: 150, y: 65 };
const BAR = 52;
const CELL = 42;
const OPEN_GAP = 15;
const digitX = (i: number) => (i < 3 ? MID.x - OPEN_GAP - 21 - (2 - i) * CELL : MID.x + OPEN_GAP + 21 + (i - 3) * CELL);

type Arm = { x1: number; y1: number; x2: number; y2: number };
const SHAPES = {
  open: [{ x1: 35, y1: 65, x2: 109, y2: 65 }, { x1: 191, y1: 65, x2: 265, y2: 65 }],
  joined: [{ x1: 35, y1: 65, x2: 150, y2: 65 }, { x1: 150, y1: 65, x2: 265, y2: 65 }],
  fold: [{ x1: 62, y1: 36, x2: 150, y2: 96 }, { x1: 150, y1: 96, x2: 238, y2: 30 }],
  tick: [{ x1: 112, y1: 66, x2: 140, y2: 96 }, { x1: 140, y1: 96, x2: 198, y2: 30 }],
} satisfies Record<string, Arm[]>;

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const maskMobile = (mobile: string) => `+91 ${mobile.slice(0, 2)}••• ••${mobile.slice(-3)}`;
const spaced = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

/** Six-digit code entry: folds into a green tick when right, opens with a red "!" when wrong. */
export default function OtpVerification({ mobile, onVerify, onVerified, onResend, onStatusChange, person = 'customer' }: Props) {
  const [code, setCode] = useState('');
  const [phase, setPhase] = useState<Phase>('typing');
  const [failure, setFailure] = useState<{ result: Exclude<OtpResult, 'verified'>; code: string } | null>(null);
  const [seconds, setSeconds] = useState(RESEND_SECONDS);
  const [resending, setResending] = useState(false);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const reduced = useReducedMotion();

  useEffect(() => {
    mounted.current = true;
    inputRef.current?.focus();
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds(s => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const check = async (value: string) => {
    setPhase('checking');
    setFailure(null);
    onStatusChange?.(true);
    // Keep "Checking…" up long enough to be seen.
    const [result] = await Promise.all([onVerify(value), wait(reduced ? 0 : 1100)]);
    if (!mounted.current) return;
    if (result === 'verified') {
      setPhase('verified');
      await wait(reduced ? 900 : 2100);
      if (mounted.current) onVerified();
      return;
    }
    setFailure({ result, code: value });
    setPhase('failed');
    onStatusChange?.(false);
    await wait(1300);
    if (!mounted.current) return;
    setCode('');
    setPhase('typing');
    inputRef.current?.focus();
  };

  const enter = (raw: string) => {
    if (phase !== 'typing') return;
    const value = raw.replace(/\D/g, '').slice(0, LENGTH);
    setCode(value);
    if (value.length === LENGTH) check(value);
  };

  const paste = async () => {
    try {
      enter(await navigator.clipboard.readText());
    } catch {
      // The browser did not allow reading the clipboard: let the person paste by hand.
      inputRef.current?.focus();
    }
  };

  const resend = async () => {
    setResending(true);
    const sent = await onResend();
    if (!mounted.current) return;
    setResending(false);
    if (sent) {
      setFailure(null);
      setCode('');
      setSeconds(RESEND_SECONDS);
      inputRef.current?.focus();
    }
  };

  const failed = phase === 'failed';
  const verified = phase === 'verified';
  const move = { duration: reduced ? 0 : 0.35, ease: [0.3, 0, 0.2, 1] as const };
  const folding = { duration: reduced ? 0 : 0.85, times: [0, 0.5, 1], ease: 'easeInOut' as const };
  const shape = phase === 'checking' ? SHAPES.joined : SHAPES.open;

  const armMotion = (side: 0 | 1) => {
    if (!verified) return { ...shape[side], strokeWidth: BAR };
    const [a, b, c] = [SHAPES.joined[side], SHAPES.fold[side], SHAPES.tick[side]];
    return { x1: [a.x1, b.x1, c.x1], y1: [a.y1, b.y1, c.y1], x2: [a.x2, b.x2, c.x2], y2: [a.y2, b.y2, c.y2], strokeWidth: [BAR, 46, 11] };
  };
  // Black fill: grows over a half once its three digits are in; on a wrong code it drains to the outer end.
  const inkMotion = (side: 0 | 1) => {
    if (verified || phase === 'checking') return { ...armMotion(side), opacity: 1 };
    const { x1, y1, x2, y2 } = shape[side];
    const filled = !failed && code.length >= (side + 1) * 3;
    if (filled) return { x1, y1, x2, y2, strokeWidth: BAR, opacity: 1 };
    const end = side === 0 ? x1 : x2;
    return { x1: end, y1, x2: end, y2, strokeWidth: BAR, opacity: 0 };
  };
  const isDark = (i: number) => phase === 'checking' || verified || (!failed && code.length >= (i < 3 ? 3 : 6));

  const status = phase === 'checking' ? 'Checking…'
    : failed && failure?.result === 'wrong' ? 'Incorrect code'
    : failure && failure.result !== 'wrong' ? MESSAGES[failure.result]
    : '';

  return (
    <div className="px-6 pb-6 pt-9 text-center">
      <h3 className="text-[21px] font-semibold tracking-[-0.4px] text-[#161514]">{verified ? 'Verified' : 'Enter verification code'}</h3>
      <p className="mt-2 text-[13px] leading-5 text-[#696A67]">
        {verified ? <>{person.charAt(0).toUpperCase() + person.slice(1)} permission received.<br />Getting the credit report.</> : <>Enter the 6-digit code sent to the {person}<br /><span className="font-medium text-[#161514]">{maskMobile(mobile)}</span></>}
      </p>

      <div className="relative mx-auto mt-4 max-w-[300px]">
        <svg viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} className="block w-full overflow-visible" aria-hidden="true">
          <defs>
            <clipPath id="otp-bar"><rect x={9} y={MID.y - BAR / 2} width={282} height={BAR} rx={BAR / 2} /></clipPath>
            <radialGradient id="otp-glow"><stop offset="0" stopColor="#fff" stopOpacity="0.55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
          </defs>

          <motion.g animate={failed && !reduced ? { x: [0, -7, 6, -4, 3, 0] } : { x: 0 }} transition={{ duration: 0.45 }}>
            {!verified && ([0, 1] as const).map(side => (
              <motion.line key={`base-${side}`} initial={false} animate={armMotion(side)} transition={move} stroke={GREY} strokeLinecap="round" />
            ))}
            {([0, 1] as const).map(side => (
              <motion.line key={`ink-${side}`} initial={false} animate={inkMotion(side)} transition={verified ? folding : move} stroke={INK} strokeLinecap="round" />
            ))}

            {phase === 'checking' && !reduced && (
              <g clipPath="url(#otp-bar)">
                {[-1, 1].map(dir => (
                  <motion.ellipse key={dir} cy={MID.y} rx={20} ry={44} fill="url(#otp-glow)"
                    initial={{ cx: MID.x }} animate={{ cx: [MID.x, MID.x + dir * 140, MID.x] }}
                    transition={{ duration: 1, repeat: Infinity, ease: 'easeInOut' }} />
                ))}
              </g>
            )}

            {/* Typing cursor */}
            {phase === 'typing' && code.length < LENGTH && (
              <motion.g initial={false} animate={{ x: digitX(code.length), opacity: focused ? 1 : 0 }} transition={{ duration: reduced ? 0 : 0.18 }}>
                <circle cy={MID.y} r={20} fill="#fff" style={{ filter: 'drop-shadow(0 1px 3px rgb(0 0 0 / .18))' }} />
                <motion.rect x={-1} y={MID.y - 10} width={2} height={20} rx={1} fill={INK} animate={reduced ? undefined : { opacity: [1, 1, 0, 0] }} transition={{ duration: 1, repeat: Infinity, times: [0, 0.5, 0.55, 1] }} />
              </motion.g>
            )}

            {Array.from({ length: LENGTH }, (_, i) => {
              const x = digitX(i);
              if (!code[i]) {
                const isCursor = phase === 'typing' && i === code.length && focused;
                return isCursor ? null : <circle key={i} cx={x} cy={MID.y} r={1.8} fill="#A9A9AE" />;
              }
              // On success each digit slides down its arm into the fold and fades.
              const side = i < 3 ? 0 : 1;
              const arm = SHAPES.fold[side];
              const along = side === 0 ? i / 3 : (i - 2) / 3;
              const foldX = arm.x1 + (arm.x2 - arm.x1) * along;
              const foldY = arm.y1 + (arm.y2 - arm.y1) * along;
              return (
                <motion.text key={i} textAnchor="middle" dominantBaseline="central" fontSize={23} fontWeight={500}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                  initial={{ x, y: MID.y + (reduced ? 0 : 10), opacity: 0 }}
                  animate={verified
                    ? { x: [x, foldX, 140], y: [MID.y, foldY, 96], rotate: side === 0 ? 34 : -37, opacity: [1, 1, 0], fill: '#FFFFFF' }
                    : { x, y: MID.y, rotate: 0, opacity: 1, fill: isDark(i) ? '#FFFFFF' : INK }}
                  transition={verified ? { ...folding, opacity: { duration: reduced ? 0 : 0.6, times: [0, 0.6, 1] } } : { duration: reduced ? 0 : 0.2 }}>
                  {code[i]}
                </motion.text>
              );
            })}

            {/* Seam: dash, pulsing dot, or the red "!" */}
            {phase === 'typing' && <line x1={MID.x - 5} x2={MID.x + 5} y1={MID.y} y2={MID.y} stroke={INK} strokeWidth={2} strokeLinecap="round" />}
            {phase === 'checking' && <motion.circle cx={MID.x} cy={MID.y} r={3} fill="#fff" initial={{ opacity: 0 }} animate={{ opacity: reduced ? 1 : [0.3, 1, 0.3] }} transition={{ duration: 0.9, repeat: Infinity }} />}
            {failed && (
              <motion.g initial={{ opacity: 0, scaleY: reduced ? 1 : 0.2 }} animate={{ opacity: 1, scaleY: 1 }} transition={{ duration: 0.25 }}>
                <line x1={MID.x} x2={MID.x} y1={MID.y - 12} y2={MID.y + 3} stroke={RED} strokeWidth={3.4} strokeLinecap="round" />
                <circle cx={MID.x} cy={MID.y + 11} r={2.2} fill={RED} />
              </motion.g>
            )}
          </motion.g>

          {/* Green pours out from the fold along both arms */}
          {verified && (
            <>
              {['M140 96 L112 66', 'M140 96 L198 30'].map(d => (
                <motion.path key={d} d={d} fill="none" stroke={GREEN} strokeWidth={11.5} strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ delay: reduced ? 0 : 0.85, duration: reduced ? 0 : 0.4, ease: 'easeOut', opacity: { delay: reduced ? 0 : 0.85, duration: 0.01 } }} />
              ))}
              {!reduced && (
                <motion.circle cx={155} cy={64} fill="none" stroke={GREEN} strokeWidth={1}
                  initial={{ r: 30, opacity: 0 }} animate={{ r: 74, opacity: [0, 0.5, 0] }} transition={{ delay: 1.2, duration: 0.7 }} />
              )}
            </>
          )}
        </svg>
        {/* The real field sits over the drawing, so typing, paste and SMS autofill work as usual. */}
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="6-digit verification code"
          aria-invalid={failed}
          value={code}
          readOnly={phase !== 'typing'}
          onChange={e => enter(e.target.value)}
          onSelect={e => { const end = e.currentTarget.value.length; if (e.currentTarget.selectionStart !== end || e.currentTarget.selectionEnd !== end) e.currentTarget.setSelectionRange(end, end); }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="absolute inset-0 h-full w-full cursor-text bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent"
        />
      </div>

      <p role="status" className={`min-h-[20px] text-[13px] ${failure ? 'text-[#C9303E]' : 'text-[#696A67]'}`}>
        {!failed && failure?.result === 'wrong' ? <><s>{spaced(failure.code)}</s> didn&rsquo;t match. Try again.</> : status}
      </p>

      <div className={`mt-5 flex items-center justify-between text-[13px] ${verified ? 'invisible' : ''}`}>
        <button type="button" onClick={paste} disabled={phase !== 'typing'} className="flex items-center gap-1.5 rounded-full px-2 py-1.5 font-medium text-[#161514] hover:bg-[#F7F7F5] disabled:opacity-40">
          <ClipboardPaste size={14} /> Paste code
        </button>
        {seconds > 0 ? (
          <span className="px-2 py-1.5 tabular-nums text-[#696A67]">Resend in 0:{String(seconds).padStart(2, '0')}</span>
        ) : (
          <button type="button" onClick={resend} disabled={phase !== 'typing' || resending} className="rounded-full px-2 py-1.5 font-medium text-[#161514] hover:bg-[#F7F7F5] disabled:opacity-40">
            {resending ? 'Sending…' : 'Resend code'}
          </button>
        )}
      </div>
    </div>
  );
}
