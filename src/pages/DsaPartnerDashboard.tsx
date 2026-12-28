import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowUpRight, Briefcase, CheckCircle2, ChevronDown, Clipboard, Clock,
  FileText, Gauge, Plus, Target, TrendingUp, Users,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavItems } from '@/components/DashboardLayout';
import { API_URL, getAuthHeaders } from '@/lib/api';
import PartnerTopBar, { useDismiss } from '@/components/PartnerTopBar';
import { DESIGN_H, designScale } from '@/hooks/use-mobile';
import PayoutGauge from '@/components/mobile-home/PayoutGauge';
import { RIDE_TYPES } from '@/components/mobile-home/rides';

// "DSA · Partner Dashboard" redesign (Figma, 1440 wide). Widgets are connected to the API one by
// one: a key in CONNECTED is true when its data is live, otherwise the numbers are SAMPLE data
// copied from the design and the widget shows a "sample" tag.

type WidgetKey =
  | 'header' | 'range' | 'trend' | 'lenderMix' | 'followUps'
  | 'conversion' | 'pipeline' | 'rework' | 'totals' | 'wallet' | 'pdd';

const CONNECTED: Record<WidgetKey, boolean> = {
  header: true, range: true, trend: true, lenderMix: true, followUps: true, pdd: true,
  conversion: true, pipeline: true, rework: true, totals: true, wallet: true,
};

// ── Period picker ─────────────────────────────────────────────────────────────
// The dashboard shows one period at a time. Windows match GET /dashboard/stats?timeline=…
// (applications by the date they were created; the week starts on Sunday).
type Period = 'today' | 'this_week' | 'this_month' | 'last_month' | 'this_year' | 'all_time';
const PERIODS: { id: Period; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'this_week', label: 'This week' },
  { id: 'this_month', label: 'This month' },
  { id: 'last_month', label: 'Last month' },
  { id: 'this_year', label: 'This year' },
  { id: 'all_time', label: 'Till now' },
];
type Range = { from: Date | null; to: Date | null };

function periodRange(period: Period, now = new Date()): Range {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  switch (period) {
    case 'today': return { from: new Date(y, m, d), to: null };
    case 'this_week': return { from: new Date(y, m, d - now.getDay()), to: null };
    case 'this_month': return { from: new Date(y, m, 1), to: null };
    case 'last_month': return { from: new Date(y, m - 1, 1), to: new Date(y, m, 0, 23, 59, 59, 999) };
    case 'this_year': return { from: new Date(y, 0, 1), to: null };
    default: return { from: null, to: null };
  }
}

function inRange(iso: string | null | undefined, range: Range) {
  if (!range.from && !range.to) return true;
  if (!iso) return false;
  const at = new Date(iso);
  return (!range.from || at >= range.from) && (!range.to || at <= range.to);
}

const C = {
  page: '#f4f8fd', ink: '#191816', muted: '#696a67', cyan: '#01bed9', orange: '#ff762f',
  border: '#dfe7ef', chip: '#f7f7f5', track: '#e9e9e6', navy: '#102237', slate: '#536476',
};
const outfit = { fontFamily: "'Outfit', 'Inter', system-ui, sans-serif" } as const;
const jakarta = { fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif" } as const;

const toLakh = (rupees: number) => `${(rupees / 100000).toFixed(1)}`;
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

// ── Wallet card (live) ─────────────────────────────────────────────────────────
// "Payout <period>" = earnings in the chosen period (by disbursement date) that are approved or
// paid, from /payouts/earnings (a DSA gets the whole team). "Available" and the gauge
// come from /payouts/wallet, the same numbers as the Payouts page wallet.
type WalletApi = { approved_balance?: number | string; available_balance?: number | string };
type EarningApi = { status?: string; net_amount?: number | string | null; amount?: number | string | null };
class NotAllowedError extends Error {}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { headers: getAuthHeaders() });
  if (res.status === 403) throw new NotAllowedError();
  if (!res.ok) throw new Error('request failed');
  return res.json() as Promise<T>;
}

const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function useWalletCard(userId: number | undefined, period: Period, hasWallet: boolean) {
  // Only DSA partners and Individual Executives have a wallet; for others the API answers 403.
  const enabled = userId !== undefined && hasWallet;
  const range = periodRange(period);
  // "Till now" has no start date; the earnings API needs one, so the earliest possible day is sent.
  const from = range.from ? isoDay(range.from) : '2000-01-01';
  const to = isoDay(range.to ?? new Date());
  const wallet = useQuery({ queryKey: ['dsa-dash-wallet', userId], queryFn: () => getJson<WalletApi>('/payouts/wallet'), enabled, staleTime: 30_000 });
  const month = useQuery({
    queryKey: ['dsa-dash-earnings-month', userId, from, to],
    queryFn: () => getJson<EarningApi[]>(`/payouts/earnings?from_date=${from}&to_date=${to}`),
    enabled,
    staleTime: 30_000,
  });

  const payout = (month.data ?? []).reduce((sum, row) => {
    const status = (row.status ?? '').toLowerCase();
    if (status !== 'approved' && status !== 'paid') return sum;
    return sum + (Number(row.net_amount ?? row.amount ?? 0) || 0);
  }, 0);
  const approved = Number(wallet.data?.approved_balance ?? 0) || 0;
  const available = Number(wallet.data?.available_balance ?? 0) || 0;
  const withdrawablePct = approved > 0 ? Math.min(100, Math.round((available / approved) * 100)) : 0;

  const failed = wallet.isError || month.isError;
  return {
    loading: wallet.isLoading || month.isLoading,
    failed,
    notAllowed: wallet.error instanceof NotAllowedError || month.error instanceof NotAllowedError,
    retry: () => { void wallet.refetch(); void month.refetch(); },
    payout, available, withdrawablePct,
  };
}

// ── Lead pipeline (live) ───────────────────────────────────────────────────────
// "On the road", Conversion, Avg. ticket, Lender mix, Rework and the follow-up counts, for the
// chosen period: applications created in it, each counted once under its current stage.
// A DSA gets the whole team.
type StatsApi = {
  stageBreakdown?: { stage: string; count: number | string }[];
  allTimeDisbursed?: { units?: number | string; amount?: number | string };
  disbursementBankWise?: { bankName?: string; units?: number | string }[];
};

// Design label -> application stages counted under it. Rejected and cancelled applications are not
// on the road any more, so they are left out.
const PIPELINE_STEPS: { label: string; stages: string[] }[] = [
  { label: 'New / docs', stages: ['SUBMITTED'] },
  { label: 'Login', stages: ['LOGIN', 'IN_PROCESS'] },
  { label: 'Sanction', stages: ['APPROVED'] },
  { label: 'Disbursed', stages: ['DISBURSED'] },
];

// "Till now" uses the stats API, which counts every application. For the other periods that API
// fails for partner roles, so the same figures are counted here from the GET /loans list
// (applications created in the period; the list holds up to 2000 of the newest).
type PeriodLoans = { rows: LoanApi[]; loading: boolean; failed: boolean; notAllowed: boolean; retry: () => void };

function usePipeline(userId: number | undefined, period: Period, periodLoans: PeriodLoans) {
  const allTime = period === 'all_time';
  const stats = useQuery({
    queryKey: ['dsa-dash-stats-all-time', userId],
    queryFn: () => getJson<StatsApi>('/dashboard/stats?timeline=all_time'),
    enabled: userId !== undefined && allTime,
    staleTime: 30_000,
  });
  const byStage = new Map<string, number>();
  let units = 0;
  let amount = 0;
  let lenders: { name: string; loans: number }[] = [];
  if (allTime) {
    (stats.data?.stageBreakdown ?? []).forEach(row => {
      byStage.set(String(row.stage).toUpperCase(), Number(row.count) || 0);
    });
    units = Number(stats.data?.allTimeDisbursed?.units ?? 0) || 0;
    amount = Number(stats.data?.allTimeDisbursed?.amount ?? 0) || 0;
    lenders = (stats.data?.disbursementBankWise ?? [])
      .map(row => ({ name: row.bankName || 'Other', loans: Number(row.units) || 0 }));
  } else {
    const byLender = new Map<string, number>();
    periodLoans.rows.forEach(l => {
      const stage = String(l.application_stage ?? '').toUpperCase();
      byStage.set(stage, (byStage.get(stage) ?? 0) + 1);
      if (stage !== 'DISBURSED') return;
      units += 1;
      amount += Number(l.loan_amount) || 0;
      const name = l.bank_name || l.financier_name || 'Other';
      byLender.set(name, (byLender.get(name) ?? 0) + 1);
    });
    lenders = [...byLender].map(([name, loans]) => ({ name, loans }));
  }
  const steps = PIPELINE_STEPS.map(step => ({
    label: step.label,
    count: step.stages.reduce((sum, stage) => sum + (byStage.get(stage) ?? 0), 0),
  }));
  const total = steps.reduce((sum, step) => sum + step.count, 0);
  const disbursed = steps[steps.length - 1].count;
  // Applications sent back for changes; not part of the four steps above.
  const rework = byStage.get('REWORK') ?? 0;
  // Follow-ups: sanctioned cases waiting for disbursal.
  const approved = byStage.get('APPROVED') ?? 0;
  return {
    loading: allTime ? stats.isLoading : periodLoans.loading,
    failed: allTime ? stats.isError : periodLoans.failed,
    notAllowed: allTime ? stats.error instanceof NotAllowedError : periodLoans.notAllowed,
    retry: allTime ? () => { void stats.refetch(); } : periodLoans.retry,
    steps, total, disbursed, rework, approved,
    conversion: total ? (disbursed / total) * 100 : 0,
    disbursedAmount: amount,
    avgTicket: units ? amount / units : 0,
    hasAvgTicket: units > 0,
    lenders: lenders.sort((a, b) => b.loans - a.loans),
  };
}

// ── Disbursal trend, product slides and PDD follow-ups (live) ──────────────────────────────────
// All come from GET /loans, the list the Loan Apps page shows (a DSA gets the whole team).
type LoanApi = {
  application_stage?: string; loan_amount?: number | string | null;
  disbursement_date?: string | null; pdd_status?: string | null;
  case_type?: string | null; loan_type_vehicle?: string | null; created_at?: string | null;
  bank_name?: string | null; financier_name?: string | null;
};

// Which product slide a loan belongs to. Same rule as the backend's loan filter: a car loan that is
// not marked new is a used car loan (older loans only say "Purchase", "Refinance" or "BT").
function productOf(loan: LoanApi): string | null {
  const text = ` ${`${loan.loan_type_vehicle ?? ''} ${loan.case_type ?? ''}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  if (text.includes(' tractor ')) return 'Tractor';
  if (text.includes(' construction ')) return 'Construction Eqp.';
  if (text.includes(' commercial ')) return 'Commercial Vehicle';
  if (/ (gold|business|home|housing|property|lap|personal|two wheeler|2w) /.test(text)) return null;
  return text.includes(' new ') && text.includes(' car ') ? 'New Car' : 'Used Car';
}

type Financed = { count: number; amount: number };
const TREND_MONTHS = 6;

function useLoanSummary(userId: number | undefined, period: Period) {
  const loans = useQuery({
    queryKey: ['dsa-dash-loans', userId],
    queryFn: () => getJson<LoanApi[]>('/loans'),
    enabled: userId !== undefined,
    staleTime: 30_000,
  });
  const all = Array.isArray(loans.data) ? loans.data : [];
  const disbursed = all.filter(l => l.application_stage === 'DISBURSED');
  // Slides and PDD follow the chosen period (applications created in it); the trend always
  // shows the last six months.
  const range = periodRange(period);
  const periodLoans = all.filter(l => inRange(l.created_at, range));
  const periodDisbursed = periodLoans.filter(l => l.application_stage === 'DISBURSED');

  // Cumulative disbursed amount at the end of each of the last six months. A loan without a
  // disbursement date cannot be placed on the graph, so it is left out.
  const today = new Date();
  const dated = disbursed
    .filter(l => l.disbursement_date)
    .map(l => ({ at: new Date(l.disbursement_date as string), amount: Number(l.loan_amount) || 0 }));
  const trend = Array.from({ length: TREND_MONTHS }, (_, i) => {
    const month = new Date(today.getFullYear(), today.getMonth() - (TREND_MONTHS - 1 - i), 1);
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    const inMonth = dated.filter(l => l.at >= month && l.at < nextMonth);
    return {
      label: month.toLocaleString('en-IN', { month: 'short' }),
      total: dated.reduce((sum, l) => (l.at < nextMonth ? sum + l.amount : sum), 0),
      // Disbursed in this month alone, for the hover box.
      added: inMonth.reduce((sum, l) => sum + l.amount, 0),
      count: inMonth.length,
    };
  });

  // Products that have at least one application, at any stage.
  const applied = new Set<string>();
  periodLoans.forEach(l => {
    const product = productOf(l);
    if (product) applied.add(product);
  });

  // Count and total amount of the disbursed loans of each product.
  const financed = new Map<string, Financed>();
  periodDisbursed.forEach(l => {
    const product = productOf(l);
    if (!product) return;
    const sum = financed.get(product) ?? { count: 0, amount: 0 };
    financed.set(product, { count: sum.count + 1, amount: sum.amount + (Number(l.loan_amount) || 0) });
  });

  // Same rule as the PDD Management page: anything not marked Completed is still open.
  const pddStatus = periodDisbursed.map(l => (l.pdd_status || 'Pending').toLowerCase());
  const completed = pddStatus.filter(status => status === 'completed').length;

  return {
    loading: loans.isLoading,
    failed: loans.isError,
    notAllowed: loans.error instanceof NotAllowedError,
    retry: () => { void loans.refetch(); },
    periodLoans,
    trend,
    // Disbursed loans with no disbursement date: they cannot be placed on the graph.
    undatedDisbursed: disbursed.filter(l => !l.disbursement_date).length,
    applied,
    financed,
    thisMonth: trend[TREND_MONTHS - 1].total - trend[TREND_MONTHS - 2].total,
    pdd: {
      total: periodDisbursed.length,
      completed,
      open: periodDisbursed.length - completed,
      inProgress: pddStatus.filter(status => status === 'in progress' || status === 'wip').length,
    },
  };
}

// ── Drafts to finish (live) ─────────────────────────────────────────────────────────────────
// Same list and rule as the Drafts page (GET /leads, leads not turned into a loan; an executive
// sees only their own), counted for the chosen period by the date the lead was created.
type LeadApi = { converted_to_loan?: boolean | null; created_by?: number | null; created_at?: string | null };

function useDraftCount(userId: number | undefined, role: string | undefined, period: Period) {
  const leads = useQuery({
    queryKey: ['dsa-dash-leads', userId],
    queryFn: () => getJson<LeadApi[]>('/leads'),
    enabled: userId !== undefined,
    staleTime: 30_000,
  });
  const range = periodRange(period);
  const count = (Array.isArray(leads.data) ? leads.data : []).filter(l =>
    !l.converted_to_loan
    && (role !== 'executive' || l.created_by === userId)
    && inRange(l.created_at, range),
  ).length;
  return { count, loading: leads.isLoading, failed: leads.isError };
}

type ProfileApi = { city?: string | null; branch_name?: string | null };

// Line above the page title: the signed-in person, and their city or branch when the profile has one.
function useHeaderLine(userId: number | undefined, name: string | undefined) {
  const profile = useQuery({
    queryKey: ['dsa-dash-profile', userId],
    queryFn: () => getJson<ProfileApi & { user?: ProfileApi }>('/auth/profile'),
    enabled: userId !== undefined,
    staleTime: 5 * 60_000,
  });
  const data = profile.data?.user ?? profile.data;
  const place = data?.city || data?.branch_name;
  return [name, place].filter(Boolean).join('  /  ');
}

// The period button next to New lead: a small menu of periods. Closes on a pick, a click
// outside or Escape.
function PeriodPicker({ value, onChange }: { value: Period; onChange: (period: Period) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const label = PERIODS.find(p => p.id === value)?.label;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Period: ${label}`}
        onClick={() => setOpen(o => !o)}
        className="flex h-[46px] w-[165px] items-center justify-center gap-3 rounded-full bg-white text-[14px]"
      >
        {label}<ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-[52px] z-50 w-[180px] rounded-[20px] border bg-white p-[6px] shadow-[0_8px_24px_rgba(25,24,22,0.12)]" style={{ borderColor: C.border }}>
          {PERIODS.map(p => (
            <button
              key={p.id}
              type="button"
              role="menuitemradio"
              aria-checked={p.id === value}
              onClick={() => { onChange(p.id); setOpen(false); }}
              className={`flex h-[40px] w-full items-center rounded-full px-[14px] text-left text-[14px] hover:bg-[#f4f8fd] ${p.id === value ? 'bg-[#f4f8fd] font-medium' : ''}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Marks a widget that still shows sample data. Connected widgets carry no tag.
function Tag({ id }: { id: WidgetKey }) {
  if (CONNECTED[id]) return null;
  return (
    <span className="pointer-events-none absolute -top-2 left-8 z-10 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800">
      sample
    </span>
  );
}

const cardCls = 'relative rounded-[33px] border bg-white';

function IconBtn({ children, tone = 'chip', size = 36 }: { children: React.ReactNode; tone?: 'chip' | 'ink' | 'cyan' | 'orange' | 'white'; size?: number }) {
  const bg = { chip: C.chip, ink: '#161514', cyan: '#ddf7fa', orange: '#ffeadb', white: '#fff' }[tone];
  return (
    <span className="flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size, background: bg }}>
      {children}
    </span>
  );
}

function SegmentBar({ filled, total, h, tone, w }: { filled: number; total: number; h: number; tone: string; w?: number }) {
  return (
    <div className="flex gap-[4px]">
      {Array.from({ length: total }, (_, i) => {
        const part = Math.min(1, Math.max(0, filled - i));
        return (
          <span key={i} className="relative flex-1 overflow-hidden rounded-[5px]" style={{ height: h, background: C.track, maxWidth: w }}>
            {part > 0 && <span className="absolute inset-y-0 left-0 rounded-[5px]" style={{ width: `${part * 100}%`, background: tone }} />}
          </span>
        );
      })}
    </div>
  );
}

// 374x182 chart, same coordinates as the design. The Y axis grows with the data.
const AXIS_STEPS_L = [0.25, 0.5, 1, 2.5, 5, 10, 20, 25, 50, 100, 250, 500, 1000, 2500];

function TrendChart({ points }: { points: { label: string; total: number; added: number; count: number }[] }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  // Month shown in the box: the one under the pointer, else the latest.
  const [hovered, setHovered] = useState<number | null>(null);
  const [width, setWidth] = useState(374);
  useEffect(() => {
    if (!box) return;
    const update = () => setWidth(Math.max(280, box.clientWidth));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);
  // Same coordinates as the 374 x 182 design; only the plot width follows the column.
  const X0 = 46, W = width - 62, Y0 = 146, H = 135;
  const series = points.map(p => p.total);
  const top = Math.max(...series) / 100000;
  const step = AXIS_STEPS_L.find(s => s * 4 >= top) ?? Math.ceil(top / 4);
  const MAX = step * 4 * 100000;
  const pts = series.map((v, i) => ({
    x: X0 + (i * W) / (series.length - 1),
    y: Y0 - (v / MAX) * H,
  }));
  let line = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const mx = (pts[i - 1].x + pts[i].x) / 2;
    line += ` C ${mx} ${pts[i - 1].y}, ${mx} ${pts[i].y}, ${pts[i].x} ${pts[i].y}`;
  }
  const area = `${line} L ${pts[pts.length - 1].x} ${Y0} L ${pts[0].x} ${Y0} Z`;
  const guides = [4, 3, 2, 1, 0].map(n => n * step);
  const last = pts.length - 1;
  const active = hovered ?? last;
  const tip = points[active];
  const tipLines = [
    `${tip.label}: total ₹${toLakh(tip.total)} L`,
    `+₹${toLakh(tip.added)} L · ${tip.count} ${tip.count === 1 ? 'loan' : 'loans'}`,
  ];
  const tipW = Math.max(...tipLines.map(t => t.length)) * 6.4 + 20;
  const tipH = 40;
  // Above the point; near the top of the chart, beside it instead so the line stays visible.
  const roomAbove = pts[active].y - tipH - 10 >= 0;
  const sideX = pts[active].x - tipW - 12 >= 0 ? pts[active].x - tipW - 12 : pts[active].x + 12;
  const tipX = roomAbove ? Math.min(Math.max(pts[active].x - tipW / 2, 0), width - tipW) : sideX;
  const tipY = roomAbove ? pts[active].y - tipH - 10 : Math.max(pts[active].y - tipH / 2, 0);
  const colW = W / (pts.length - 1);
  return (
    <div ref={setBox} className="w-full">
    <svg viewBox={`0 0 ${width} 182`} width={width} height={182} className="block" role="img" aria-label="Cumulative disbursal trend">
      <defs>
        <linearGradient id="dsa-trend-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.cyan} stopOpacity="0.28" />
          <stop offset="1" stopColor={C.cyan} stopOpacity="0" />
        </linearGradient>
      </defs>
      {guides.map(g => {
        const y = Y0 - (g / (step * 4)) * H;
        return (
          <g key={g}>
            <text x="0" y={y + 4} fontSize="11" fill="#71736f" style={outfit}>{g === 0 ? '0' : `${g} L`}</text>
            <line x1="48" x2={width - 13} y1={y} y2={y} stroke={C.track} strokeOpacity="0.68" />
          </g>
        );
      })}
      <path d={area} fill="url(#dsa-trend-fill)" />
      <path d={line} fill="none" stroke={C.cyan} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={pts[last].x} cy={pts[last].y} r="5" fill={C.orange} stroke="#fff" strokeWidth="2" />
      {active !== last && <circle cx={pts[active].x} cy={pts[active].y} r="5" fill={C.cyan} stroke="#fff" strokeWidth="2" />}
      <g transform={`translate(${tipX}, ${tipY})`} pointerEvents="none" aria-live="polite">
        <rect width={tipW} height={tipH} rx="12" fill="#ddf7fa" />
        {tipLines.map((t, i) => (
          <text key={i} x="10" y={16 + i * 15} fontSize="12" fontWeight={i === 0 ? 500 : 400} fill="#006879" style={outfit}>{t}</text>
        ))}
      </g>
      {/* One invisible strip per month picks the month under the pointer (the card itself stays a link). */}
      {pts.map((p, i) => (
        <rect
          key={`hit-${i}`}
          x={p.x - colW / 2}
          y={0}
          width={colW}
          height={Y0 + 10}
          fill="transparent"
          onMouseEnter={() => setHovered(i)}
          onMouseLeave={() => setHovered(null)}
        >
          <title>{`${points[i].label}: total ₹${toLakh(points[i].total)} L, +₹${toLakh(points[i].added)} L, ${points[i].count} loans`}</title>
        </rect>
      ))}
      {points.map((p, i) => (
        <text key={p.label} x={pts[i].x} y="171" textAnchor="middle" fontSize="11" fill={C.muted} style={outfit}>{p.label}</text>
      ))}
    </svg>
    </div>
  );
}

// One picture slide per loan product; `title` picks the artwork from RIDE_TYPES.
// `bg` is the product's background on finonest.com (its home page slides).
const PRODUCT_SLIDES = [
  { title: 'Used Car', label: 'Used car loans', bg: '#F4845F', noun: ['used car', 'used cars'] },
  { title: 'New Car', label: 'New car loans', bg: '#20B7B5', noun: ['new car', 'new cars'] },
  { title: 'Tractor', label: 'Tractor loans', bg: '#5BAE6A', noun: ['tractor', 'tractors'] },
  { title: 'Commercial Vehicle', label: 'Commercial vehicle loans', bg: '#8B3845', noun: ['commercial vehicle', 'commercial vehicles'] },
  { title: 'Construction Eqp.', label: 'Construction equipment loans', bg: '#F2B441', noun: ['machine', 'machines'] },
];

// Bottom-left block: one slide per product the user has an application for, changing every
// 4 seconds (a single product just stays). A user with no application yet sees every product
// except Used Car, so the block is never empty. Pauses while the pointer or keyboard focus is
// on it, and does not auto-play for reduced-motion users.
function PortfolioCarousel({ applied, financed }: { applied: Set<string>; financed: Map<string, Financed> }) {
  const withApps = PRODUCT_SLIDES.filter(slide => applied.has(slide.title));
  const slides = withApps.length ? withApps : PRODUCT_SLIDES.filter(slide => slide.title !== 'Used Car');
  const turnKey = slides.map((_, i) => i).join(',');
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  // When the list of slides changes, keep the open slide if it still exists.
  useEffect(() => {
    const turns = turnKey.split(',').map(Number);
    setIndex(i => (turns.includes(i) ? i : turns[0]));
  }, [turnKey]);
  useEffect(() => {
    const turns = turnKey.split(',').map(Number);
    if (paused || turns.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setIndex(i => turns[(turns.indexOf(i) + 1) % turns.length]), 4000);
    return () => window.clearInterval(timer);
  }, [paused, turnKey]);

  return (
    <div
      className="relative min-h-[404px] overflow-hidden rounded-[25px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Link to="/add-lead" state={{ from: '/dashboard' }} className="absolute inset-0" aria-label="Add a new lead">
        {slides.map((slide, i) => {
          const ride = RIDE_TYPES.find(r => r.title === slide.title);
          const done = financed.get(slide.title);
          return (
            <div
              key={slide.title}
              aria-hidden={i !== index}
              className="absolute inset-0 transition-opacity duration-700 motion-reduce:transition-none"
              style={{
                opacity: i === index ? 1 : 0,
                background: slide.bg,
              }}
            >
              {/* Flat colour with a faint floor and a soft shadow under the vehicle, as on finonest.com */}
              <div className="absolute inset-x-0 bottom-0 h-[9%] opacity-[.35]" style={{ background: `linear-gradient(to top, color-mix(in oklab, ${slide.bg} 80%, #000), transparent)` }} />
              {ride && (
                <div className={done ? 'absolute bottom-[112px] left-1/2 w-max -translate-x-1/2' : 'absolute left-1/2 top-[88px] w-[88%] -translate-x-1/2'}>
                  <div className="absolute inset-x-[6%] -bottom-[9px] h-[30px] blur-[6px]" style={{ background: 'radial-gradient(ellipse at center, rgba(0,0,0,.38) 0%, rgba(0,0,0,.18) 42%, transparent 70%)' }} />
                  <img src={ride.art} alt="" className={done ? 'relative max-h-[226px] max-w-[279px]' : 'relative w-full object-contain'} />
                </div>
              )}
              {done && (
                <div className="absolute left-[18px] top-[309px] text-white" style={{ textShadow: '0 1px 8px rgba(0,0,0,.28)' }}>
                  <p className="h-[48px] text-[35px] font-medium leading-[44px] tracking-[-1.12px]">₹{toLakh(done.amount)} L</p>
                  <p className="pl-px text-[15px] leading-[19px] tracking-[-0.075px]">{done.count} {slide.noun[done.count === 1 ? 0 : 1]} financed</p>
                </div>
              )}
              <span className="absolute left-[17px] top-[17px] rounded-full bg-white px-[10px] py-[5px] text-[12px] font-medium">{slide.label}</span>
              <span className="absolute right-4 top-4"><IconBtn tone="white" size={38}><ArrowUpRight size={16} /></IconBtn></span>
            </div>
          );
        })}
      </Link>
      {slides.length > 1 && <div className="absolute bottom-[14px] right-[18px] z-10 flex gap-[6px]">
        {slides.map((slide, i) => (
          <button
            key={slide.title}
            type="button"
            aria-label={`Show ${slide.label}`}
            onClick={() => setIndex(i)}
            className="h-[6px] rounded-full bg-white transition-all"
            style={{ width: i === index ? 18 : 6, opacity: i === index ? 1 : 0.5 }}
          />
        ))}
      </div>}
    </div>
  );
}

// The page is the 1440 x 1000 Figma frame scaled as one piece so the whole dashboard fits the
// window with no scrolling. Fonts, heights and spacing keep the design proportions; when the
// window is wider than the frame's ratio, the extra width goes to the columns (they are fr
// based), so the page still fills the full length.
function useCanvas(el: HTMLElement | null) {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  const scale = designScale(size.w, size.h);
  return { scale, width: size.w / scale, height: size.h / scale };
}

export default function DsaPartnerDashboard() {
  const { user, isLoading } = useAuth();
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const { scale, width, height } = useCanvas(root);
  const [period, setPeriod] = useState<Period>('all_time');
  const periodLabel = PERIODS.find(p => p.id === period)?.label ?? 'Till now';
  // Payout card for DSA partners and Individual Executives (the same rule as the Payouts menu);
  // other roles get a credit-score shortcut, shown only when Credit Report is in their menu.
  const hasWallet = !!user && user.role === 'dsa';
  const navItems = useNavItems();
  const canCheckCibil = navItems.some(item => item.path === '/credit-reports' || item.children?.some(child => child.path === '/credit-reports'));
  const walletCard = useWalletCard(user?.id, period, hasWallet);
  const loanSummary = useLoanSummary(user?.id, period);
  const pipeline = usePipeline(user?.id, period, {
    rows: loanSummary.periodLoans,
    loading: loanSummary.loading,
    failed: loanSummary.failed,
    notAllowed: loanSummary.notAllowed,
    retry: loanSummary.retry,
  });
  const headerLine = useHeaderLine(user?.id, user?.name);
  const drafts = useDraftCount(user?.id, user?.role, period);
  if (isLoading) return null;
  if (!user) return <Navigate to="/login" replace />;

  const pl = pipeline;
  const plText = (value: string) => (pl.loading ? '…' : pl.failed ? '—' : value);
  const ls = loanSummary;
  const lsText = (value: string) => (ls.loading ? '…' : ls.failed ? '—' : value);
  const lenderTotal = pl.lenders.reduce((sum, l) => sum + l.loans, 0);

  return (
    <div ref={setRoot} className="fixed inset-0 z-[60] overflow-hidden" style={{ background: C.page, ...outfit, color: C.ink }}>
      <div
        className="absolute left-0 top-0 px-[26px]"
        style={{ width, height, paddingTop: 26, transform: `scale(${scale})`, transformOrigin: 'top left' }}
      >
        {/* Top navigation */}
        <PartnerTopBar tag={<Tag id="header" />} />

        {/* Dashboard controls */}
        <section className="relative flex min-h-[82px] items-start justify-between gap-4" style={{ marginTop: 29 + Math.max(0, height - DESIGN_H) / 2 }}>
          <Tag id="range" />
          <div>
            <p className="whitespace-pre text-[15px]" style={{ color: C.muted }}>{headerLine}</p>
            <h1 className="text-[43px] font-normal leading-tight tracking-[-1.72px]">My business overview</h1>
          </div>
          <div className="mt-[23px] flex items-center gap-[10px]">
            {/* Docs to share is not ready (its document links do not open a PDF yet). */}
            <button type="button" onClick={() => toast.info('Docs to share: coming soon', { id: 'docs-coming-soon' })} aria-label="Docs to share (coming soon)" className="flex h-[46px] w-[46px] items-center justify-center rounded-full bg-white"><FileText size={18} /></button>
            <button type="button" className="flex h-[46px] w-[165px] items-center justify-center gap-2 rounded-full bg-white text-[14px]"><CheckCircle2 size={17} /> Check eligibility</button>
            <PeriodPicker value={period} onChange={setPeriod} />
            <Link to="/add-lead" state={{ from: '/dashboard' }} className="flex h-[46px] w-[162px] items-center justify-center gap-2 rounded-full text-[15px] font-medium text-white" style={{ background: '#161514' }}><Plus size={17} /> New lead</Link>
          </div>
        </section>

        <div className="mt-[23px] grid grid-cols-[1010fr_364fr] gap-[14px]">
          {/* Left block: trend + lender mix, then lead pipeline */}
          <div className="grid gap-[14px]">
            <div className="grid grid-cols-[658fr_338fr] gap-[14px]">
              {/* Disbursal trend */}
              <Link to={hasWallet ? '/payouts' : '/loans?status=DISBURSED'} className={`${cardCls} h-[300px] p-[23px]`} style={{ borderColor: C.border }}>
                <Tag id="trend" />
                <p className="text-[14px] leading-[1.2]" style={{ color: C.muted }}>
                  Last {TREND_MONTHS} months
                  {!ls.loading && !ls.failed && ls.undatedDisbursed > 0 && (
                    <> · {ls.undatedDisbursed} disbursed {ls.undatedDisbursed === 1 ? 'loan has' : 'loans have'} no disbursal date, not shown</>
                  )}
                </p>
                <div className="mt-[3px] flex items-center gap-4">
                  <h2 className="text-[27px] leading-none tracking-[-0.86px]">Disbursal trend</h2>
                  {ls.thisMonth > 0 && <span className="rounded-full px-[10px] py-1 text-[12px] font-medium" style={{ background: '#dcf5e5', color: '#18744b' }}>+₹{toLakh(ls.thisMonth)} L this month</span>}
                </div>
                <div className="mt-[27px] pr-[238px]">
                  <div className="min-w-0">
                    {ls.loading || ls.failed || ls.trend[TREND_MONTHS - 1].total === 0 ? (
                      <div className="flex h-[182px] items-center justify-center text-[14px]" style={{ color: C.muted }} role="status">
                        {ls.loading ? '…' : ls.failed
                          ? (ls.notAllowed ? 'Not available for your account.' : <>Could not load.&nbsp;<button type="button" onClick={e => { e.preventDefault(); ls.retry(); }} className="font-bold underline">Retry</button></>)
                          : 'No disbursals yet.'}
                      </div>
                    ) : <TrendChart points={ls.trend} />}
                  </div>
                  <div className="absolute right-[23px] top-[21px] flex w-[218px] flex-col gap-3">
                    <div className="relative h-[122px] shrink-0 rounded-[23px] p-4" style={{ background: C.chip }}>
                      <Tag id="totals" />
                      <p className="text-[14px]" style={{ color: C.muted }}>My disbursals</p>
                      <div className="absolute bottom-[28px] left-4 flex items-center gap-[10px]">
                        <IconBtn tone="ink" size={35}><TrendingUp size={16} color="#fff" /></IconBtn>
                        <span className="text-[32px] font-medium leading-none tracking-[-1px]">{plText(`₹${toLakh(pl.disbursedAmount)}`)}</span>
                        <span className="self-end text-[13px]" style={{ color: C.muted }}>L</span>
                      </div>
                    </div>
                    <div className="relative h-[122px] shrink-0 rounded-[23px] p-4" style={{ background: C.chip }}>
                      <p className="text-[14px]" style={{ color: C.muted }}>Leads submitted</p>
                      <div className="absolute bottom-[28px] left-4 flex items-center gap-[10px]">
                        <IconBtn tone="ink" size={35}><Users size={16} color="#fff" /></IconBtn>
                        <span className="text-[32px] font-medium leading-none tracking-[-1px]">{plText(String(pl.total))}</span>
                        <span className="self-end text-[13px]" style={{ color: C.muted }}>leads</span>
                      </div>
                    </div>
                  </div>
                </div>
              </Link>

              {/* Lender mix */}
              <Link to="/loans?status=DISBURSED" className={`${cardCls} min-h-[300px] p-[23px]`} style={{ borderColor: C.border }}>
                <Tag id="lenderMix" />
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[14px] leading-[1.2]" style={{ color: C.muted }}>Disbursed cases &nbsp;·&nbsp; {periodLabel}</p>
                    <h2 className="mt-[3px] text-[27px] leading-none tracking-[-0.86px]">Lender mix</h2>
                  </div>
                  <IconBtn><ArrowUpRight size={16} /></IconBtn>
                </div>
                {/* Every lender, biggest first. About three rows fit; the rest scroll inside the card. */}
                <div className="mt-5 max-h-[178px] space-y-5 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]">
                  {(pl.loading || pl.failed || lenderTotal === 0) && (
                    <p className="text-[14px]" style={{ color: C.muted }} role="status">
                      {pl.loading ? '…' : pl.failed ? 'Could not load.' : period === 'all_time' ? 'No disbursed cases yet.' : 'No disbursed cases in this period.'}
                    </p>
                  )}
                  {pl.lenders.map((l, i) => (
                    <div key={l.name}>
                      <div className="mb-[10px] flex justify-between gap-2 text-[15px] font-medium tracking-[-0.075px]">
                        <span className="truncate">{l.name}</span><span className="shrink-0">{l.loans} {l.loans === 1 ? 'loan' : 'loans'}</span>
                      </div>
                      <SegmentBar filled={(l.loans / lenderTotal) * 12} total={12} h={15} tone={i % 2 === 1 ? C.orange : C.cyan} />
                    </div>
                  ))}
                </div>
              </Link>
            </div>

            {/* Lead pipeline */}
            <div className={`${cardCls} p-[21px]`} style={{ borderColor: C.border }}>
              <Tag id="pipeline" />
              <div className="grid grid-cols-[317px_1fr] gap-5">
                <PortfolioCarousel applied={loanSummary.applied} financed={loanSummary.financed} />

                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-[14px]" style={{ color: C.muted }}>Loan tracker</p>
                      <h2 className="mt-1 text-[28px] leading-none tracking-[-0.9px]">My lead pipeline</h2>
                    </div>
                    <Link to="/loans" className="flex h-[41px] items-center gap-2 rounded-full border bg-white px-6 text-[14px]" style={{ borderColor: C.track }}>My leads <ArrowUpRight size={14} /></Link>
                  </div>
                  <div className="mt-[26px] grid grid-cols-[198px_1fr] gap-[14px]">
                    <div className="grid gap-[11px]">
                      <div className="relative h-[157px] rounded-[22px] p-[15px]" style={{ background: C.chip }}>
                        <Tag id="conversion" />
                        <div className="flex items-start justify-between">
                          <p className="pt-1 text-[15px]" style={{ color: C.muted }}>Conversion</p>
                          <IconBtn tone="cyan" size={35}><Target size={16} color="#006879" /></IconBtn>
                        </div>
                        <p className="mt-[14px] text-[34px] leading-none tracking-[-1.1px]">{plText(`${pl.conversion.toFixed(1)}%`)}</p>
                        <p className="mt-5 text-[13px]" style={{ color: C.muted }}>{pl.loading ? '…' : pl.failed ? '' : `${pl.disbursed} of ${pl.total} leads`}</p>
                      </div>
                      <div className="h-[157px] rounded-[22px] p-[15px]" style={{ background: C.chip }}>
                        <div className="flex items-start justify-between">
                          <p className="pt-1 text-[15px]" style={{ color: C.muted }}>Avg. ticket</p>
                          <IconBtn tone="orange" size={35}><Briefcase size={16} color="#9d3f0f" /></IconBtn>
                        </div>
                        <p className="mt-[14px] text-[34px] leading-none tracking-[-1.1px]">{plText(pl.hasAvgTicket ? `₹${toLakh(pl.avgTicket)} L` : '—')}</p>
                        <p className="mt-5 text-[13px]" style={{ color: C.muted }}>Per disbursed loan</p>
                      </div>
                    </div>

                    <div className="rounded-[22px] p-4" style={{ background: C.page, ...jakarta }}>
                      <div className="flex items-baseline justify-between">
                        <h3 className="text-[20px] font-extrabold tracking-[-0.4px]" style={{ color: C.navy }}>On the road</h3>
                        <span className="text-[14px] font-medium" style={{ color: C.slate }}>
                          {pl.failed
                            ? (pl.notAllowed
                              ? 'Not available for your account.'
                              : <>Could not load. <button type="button" onClick={pl.retry} className="font-bold underline" style={{ color: '#00758b' }}>Retry</button></>)
                            : pl.loading ? '…' : `${pl.total} leads`}
                        </span>
                      </div>
                      <div className="relative mx-[2px] mt-6 h-[42px] rounded-[21px]" style={{ background: '#304257' }}>
                        <span className="absolute left-[15px] right-[15px] top-[20px] border-t-[1.5px] border-dashed" style={{ borderColor: '#f5c268' }} />
                        <div className="absolute inset-x-[13px] top-[11px] flex justify-between">
                          {pl.steps.map((p, i) => (
                            <span
                              key={p.label}
                              className="h-5 w-5 rounded-full border-[3px]"
                              style={i === pl.steps.length - 1 ? { background: '#ffb42b', borderColor: '#fff' } : { background: '#fff', borderColor: '#27bfd4' }}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="mt-6 grid grid-cols-4 text-center">
                        {pl.steps.map(p => (
                          <div key={p.label}>
                            <p className="text-[26px] font-extrabold leading-none tracking-[-0.5px]" style={{ color: C.navy }}>{plText(String(p.count))}</p>
                            <p className="mt-4 text-[13px] font-medium" style={{ color: C.slate }}>{p.label}</p>
                          </div>
                        ))}
                      </div>
                      <Link to="/loans?status=REWORK" className="relative mt-6 flex h-[70px] items-center justify-between rounded-[18px] bg-white px-[17px]">
                        <div>
                          <p className="text-[15px] font-bold" style={{ color: C.navy }}>
                            {plText(String(pl.rework))} {pl.rework === 1 ? 'application' : 'applications'} in rework
                          </p>
                          <p className="mt-1 text-[13px] font-medium" style={{ color: '#983c11' }}>
                            {pl.loading || pl.failed ? '\u00a0' : pl.rework ? 'Sent back for changes' : 'Nothing sent back right now'}
                          </p>
                        </div>
                        <span className="text-[26px] font-semibold" style={{ color: C.navy }}>→</span>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right column: follow-ups + wallet */}
          <div className="grid content-start gap-[14px]">
            <div className={`${cardCls} min-h-[460px] p-[23px]`} style={{ borderColor: C.border }}>
              <Tag id="followUps" />
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[14px] leading-[1.2]" style={{ color: C.muted }}>My pending tasks</p>
                  <h2 className="mt-[3px] text-[27px] leading-none tracking-[-0.86px]">Follow-ups</h2>
                </div>
                <Link to="/loans" aria-label="Open leads"><IconBtn><ArrowUpRight size={16} /></IconBtn></Link>
              </div>

              <Link to="/leads-list" className="mt-[34px] flex items-center gap-[10px]">
                <IconBtn tone="orange" size={40}><FileText size={18} color="#9d3f0f" /></IconBtn>
                <div className="flex-1">
                  <p className="whitespace-nowrap text-[16px] font-medium">Drafts to finish</p>
                  <p className="text-[12px]" style={{ color: C.muted }}>Started, not submitted</p>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-full px-[10px] py-[3px] text-[12px] font-medium" style={{ background: '#ffeadb', color: '#9d3f0f' }}>{drafts.loading ? '…' : drafts.failed ? '—' : `${drafts.count} ${drafts.count === 1 ? 'draft' : 'drafts'}`}</span>
              </Link>

              <div className="relative -mx-[10px] mt-[33px] h-[185px] rounded-[23px] p-[10px]" style={{ background: C.chip }}>
                <Tag id="pdd" />
                <div className="mt-[8px] flex items-center gap-[10px] px-[10px]">
                  <IconBtn tone="white" size={40}><Clipboard size={18} /></IconBtn>
                  <div className="flex-1">
                    <p className="whitespace-nowrap text-[16px] font-medium">PDD follow-ups</p>
                    <p className="text-[12px]" style={{ color: C.muted }}>RC transfer &amp; hypothecation</p>
                  </div>
                  <span className="shrink-0 whitespace-nowrap rounded-full px-[10px] py-[3px] text-[12px] font-medium" style={{ background: '#ddf7fa', color: '#006879' }}>{lsText(`${ls.pdd.open} open`)}</span>
                </div>
                <div className="mt-[18px] px-[10px] pl-[60px]">
                  <div className="mb-[10px] flex justify-between text-[13px]"><span style={{ color: C.muted }}>Completed</span><span className="font-medium">{lsText(`${ls.pdd.completed} of ${ls.pdd.total}`)}</span></div>
                  <SegmentBar filled={ls.pdd.total ? (ls.pdd.completed / ls.pdd.total) * 26 : 0} total={26} h={24} tone={C.cyan} />
                  <div className="mt-[14px] flex items-center justify-between">
                    <span className="text-[13px] font-medium" style={{ color: '#9d3f0f' }}>{ls.failed
                      ? (ls.notAllowed ? 'Not available' : <button type="button" onClick={ls.retry} className="underline">Could not load. Retry</button>)
                      : lsText(`${ls.pdd.inProgress} in progress`)}</span>
                    <Link to="/pdd-management" className="flex h-8 items-center gap-2 rounded-full px-3 text-[12px] text-white" style={{ background: '#161514' }}>Review PDD <ArrowUpRight size={13} /></Link>
                  </div>
                </div>
              </div>

              <Link to="/loans?status=APPROVED" className="mt-[26px] flex items-center gap-[10px]">
                <IconBtn tone="cyan" size={40}><Clock size={18} color="#006879" /></IconBtn>
                <div className="flex-1">
                  <p className="whitespace-nowrap text-[16px] font-medium">Approved, not disbursed</p>
                  <p className="text-[12px]" style={{ color: C.muted }}>Push for disbursal</p>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-full px-[10px] py-[3px] text-[12px] font-medium" style={{ background: '#dcf5e5', color: '#18744b' }}>{plText(`${pl.approved} approved`)}</span>
              </Link>
            </div>

            {/* Wallet (DSA / Individual Executive) or a credit-score shortcut for other roles */}
            {hasWallet ? (
              <div className="relative min-h-[288px] rounded-[33px] border p-[21px]" style={{ borderColor: C.border, background: 'linear-gradient(141.6deg,#fff 0%,#e0f4ff 100%)', ...jakarta }}>
                <Tag id="wallet" />
                <h2 className="text-[22px] font-extrabold tracking-[-0.46px]" style={{ color: C.navy }}>Payout {periodLabel.toLowerCase()}</h2>
                {(() => {
                  const w = walletCard;
                  const cardCls = 'mt-[17px] flex h-[120px] items-center gap-4 rounded-[19px] bg-white px-4';
                  if (w.failed) {
                    return (
                      <div className={cardCls} role="status">
                        <div>
                          <p className="text-[27px] font-extrabold tracking-[-0.57px]" style={{ color: C.navy }}>—</p>
                          <p className="mt-2 text-[14px] font-medium" style={{ color: C.slate }}>
                            {w.notAllowed ? 'Not available for your account.' : 'Could not load your payout.'}
                            {!w.notAllowed && <button type="button" onClick={w.retry} className="ml-2 font-bold underline" style={{ color: '#00758b' }}>Retry</button>}
                          </p>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <Link to="/payouts" className={cardCls} aria-busy={w.loading}>
                      <div className="flex shrink-0 flex-col items-center">
                        <PayoutGauge percent={w.loading ? 0 : w.withdrawablePct} />
                        <span className="text-[13px] font-bold" style={{ color: C.slate }}>{w.loading ? '…' : `${w.withdrawablePct}% withdrawable`}</span>
                      </div>
                      <div>
                        <p className="text-[27px] font-extrabold tracking-[-0.57px]" style={{ color: C.navy }}>{w.loading ? '…' : inr(w.payout)}</p>
                        <p className="mt-2 text-[15px] font-medium" style={{ color: C.slate }}>{w.loading ? '…' : `${inr(w.available)} available`}</p>
                      </div>
                    </Link>
                  );
                })()}
                <div className="mt-5 grid grid-cols-[151fr_165fr] gap-[13px]">
                  <Link to="/payouts" className="flex h-[53px] items-center justify-center rounded-2xl bg-white text-[15px] font-bold" style={{ color: '#00758b' }}>View wallet</Link>
                  <Link to="/payouts" className="flex h-[53px] items-center justify-center rounded-2xl text-[15px] font-bold" style={{ background: '#27bfd4', color: C.navy }}>Withdraw &nbsp;→</Link>
                </div>
              </div>
            ) : canCheckCibil ? (
              <div className="relative min-h-[288px] rounded-[33px] border p-[21px]" style={{ borderColor: C.border, background: 'linear-gradient(141.6deg,#fff 0%,#e0f4ff 100%)', ...jakarta }}>
                <h2 className="text-[22px] font-extrabold tracking-[-0.46px]" style={{ color: C.navy }}>Check CIBIL score</h2>
                <Link to="/credit-reports" className="mt-[17px] flex h-[120px] items-center gap-4 rounded-[19px] bg-white px-4">
                  <span className="flex h-[64px] w-[64px] shrink-0 items-center justify-center rounded-full" style={{ background: '#e0f4ff' }}>
                    <Gauge size={30} style={{ color: '#00758b' }} aria-hidden />
                  </span>
                  <p className="text-[15px] font-medium leading-snug" style={{ color: C.slate }}>See a customer's credit score before you add a lead.</p>
                </Link>
                <Link to="/credit-reports" className="mt-5 flex h-[53px] items-center justify-center rounded-2xl text-[15px] font-bold" style={{ background: '#27bfd4', color: C.navy }}>
                  Check now
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
