import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, ChevronDown, Filter } from 'lucide-react';
import { summarizeCredit } from '@/components/CreditReportSummary';
import { CibilScoreCard, MonthlyObligationsCard, PartnerCardHeading, PartnerFooter } from '@/components/PartnerLeadPages';
import { sumExistingMonthlyObligations } from '@/lib/existingObligations';

type Payment = { month: number; year: number; days_past_due: number };
type Account = {
  account_number?: string;
  account_type?: string;
  subscriber_name?: string;
  account_status?: string;
  open_date?: string;
  sanctioned_amount?: number;
  current_balance?: number;
  emi_amount?: number;
  amount_overdue?: number;
  payment_history?: Payment[];
};
type Kind = 'car' | 'card' | 'secured' | 'unsecured';

const KINDS: { kind: Kind; label: string }[] = [
  { kind: 'car', label: 'Car loans' },
  { kind: 'card', label: 'Credit cards' },
  { kind: 'secured', label: 'Secured' },
  { kind: 'unsecured', label: 'Unsecured' },
];
/** The loan type a partner knows, from the report's account type (first match wins). */
const LOAN_TYPES: { label: string; test: RegExp }[] = [
  { label: 'Car loan', test: /used car|auto loan|car loan/ },
  { label: 'Two wheeler loan', test: /two.?wheeler/ },
  { label: 'Commercial vehicle loan', test: /commercial vehicle/ },
  { label: 'Tractor loan', test: /tractor/ },
  { label: 'Construction Eqp. loan', test: /construction equipment/ },
  { label: 'Credit card', test: /card/ },
  { label: 'Personal loan', test: /personal/ },
  { label: 'Consumer loan', test: /consumer/ },
  { label: 'Home loan', test: /home|housing|awas|pmay/ },
  { label: 'Loan against property', test: /property/ },
  { label: 'Gold loan', test: /gold/ },
  { label: 'Loan against deposits', test: /deposit|fixed|shares|securities/ },
  { label: 'Business loan', test: /business|mudra|msme|commercial/ },
  { label: 'Education loan', test: /education/ },
  { label: 'Overdraft', test: /overdraft/ },
  { label: 'Microfinance loan', test: /microfinance|jlg|shg/ },
];
const OTHER_LOAN = 'Other loan';
const ALL_LOAN_TYPES = [...LOAN_TYPES.map(t => t.label), OTHER_LOAN];
const loanTypeOf = (acc: Account) => {
  const type = (acc.account_type || '').toLowerCase();
  return LOAN_TYPES.find(t => t.test.test(type))?.label || OTHER_LOAN;
};
/** "dd-mm-yyyy", "dd/mm/yyyy" or "yyyy-mm-dd". */
const openedOn = (value?: string) => {
  const parts = (value || '').split(/[-/]/).map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return String(value).match(/^\d{4}/) ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date(parts[2], parts[1] - 1, parts[0]);
};
type SortKey = 'attention' | 'emi-asc' | 'emi-desc' | 'amount-asc' | 'amount-desc';
const SORTS: { key: SortKey; label: string }[] = [
  { key: 'attention', label: 'Needs attention first' },
  { key: 'emi-asc', label: 'EMI: lowest first ↑' },
  { key: 'emi-desc', label: 'EMI: highest first ↓' },
  { key: 'amount-asc', label: 'Loan amount: lowest first ↑' },
  { key: 'amount-desc', label: 'Loan amount: highest first ↓' },
];
const selectPill = 'h-10 appearance-none rounded-full bg-[#F7F7F5] pl-9 pr-4 text-sm font-medium text-[#191816] outline-none hover:bg-[#EDEDEA] focus-visible:ring-2 focus-visible:ring-[#01BED9]';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const rupees = (amount?: number) => `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;

/** Oldest month first. */
const historyOf = (acc: Account) => [...(acc.payment_history || [])].sort((a, b) => a.year - b.year || a.month - b.month);
const isClosed = (acc: Account) => (acc.account_status || '').toLowerCase() === 'closed';
const overdueOf = (acc: Account) => (isClosed(acc) ? 0 : Number(acc.amount_overdue) || 0);
const isLate = (acc: Account) => historyOf(acc).slice(-6).some(p => p.days_past_due > 0);
/** Overdue first, then late in the last 6 months, then the rest (newest first, as they come). */
const urgency = (acc: Account) => (overdueOf(acc) > 0 ? 0 : isLate(acc) ? 1 : 2);

const tag = 'shrink-0 rounded-full px-2.5 py-1 text-xs font-medium';
const RED = 'bg-[#FDECEC] text-[#B42318]';
const GREEN = 'bg-[#DCF5E5] text-[#18744B]';
const GREY = 'bg-[#F0F2F4] text-[#5B6B7C]';

const Fact = ({ label, value, bad = false }: { label: string; value: string; bad?: boolean }) => (
  <div className="min-w-0">
    <p className="text-[13px] text-[#696A67]">{label}</p>
    <p className={`mt-0.5 truncate text-[15px] font-medium ${bad ? 'text-[#B42318]' : 'text-[#191816]'}`}>{value}</p>
  </div>
);

const SummaryRow = ({ label, value, bad = false }: { label: string; value: string; bad?: boolean }) => (
  <div className="flex items-center justify-between gap-3 border-t border-[#E9E9E6] py-3 text-sm">
    <span className="text-[#696A67]">{label}</span>
    <span className={`font-medium ${bad ? 'text-[#B42318]' : 'text-[#191816]'}`}>{value}</span>
  </div>
);

/** One colour point per month: green when paid on time, red with the number of days late. */
const PaymentPoints = ({ payments }: { payments: Payment[] }) => (
  <div className="flex flex-wrap gap-x-2 gap-y-3">
    {payments.map((payment, i) => (
      <div key={i} className="flex w-11 flex-col items-center gap-1">
        <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium text-white ${payment.days_past_due > 0 ? 'bg-[#D92D20]' : 'bg-[#18744B]'}`}>
          {payment.days_past_due}
        </span>
        <span className="whitespace-nowrap text-[11px] text-[#696A67]">{MONTHS[payment.month - 1]} &rsquo;{String(payment.year).slice(-2)}</span>
      </div>
    ))}
  </div>
);

/**
 * One account as a card, two to a row. Opened, it takes the whole row and grows out of its own
 * corner (top left for the left column, top right for the right one).
 */
function AccountRow({ acc, kind, selected, open, onToggle, fromRight, order }: {
  acc: Account; kind: Kind; selected: boolean; open: boolean; onToggle: () => void; fromRight: boolean; order: number;
}) {
  const history = historyOf(acc);
  const overdue = overdueOf(acc);
  const late = isLate(acc);
  const isCard = kind === 'card';
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!open || !el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.style.transformOrigin = fromRight ? 'top right' : 'top left';
    el.animate(
      [{ transform: 'scale(0.5, 0.35)', opacity: 0.4 }, { transform: 'scale(1, 1)', opacity: 1 }],
      { duration: 340, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [open, fromRight]);
  return (
    <details ref={ref} open={open} style={{ order }} className={`group rounded-[20px] border border-[#E9E9E6] px-4 ${open ? 'col-span-2 pb-4' : ''}`}>
      <summary
        onClick={e => { e.preventDefault(); onToggle(); }}
        className="flex cursor-pointer list-none flex-col gap-4 rounded-[14px] py-4 outline-none focus-visible:ring-2 focus-visible:ring-[#01BED9] [&::-webkit-details-marker]:hidden"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[17px] font-medium text-[#191816]">{acc.subscriber_name || 'Unknown bank'}</p>
            <p className="mt-0.5 text-[13px] text-[#696A67]">{acc.account_type || 'Loan'} · Opened {acc.open_date || 'N/A'}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            {selected && <span className={`${tag} bg-[#DFF6FA] text-[#126878]`}>Selected</span>}
            {overdue > 0 && <span className={`${tag} ${RED}`}>{rupees(overdue)} overdue</span>}
            {overdue <= 0 && late && <span className={`${tag} ${RED}`}>Late payment</span>}
            {isClosed(acc) && <span className={`${tag} ${GREY}`}>Closed</span>}
            {!isClosed(acc) && overdue <= 0 && !late && history.length > 0 && <span className={`${tag} ${GREEN}`}>On time</span>}
            <ChevronDown size={18} className="text-[#696A67] transition-transform group-open:rotate-180" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-4">
          <Fact label={isCard ? 'Limit' : 'Sanctioned'} value={rupees(acc.sanctioned_amount)} />
          <Fact label="Outstanding" value={rupees(acc.current_balance)} />
          <Fact label="EMI" value={Number(acc.emi_amount) > 0 ? rupees(acc.emi_amount) : '-'} />
        </div>
        {/* Hidden while open: the full history is shown below then. */}
        <div className="group-open:hidden">
          <p className="mb-2 text-[13px] text-[#696A67]">Days late, last 6 months</p>
          {history.length > 0 ? <PaymentPoints payments={history.slice(-6)} /> : <p className="text-sm text-[#696A67]">No payment history found</p>}
        </div>
      </summary>
      <div className="rounded-[18px] bg-[#F7F7F5] p-4">
        <div className="grid grid-cols-3 gap-4">
          <Fact label="Account opened" value={acc.open_date || 'N/A'} />
          <Fact label="Overdue amount" value={rupees(acc.amount_overdue)} bad={Number(acc.amount_overdue) > 0} />
          <Fact label="Status" value={acc.account_status || 'N/A'} />
        </div>
        <p className="mb-2 mt-4 text-[13px] text-[#696A67]">Days late, month by month</p>
        {history.length > 0 ? (
          <PaymentPoints payments={history} />
        ) : <p className="text-sm text-[#696A67]">No payment history found</p>}
      </div>
    </details>
  );
}

type Props = {
  name: string;
  /** Net monthly income when already entered (salaried); for FOIR consumed. */
  monthlyIncome?: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- credit reports come in many shapes
  fullReport: any;
  creditScore: number;
  selectedLoanId: string;
  onBack: () => void;
  onNext: () => void;
};

/** Add Lead step 3 on tablets and desktops: score on the left, every loan and card in one list on the right. */
export default function PartnerCreditReport({ name, monthlyIncome, fullReport, creditScore, selectedLoanId, onBack, onNext }: Props) {
  const [filter, setFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortKey>('attention');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const metrics = useMemo(() => summarizeCredit(fullReport, selectedLoanId), [fullReport, selectedLoanId]);
  const rows = useMemo(() => {
    const groups: Record<Kind, Account[]> = {
      car: metrics.autoLoansList, card: metrics.ccLoans, secured: metrics.securedLoans, unsecured: metrics.unsecuredLoans,
    };
    return KINDS
      .flatMap(({ kind }) => groups[kind].map(acc => ({ acc, kind, type: loanTypeOf(acc) })))
      .sort((a, b) => urgency(a.acc) - urgency(b.acc));
  }, [metrics]);

  const score = Number(creditScore) || 0;
  const notDone = !score && !Object.keys(fullReport || {}).length;
  const problems = rows.filter(({ acc }) => urgency(acc) < 2).length;
  const emi = sumExistingMonthlyObligations(fullReport?.accounts);
  // Accounts opened in the last 3 months (any status, as before), by loan type.
  const newAccounts = useMemo(() => {
    const since = new Date();
    since.setMonth(since.getMonth() - 3);
    const byType = new Map<string, { count: number; amount: number }>();
    for (const acc of (fullReport?.accounts || []) as Account[]) {
      const opened = openedOn(acc.open_date);
      if (!opened || opened < since) continue;
      const item = byType.get(loanTypeOf(acc)) || { count: 0, amount: 0 };
      item.count += 1;
      item.amount += Number(acc.sanctioned_amount) || 0;
      byType.set(loanTypeOf(acc), item);
    }
    return [...byType].map(([label, item]) => ({ label, ...item })).sort((a, b) => b.count - a.count);
  }, [fullReport]);
  const countOf = (type: string) => rows.filter(r => r.type === type).length;
  const filters = [{ type: 'all', label: 'All', count: rows.length }, ...ALL_LOAN_TYPES.map(type => ({ type, label: type, count: countOf(type) }))]
    .filter(f => f.type === 'all' || f.count > 0);
  const emiOf = (acc: Account) => Number(acc.emi_amount) || 0;
  const amountOf = (acc: Account) => Number(acc.sanctioned_amount) || 0;
  const shown = rows
    .filter(r => filter === 'all' || r.type === filter)
    .sort((a, b) => {
      if (sortBy === 'emi-asc') return emiOf(a.acc) - emiOf(b.acc);
      if (sortBy === 'emi-desc') return emiOf(b.acc) - emiOf(a.acc);
      if (sortBy === 'amount-asc') return amountOf(a.acc) - amountOf(b.acc);
      if (sortBy === 'amount-desc') return amountOf(b.acc) - amountOf(a.acc);
      return 0;
    });

  return (
    <div className="space-y-[14px] lg:grid lg:grid-cols-[454fr_920fr] lg:items-start lg:gap-[14px] lg:space-y-0">
      <aside className="space-y-[14px]">
        <CibilScoreCard score={score} emptyText={notDone ? 'Credit check not done' : 'No credit score yet'} />
        {!notDone && <MonthlyObligationsCard monthlyIncome={monthlyIncome} existingEmis={emi ?? undefined} />}
        <div className="rounded-[28px] border border-[#DFE7EF] bg-white p-6">
        <p className="text-sm text-[#696A67]">Credit profile</p>
        <h2 className="mt-1 mb-3 truncate text-[22px] leading-tight tracking-[-0.4px] text-[#191816]">{name || 'New customer'}</h2>
        {!notDone && (
          <>
            <SummaryRow label="Active accounts" value={String(metrics.totalActive)} />
            <SummaryRow label="Total outstanding" value={rupees(metrics.totalOutstanding)} />
            <SummaryRow label="Overdue" value={metrics.totalOverdueAmount > 0 ? rupees(metrics.totalOverdueAmount) : 'None'} bad={metrics.totalOverdueAmount > 0} />
            <div className="border-t border-[#E9E9E6] pt-4">
              <p className="mb-3 text-sm font-medium text-[#191816]">New accounts <span className="font-normal text-[#696A67]">(last 3 months)</span></p>
              {newAccounts.length === 0 && <p className="text-sm text-[#696A67]">No new accounts</p>}
              <div className="grid grid-cols-2 gap-2">
                {newAccounts.map(item => (
                  <div key={item.label} className="rounded-[14px] bg-[#F9F9F7] px-4 py-3">
                    <p className="text-[13px] text-[#696A67]">{item.label}</p>
                    <p className="mt-0.5 text-[15px] font-medium text-[#191816]">{item.count} <span className="text-[13px] font-normal text-[#696A67]">· {rupees(item.amount)}</span></p>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
        </div>
      </aside>

      <section className="rounded-[28px] border border-[#DFE7EF] bg-white p-8">
        <PartnerCardHeading
          eyebrow="Credit check"
          title="Existing loans and cards"
          chip={notDone ? 'Not checked' : problems ? `${problems} need${problems === 1 ? 's' : ''} attention` : 'Checked'}
          chipDone={!notDone && !problems}
          step={3}
        />
        {rows.length > 0 ? (
          <>
            <div className="mb-5 mt-6 flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Show accounts">
                {filters.map(f => (
                  <button
                    key={f.type}
                    type="button"
                    aria-pressed={filter === f.type}
                    onClick={() => setFilter(f.type)}
                    className={`h-10 rounded-full px-4 text-sm font-medium ${filter === f.type ? 'bg-[#161514] text-white' : 'bg-[#F7F7F5] text-[#191816] hover:bg-[#EDEDEA]'}`}
                  >
                    {f.label} {f.count}
                  </button>
                ))}
              </div>
              <div className="flex shrink-0 gap-2">
                <label className="relative">
                  <span className="sr-only">Loan type</span>
                  <Filter size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#696A67]" />
                  <select value={filter} onChange={e => setFilter(e.target.value)} className={selectPill}>
                    <option value="all">All loan types ({rows.length})</option>
                    {ALL_LOAN_TYPES.map(type => {
                      const count = countOf(type);
                      return <option key={type} value={type} disabled={!count}>{type} ({count})</option>;
                    })}
                  </select>
                </label>
                <label className="relative">
                  <span className="sr-only">Sort</span>
                  <ArrowUpDown size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#696A67]" />
                  <select value={sortBy} onChange={e => setSortBy(e.target.value as SortKey)} className={selectPill}>
                    {SORTS.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
                  </select>
                </label>
              </div>
            </div>
            {shown.length === 0 && <p className="rounded-[18px] bg-[#F9F9F7] px-4 py-8 text-center text-sm text-[#696A67]">No accounts of this type.</p>}
            <div className="grid grid-cols-2 gap-3">
              {shown.map(({ acc, kind }, i) => {
                const key = `${kind}-${acc.account_number || acc.subscriber_name}-${i}`;
                // Only one card is open, so its row and column are those of the closed list (two to a row).
                // An open right-hand card moves ahead of its left partner, so it opens in its own row.
                const fromRight = i % 2 === 1;
                const open = openKey === key;
                return (
                  <AccountRow
                    key={key}
                    acc={acc}
                    kind={kind}
                    selected={!!selectedLoanId && acc.account_number === selectedLoanId}
                    open={open}
                    onToggle={() => setOpenKey(current => (current === key ? null : key))}
                    fromRight={fromRight}
                    order={open && fromRight ? 2 * i - 3 : 2 * i}
                  />
                );
              })}
            </div>
          </>
        ) : (
          <p className="my-6 rounded-[18px] bg-[#F9F9F7] px-4 py-12 text-center text-sm text-[#696A67]">{notDone ? 'The credit report was not fetched for this customer.' : 'No loans or credit cards found.'}</p>
        )}
        <div className="border-t border-[#E9E9E6] pt-4">
          <PartnerFooter onBack={onBack} onNext={onNext} nextLabel="Next: Lenders &rarr;" />
        </div>
      </section>
    </div>
  );
}
