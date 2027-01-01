import { Tractor } from 'lucide-react';
import { Card, Field } from './shared';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- stage_data.tractor as saved by Add Lead (useTractorLead tractorDetails)
type Saved = any;
const inr = (n: unknown) => (n != null && n !== '' && !isNaN(Number(n)) ? `₹${Math.round(Number(n)).toLocaleString('en-IN')}` : '');
const pct = (n: unknown) => (n != null && !isNaN(Number(n)) ? `${Math.round(Number(n) * 100) / 100}%` : '');
const FREQUENCY: Record<string, string> = { MONTHLY: 'Monthly', QUARTERLY: 'Quarterly', HALF_YEARLY: 'Half-yearly' };
const LAND: Record<string, string> = { OWNED: 'Own land', JOINT: 'Family / joint land', LEASED: 'Leased land', NONE: 'No land' };
const USAGE: Record<string, string> = { AGRICULTURAL: 'Farm work', COMMERCIAL: 'Commercial work', MIXED: 'Farm and commercial' };
const CREDIT: Record<string, string> = { nohit: 'No credit history', failed: 'Report pending', skipped: 'Report pending' };

/** Vehicle tab of a Tractor loan: customer type, land, use, repayment plan and what still needs review. */
export default function TractorLoanDetails({ tractor }: { tractor: Saved }) {
  const a = tractor.applicant || {}, g = tractor.guarantor, p = tractor.purchase, t = tractor.tractor || {}, land = tractor.land, work = tractor.work;
  const fields: [string, string][] = [
    ['Customer Type', tractor.profile?.classification_text || ''], ['Tractor Used For', USAGE[tractor.profile?.usage] || ''],
    ['Applicant Score', a.credit_score ? String(a.credit_score) : CREDIT[a.credit_status] || (a.credit_status ? 'Report received' : '')],
    ['Instalment Plan', FREQUENCY[tractor.repayment?.frequency] || ''],
    ['Tractor', [t.make, t.model].filter(Boolean).join(' ')], ['HP', t.hp ? String(t.hp) : ''], ['Registration', t.registration ? (t.registration === 'commercial' ? 'Commercial' : 'Agricultural') : (tractor.case_type === 'tractor_new' ? 'New, not registered' : '')],
    ['Tractor Value', t.value ? `${inr(t.value)}${t.value_source === 'manual' ? ' (entered by hand)' : t.value_source === 'quotation' ? ' (quotation)' : ''}` : 'Pending'],
    ...(land ? ([['Land', `${LAND[land.ownership] || ''}${land.acres ? `, ${land.acres} acres` : ''}`]] as [string, string][]) : []),
    ...(tractor.income?.annual_agri_income ? ([['Yearly Farm Income', inr(tractor.income.annual_agri_income)]] as [string, string][]) : []),
    ...(tractor.income?.monthly_income ? ([['Monthly Income', inr(tractor.income.monthly_income)]] as [string, string][]) : []),
    ...(work ? ([['Work', work.business_type || ''], ['Use', work.other_use_text || work.use || '']] as [string, string][]) : []),
    ['Loan Asked', inr(tractor.requested_amount)],
    ...(p ? ([['Price', inr(p.deal_amount)], ['Margin Money', `${inr(p.margin_amount)}${p.margin_percent != null ? ` (${pct(p.margin_percent)})` : ''}`], ['Loan to Value', pct(p.required_ltv) || 'Pending']] as [string, string][]) : []),
    ...(tractor.top_up ? ([['Top-up', inr(tractor.top_up.amount)]] as [string, string][]) : []),
    ...(tractor.case_type === 'tractor_bt' ? ([['Running Loan', tractor.linked_loan ? [tractor.linked_loan.subscriber_name, inr(tractor.linked_loan.current_balance)].filter(Boolean).join(', ') : `Not linked: ${tractor.no_loan_reason || ''}`]] as [string, string][]) : []),
    ['Guarantor', g ? [g.name, g.relationship].filter(Boolean).join(', ') : 'None'],
    ...(g ? ([['Guarantor Mobile', g.mobile || ''], ['Guarantor PAN', g.pan || ''], ['Guarantor Income', inr(g.monthly_income)]] as [string, string][]) : []),
    ...(tractor.lender_pending ? ([['Lender', 'Our team to choose']] as [string, string][]) : []),
  ];
  return (
    <Card title="Tractor Loan Details" icon={<Tractor size={16} />} iconBg="bg-[#18744B]/10" iconColor="text-[#18744B]" accent="border-[#18744B]/20">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-4">{fields.map(([label, value]) => <Field key={label} label={label} value={value} />)}</div>
      {tractor.review_reasons?.length > 0 && (
        <div className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
          <p className="font-semibold">To review</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">{tractor.review_reasons.map((r: string) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
    </Card>
  );
}
