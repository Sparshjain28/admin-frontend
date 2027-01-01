import { Truck } from 'lucide-react';
import { Card, Field } from './shared';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- stage_data.cv as saved by Add Lead (useCvLead cvDetails)
type Saved = any;
const inr = (n: unknown) => (n != null && n !== '' && !isNaN(Number(n)) ? `₹${Math.round(Number(n)).toLocaleString('en-IN')}` : '');
const pct = (n: unknown) => (n != null && !isNaN(Number(n)) ? `${Math.round(Number(n) * 100) / 100}%` : '');
const CREDIT: Record<string, string> = { nohit: 'No credit history', failed: 'Report pending', skipped: 'Report pending', not_taken: 'Not taken' };

/** Vehicle tab of a Commercial Vehicle loan: guarantor, profile, use, deal and what still needs review. */
export default function CvLoanDetails({ cv }: { cv: Saved }) {
  const g = cv.guarantor || {}, a = cv.applicant || {}, p = cv.purchase, v = cv.vehicle || {};
  const score = (x: Saved): string => (x.credit_score ? String(x.credit_score) : '') || CREDIT[x.credit_status] || (x.credit_status ? 'Report received' : '');
  const fields: [string, string][] = [
    ['Customer Profile', cv.profile?.label || ''], ['CVs Owned', cv.profile?.fleet_count ? `${cv.profile.fleet_count} (${(cv.profile.fleet_categories || []).join(', ')})` : ''],
    ['Applicant Residence', a.residence || ''], ['Applicant Score', score(a)],
    ['Guarantor', [g.name, g.relationship].filter(Boolean).join(', ')], ['Guarantor Mobile', g.mobile || ''], ['Guarantor PAN', g.pan || ''], ['Guarantor Score', score(g)],
    ['Guarantor Residence', g.residence || ''], ['Guarantor Address', g.address || ''], ['Guarantor Profession', g.occupation || ''], ['Guarantor Monthly Income', inr(g.monthly_income)],
    ['Business Type', cv.usage?.business_type || ''], [cv.usage?.usage_heading || 'Vehicle Usage', cv.usage?.other_usage_text || cv.usage?.usage || ''],
    ['Vehicle Value', v.value ? `${inr(v.value)}${v.value_source === 'manual' ? ' (entered by hand)' : ''}` : 'Pending'], ['Loan Asked', inr(cv.requested_amount)],
    ...(p ? ([['Deal Amount', inr(p.deal_amount)], ['Margin Money', `${inr(p.margin_amount)} (${pct(p.margin_percent)})`], ['Loan to Value', pct(p.required_ltv) || 'Pending']] as [string, string][]) : []),
    ...(cv.driving_licence ? ([['Driving Licence', cv.driving_licence.dl_number ? `${cv.driving_licence.dl_number}${cv.driving_licence.verified ? ` (${(cv.driving_licence.vehicle_classes || []).join(', ')})` : ' (not verified)'}` : 'Not given'], ['Licence Valid Till', cv.driving_licence.transport_valid_upto || cv.driving_licence.valid_upto || '']] as [string, string][]) : []),
    ...(cv.case_type === 'cv_refinance' && v.financed ? ([['Running Loan', cv.linked_loan ? [cv.linked_loan.subscriber_name, inr(cv.linked_loan.current_balance)].filter(Boolean).join(', ') : `Not linked: ${cv.no_loan_reason || ''}`]] as [string, string][]) : []),
  ];
  return (
    <Card title="Commercial Vehicle Details" icon={<Truck size={16} />} iconBg="bg-[#0024A2]/10" iconColor="text-[#0024A2]" accent="border-[#0024A2]/20">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-4">{fields.map(([label, value]) => <Field key={label} label={label} value={value} />)}</div>
      {cv.review_reasons?.length > 0 && (
        <div className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
          <p className="font-semibold">To review</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">{cv.review_reasons.map((r: string) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
    </Card>
  );
}
