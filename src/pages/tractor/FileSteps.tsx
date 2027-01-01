import { Check, FileText, X } from 'lucide-react';
import PartnerCreditReport from '@/components/PartnerCreditReport';
import { LenderLogo, useLenderColor } from '@/components/PartnerLenderCard';
import { acceptFiles } from '@/components/PartnerDocuments';
import {
  CASE_TITLE, FREQUENCIES, IMPLEMENTS, LAND_OWNERSHIP, OWNERSHIP, TRACTOR_LOAN_CASE_LABEL, USAGES, businessType, classification, fullAddress, isAdverse, isAgriAccount, isClosed, isPurchase,
  isTractorAccount, monthlyIncomeOf, profileOf, purchaseMath, rcText, repaymentTrack, reportSummary, requestedAmount, tractorUseOf, type Account, type Payment,
} from '@/lib/tractor/rules';
import type { Lender } from '@/lib/tractor/api';
import { Busy, Card, Facts, Note, lightButton, percent, rupees, smallButton } from './ui';
import { ReportStatus } from './FormSteps';
import type { Tractor } from './useTractorLead';

const WINDOWS = [3, 6, 12, 24];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dpdText = (n: number | null) => (n == null ? 'Not reported' : n === 0 ? 'No delay' : `${n} days`);
const trackText = (accounts: Account[], months: number) => { const t = repaymentTrack(accounts, months); return t.maxDpd == null ? 'Not reported' : `${dpdText(t.maxDpd)} (${t.reported} instalments)`; };

/** One loan's repayment, month by month. Months with no instalment due (quarterly, half-yearly) are simply not reported. */
function Track({ account, linked }: { account: Account; linked: boolean }) {
  const history = [...(account.payment_history || [])].sort((a: Payment, b: Payment) => b.year * 12 + b.month - (a.year * 12 + a.month)).slice(0, 24);
  return (
    <article className={`rounded-[16px] border p-4 ${linked ? 'border-[#01BED9] bg-[#F2FCFD]' : 'border-[#DFE7EF]'}`}>
      <div className="flex flex-wrap items-center gap-2 text-[14px] font-medium">
        {account.subscriber_name || 'Lender not named'}
        {linked && <span className="rounded-full bg-[#DFF6FA] px-2 py-0.5 text-[11px] text-[#126878]">Loan on this tractor</span>}
        <span className="rounded-full bg-[#F1F3F5] px-2 py-0.5 text-[11px] text-[#5B6B7C]">{account.account_status || (isClosed(account) ? 'Closed' : 'Status not reported')}</span>
        {account.repayment_frequency && <span className="rounded-full bg-[#F1F3F5] px-2 py-0.5 text-[11px] text-[#5B6B7C]">{account.repayment_frequency}</span>}
      </div>
      <div className="mt-3"><Facts rows={[['Sanctioned', rupees(account.sanctioned_amount)], ['Balance', rupees(account.current_balance)], ['Instalment', account.emi_amount ? rupees(account.emi_amount) : ''], ['Overdue', rupees(account.amount_overdue)], ['Opened', account.open_date], ['Highest delay, 24 months', trackText([account], 24)]]} /></div>
      {history.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {history.map(h => {
            const late = Number(h.days_past_due) || 0;
            return <span key={`${h.year}-${h.month}`} title={`${MONTHS[h.month - 1]} ${h.year}: ${dpdText(late)}`} className={`rounded-[6px] px-1.5 py-1 text-center text-[10px] leading-tight ${late === 0 ? 'bg-[#DCF5E5] text-[#18744B]' : late < 30 ? 'bg-[#FFF4E5] text-[#8A4B08]' : 'bg-[#FEECEA] text-[#B42318]'}`}>{MONTHS[h.month - 1]}<br />{String(h.year).slice(2)}</span>;
          })}
        </div>
      )}
    </article>
  );
}

// ---------- Screen 4: Credit score ----------

export function CreditStep({ tr }: { tr: Tractor }) {
  const report = tr.report;
  const accounts = report?.accounts || [];
  const linked = accounts.find(a => a.account_number && a.account_number === tr.form.linked_loan);
  const tracks = accounts.filter(a => isTractorAccount(a) || isAgriAccount(a));
  if (linked && !tracks.includes(linked)) tracks.unshift(linked);
  const adverse = accounts.filter(isAdverse);
  return (
    <>
      {report?.status !== 'done' && <ReportStatus tr={tr} />}
      {report?.status === 'done' && (
        <>
          <Card title="What the report says" hint={`${tr.form.applicant.name}${report.score > 0 ? `, score ${report.score}` : ''}`}>
            <div className="space-y-2">{reportSummary(accounts).map(l => <Note key={l.text} tone={l.tone}>{l.text}</Note>)}</div>
          </Card>
          <Card title="Repayment record" hint="Highest delay over every account. Only months with an instalment due are counted.">
            <Facts rows={[...WINDOWS.map(m => [`Last ${m} months`, trackText(accounts, m)] as [string, string]), ['Settled, written off or default', adverse.length ? `${adverse.length} account${adverse.length > 1 ? 's' : ''}` : 'None'], ['Tractor loans', String(accounts.filter(isTractorAccount).length)], ['Farm loans (KCC, crop)', String(accounts.filter(isAgriAccount).length)]]} />
            {adverse.length > 0 && <div className="mt-4 space-y-2">{adverse.map((a, i) => <Note key={i} tone="warn">{a.subscriber_name || 'Lender not named'}: {a.account_status || 'settled'}{a.current_balance ? `, balance ${rupees(a.current_balance)}` : ''}</Note>)}</div>}
          </Card>
          <Card title="Tractor and farm loan track" hint="Month by month, as the bureau reported it. A quarterly or half-yearly loan shows only its due months.">
            {tracks.length ? <div className="grid gap-3 lg:grid-cols-2">{tracks.map((a, i) => <Track key={a.account_number || i} account={a} linked={a === linked} />)}</div> : <p className="text-[14px] text-[#696A67]">No tractor or farm loan in this report.</p>}
          </Card>
          <PartnerCreditReport compact name={tr.form.applicant.name} monthlyIncome={monthlyIncomeOf(tr.form) ?? undefined} fullReport={report.full} creditScore={report.score} selectedLoanId={linked?.account_number || ''} onBack={() => tr.goTo(3)} onNext={tr.next} />
        </>
      )}
      {tr.form.has_guarantor === 'Yes' && (
        <Card title="Guarantor credit report" hint={tr.form.guarantor.name}>
          {tr.guarantorReport?.status === 'done' ? (
            <div className="space-y-3">
              <Facts rows={[['Score', tr.guarantorReport.score > 0 ? String(tr.guarantorReport.score) : 'Report received'], ['Settled, written off or default', String((tr.guarantorReport.accounts || []).filter(isAdverse).length || 'None')], ['Tractor loans', String((tr.guarantorReport.accounts || []).filter(isTractorAccount).length)]]} />
              <div className="space-y-2">{reportSummary(tr.guarantorReport.accounts || []).map(l => <Note key={l.text} tone={l.tone}>{l.text}</Note>)}</div>
            </div>
          ) : tr.guarantorReport ? <ReportStatus tr={tr} w="guarantor" /> : <Note tone="info">Not taken yet. It is taken on step 1, with the guarantor&rsquo;s OTP.</Note>}
        </Card>
      )}
      <Card title="What our team will check" hint={tr.review.length ? 'Nothing here stops you. Go on to the lenders.' : undefined}>
        <div className="space-y-2">{tr.review.length ? tr.review.map(r => <Note key={r} tone="info">{r}</Note>) : <Note tone="ok">The credit report, tractor and value are in place.</Note>}</div>
      </Card>
    </>
  );
}

// ---------- Screen 5: Lender recommendation ----------

function LenderCard({ lender, nearest, selected, onSelect }: { lender: Lender; nearest: boolean; selected: boolean; onSelect: () => void }) {
  const color = useLenderColor(lender.bank_name, lender.logo_url) || '#01BED9';
  const branch = lender.branches?.find(b => b.is_serviceable) || lender.branches?.[0];
  return (
    <button type="button" aria-pressed={selected} onClick={onSelect} style={{ background: `linear-gradient(180deg, ${color}14, ${color}08)`, borderColor: selected ? undefined : `${color}40`, borderTop: selected ? undefined : `4px solid ${color}` }} className={`flex flex-col rounded-[20px] border p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#01BED9] ${selected ? 'border-2 border-[#01BED9]' : ''}`}>
      <span className="flex w-full items-center gap-3">
        <span className="flex h-11 w-[64px] shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-white bg-white text-sm font-semibold" style={{ color }}><LenderLogo name={lender.bank_name} logoUrl={lender.logo_url} className="h-full w-full object-contain p-1.5" fallbackClassName="" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-medium text-[#191816]">{lender.bank_name}</span>
          <span className="mt-1 inline-block rounded-full bg-[#FFF1DB] px-2.5 py-0.5 text-[11px] font-medium text-[#8A4B08]">Manual review</span>{nearest && <span className="ml-1.5 mt-1 inline-block rounded-full bg-[#DCF5E5] px-2.5 py-0.5 text-[11px] font-medium text-[#18744B]">Nearest</span>}
        </span>
        <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-[#01BED9] bg-[#01BED9] text-white' : 'border-[#B9C8D6] bg-white'}`}>{selected && <Check size={14} strokeWidth={3} />}</span>
      </span>
      <span className="mt-3 block text-[13px] text-[#5B6B7C]">{branch?.branch_name ? `${branch.branch_name}${branch.distance != null ? `, ${branch.distance} km away` : ''}` : 'Branch not named'}</span>
      <span className="mt-1 block text-[13px] text-[#5B6B7C]">Amount, rate, tenure and instalment plan: after the lender checks the file</span>
    </button>
  );
}

export function LenderStep({ tr }: { tr: Tractor }) {
  const { lenders, form } = tr;
  const all = lenders.data || [];
  const other = all.filter(l => l.is_serviceable === false);
  const asked = requestedAmount(form);
  const math = isPurchase(form) ? purchaseMath(form, tr.valuation.value) : null;
  const plan = FREQUENCIES.find(f => f.value === form.frequency);
  return (
    <>
      <Card title="What the customer needs">
        <Facts rows={[['Loan asked', asked ? rupees(asked) : 'Not given'], ['Tractor value', tr.valuation.value ? rupees(tr.valuation.value) : 'Pending'], ['Instalment plan asked', plan?.label], ...(math ? [['Margin', `${rupees(math.margin)} (${percent(math.marginPct)})`], ['Loan to tractor value', math.ltv == null ? 'Pending' : percent(math.ltv)]] as [string, string][] : [])]} />
      </Card>
      <Note tone="info">Choose one lender. The nearest is first. Nothing is approved yet: do not promise an amount, a rate or an instalment plan.</Note>
      {tr.staleLender && <Note tone="warn">The details changed after a lender was chosen. Please choose again.</Note>}
      {lenders.isFetching && <Busy>Finding lenders near the customer...</Busy>}
      {lenders.isError && !lenders.isFetching && <Note tone="stop" action={<button type="button" className={smallButton} onClick={() => lenders.refetch()}>Try again</button>}>{(lenders.error as Error).message}</Note>}
      {!lenders.isFetching && tr.noLenderHere && (
        <Card title="No lender set up for Tractor Loan here" hint="Tractor Loan is new. Lenders are being added.">
          <div className="space-y-3">
            <Note tone="warn">No lender has Tractor Loan set up for this address yet. You can still send the application: it goes to your Loan Operations person, who chooses the lender. Tell your manager so the admin can set up Tractor Loan for lenders.</Note>
            <label className="flex cursor-pointer items-start gap-3 rounded-[16px] border border-[#DFE7EF] p-4 text-[14px]">
              <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[#01BED9]" checked={tr.lenderPending} onChange={e => tr.chooseLenderPending(e.target.checked)} />
              <span><b className="font-medium">Send to Loan Operations</b><span className="mt-0.5 block text-[13px] text-[#5B6B7C]">Your Loan Operations person chooses the lender for this customer.</span></span>
            </label>
            {tr.errors.lender && <p data-tr-error className="text-[12px] font-medium text-[#B42318]">{tr.errors.lender}</p>}
          </div>
        </Card>
      )}
      {tr.serviceable.length > 0 && <div className="grid gap-3 md:grid-cols-2">{tr.serviceable.map((l, i) => <LenderCard key={l.bank_id} nearest={i === 0 && tr.serviceable.length > 1} lender={l} selected={String(tr.lender?.bank_id) === String(l.bank_id)} onSelect={() => tr.pickLender(l)} />)}</div>}
      {other.length > 0 && (
        <details className="rounded-[20px] border border-[#DFE7EF] bg-white p-4">
          <summary className="cursor-pointer text-[14px] font-medium">Not serving this address ({other.length})</summary>
          <ul className="mt-3 space-y-2 text-[13px]">{other.map(l => <li key={l.bank_id}><b className="font-medium">{l.bank_name}</b><span className="text-[#696A67]"> {(l.ineligible_reasons || []).join(' ')}</span></li>)}</ul>
        </details>
      )}
    </>
  );
}

// ---------- Screen 6: Documents ----------

export function DocumentStep({ tr }: { tr: Tractor }) {
  const sections = ['Customer', 'Guarantor', 'Tractor', 'Land and income'] as const;
  const need = tr.documents.filter(d => d.required), have = need.filter(d => tr.files[d.type]?.length || tr.savedDocs.includes(d.type)).length;
  return (
    <>
      <Note tone={have === need.length ? 'ok' : 'info'}>{have} of {need.length} required files added. Take clear photos: all four corners visible, no shine. Finish this and submit in one go, because files are not kept in a saved draft.</Note>
      {sections.filter(s => tr.documents.some(d => d.section === s)).map(section => (
        <Card key={section} title={section === 'Land and income' ? 'Land and income papers, if the customer has them' : section}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tr.documents.filter(d => d.section === section).map(d => {
              const files = tr.files[d.type] || [];
              const saved = !files.length && tr.savedDocs.includes(d.type);
              const missing = !!tr.errors[`doc.${d.type}`] && !files.length;
              return (
                <div key={d.type} className={`rounded-[18px] border p-4 ${missing ? 'border-[#D92D20]' : files.length ? 'border-[#A6DDBB] bg-[#F6FCF8]' : 'border-[#DFE7EF]'}`}>
                  <div className="flex items-center justify-between gap-2"><h3 className="text-[14px] font-medium">{d.label}</h3>{!d.required && <span className="text-[11px] text-[#8A8B88]">Optional</span>}</div>
                  {d.help && <p className="mt-0.5 text-[12px] text-[#696A67]">{d.help}</p>}
                  {files.map((f, i) => (
                    <p key={i} className="mt-2 flex items-center gap-2 text-[12px] text-[#5B6B7C]"><FileText size={14} className="shrink-0" /><span className="min-w-0 flex-1 truncate">{f.name}</span><button type="button" aria-label={`Remove ${f.name}`} className="rounded-full p-1.5 hover:bg-black/5" onClick={() => tr.setFiles(d.type, files.filter((_, j) => j !== i))}><X size={14} /></button></p>
                  ))}
                  <label className={`${lightButton} mt-3 w-full cursor-pointer focus-within:ring-2 focus-within:ring-[#01BED9]`}>
                    {files.length ? 'Add another file' : 'Photo or file'}
                    <input type="file" multiple accept="image/*,application/pdf" className="sr-only" aria-label={`${section} ${d.label}`} onChange={e => { const picked = acceptFiles(Array.from(e.target.files || [])); e.target.value = ''; if (picked.length) tr.setFiles(d.type, [...files, ...picked]); }} />
                  </label>
                  {saved && <p className="mt-1.5 text-[12px] text-[#18744B]">Already on the earlier application</p>}
                  {missing && <p data-tr-error className="mt-1.5 text-[12px] font-medium text-[#B42318]">Required</p>}
                </div>
              );
            })}
          </div>
        </Card>
      ))}
    </>
  );
}

// ---------- Screen 7: Review ----------

export function ReviewStep({ tr }: { tr: Tractor }) {
  const { form, caseType } = tr;
  const profile = profileOf(form.profile);
  const math = isPurchase(form) ? purchaseMath(form, tr.valuation.value) : null;
  const use = tractorUseOf(form.business_type_id, form.use_id);
  const asked = requestedAmount(form);
  const edit = (step: number) => <button type="button" className={lightButton} onClick={() => tr.goTo(step)}>Edit</button>;
  const score = tr.report?.status === 'done' ? (tr.report.score > 0 ? String(tr.report.score) : 'Report received') : tr.report?.status === 'nohit' ? 'No credit history' : 'Report pending';
  const land = LAND_OWNERSHIP.find(l => l.value === form.land_ownership)?.label;
  return (
    <>
      {tr.review.length > 0 && <Card title="What our team will check" hint="You can submit. These points go with the application."><div className="space-y-2">{tr.review.map(r => <Note key={r} tone="info">{r}</Note>)}</div></Card>}
      <Card title="Loan" action={edit(1)}><Facts rows={[['Loan type', caseType ? CASE_TITLE[caseType] : ''], ['Top-up', form.top_up === 'Yes' ? rupees(Number(form.top_up_amount)) || 'Yes' : form.running_loan === 'Yes' ? 'No' : ''], ['Ownership', OWNERSHIP.find(o => o.value === form.ownership)?.label], ['Work', profile?.label], ['Used for', USAGES.find(u => u.value === form.usage)?.label], ['Customer type', classification(form).text]]} /></Card>
      <Card title="Customer" action={edit(1)}>
        <Facts rows={[['Name', form.applicant.name], ['Mobile', form.applicant.mobile], ['PAN', form.applicant.pan], ['Date of birth', form.applicant.dob], ['Residence', form.applicant.residence], ['Email', form.applicant.email], ['Credit score', score]]} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#E9E9E6] pt-3 text-[14px]"><span className="min-w-0 flex-1 basis-[200px]">{fullAddress(form.applicant)}</span><button type="button" className={lightButton} onClick={() => tr.goTo(2)}>Edit address</button></div>
      </Card>
      {form.has_guarantor === 'Yes' && (
        <Card title="Guarantor" action={edit(1)}>
          <Facts rows={[['Name', form.guarantor.name], ['Mobile', form.guarantor.mobile], ['PAN', form.guarantor.pan], ['Relationship', form.guarantor.relationship], ['Residence', form.guarantor.residence], ['Work', form.guarantor.occupation], ['Monthly income', rupees(Number(form.guarantor.monthly_income))]]} />
          <p className="mt-3 border-t border-[#E9E9E6] pt-3 text-[14px]">{fullAddress(form.guarantor)}</p>
        </Card>
      )}
      <Card title="Tractor" action={edit(2)}><Facts rows={[['Number', form.vehicle_number || 'New, not registered yet'], ['Make', tr.make], ['Model', tr.model], ['HP', form.hp], ['Owner on RC', rcText(tr.rc?.data, 'owner_name')], ['Engine hours', form.engine_hours], ['Implements', form.implements.filter(i => IMPLEMENTS.includes(i)).join(', ')], ['Tractor value', tr.valuation.value ? `${rupees(tr.valuation.value)}${tr.valuation.source === 'manual' ? ' (entered by hand)' : tr.valuation.source === 'quotation' ? ' (quotation)' : ''}` : 'Pending']]} /></Card>
      <Card title="Work, land and repayment" action={edit(3)}><Facts rows={[
        ...(land ? [['Land', form.land_acres ? `${land}, ${form.land_acres} acres${form.irrigated ? `, ${form.irrigated === 'No' ? 'rain-fed' : form.irrigated === 'Yes' ? 'irrigated' : 'partly irrigated'}` : ''}` : land]] as [string, string][] : []),
        ...(form.annual_agri_income ? [['Yearly farm income', rupees(Number(form.annual_agri_income))]] as [string, string][] : []),
        ...(form.monthly_income ? [['Monthly income', rupees(Number(form.monthly_income))]] as [string, string][] : []),
        ...(businessType(form.business_type_id) ? [['Work the tractor does', businessType(form.business_type_id)?.label], ['Use', form.other_use_text || use?.label || '']] as [string, string][] : []),
        ...(form.experience_years ? [['Years in this work', form.experience_years]] as [string, string][] : []),
        ['Instalment plan', FREQUENCIES.find(f => f.value === form.frequency)?.label], ['Main bank', form.primary_bank], ['ITR', form.itr_available === 'Yes' ? `Yes, ${rupees(Number(form.itr_income))} a year` : 'No'],
      ]} /></Card>
      {math && <Card title="Price and margin" action={edit(3)}><Facts rows={[['Price', rupees(math.deal)], ['Margin money', `${rupees(math.margin)} (${percent(math.marginPct)})`], ['Loan needed', rupees(math.loan)], ['Funding', percent(math.fundingPct)], ['Loan to tractor value', math.ltv == null ? 'Pending' : percent(math.ltv)]]} /></Card>}
      <Card title="Lender" action={edit(5)}><Facts rows={[['Lender', tr.lender?.bank_name || (tr.lenderPending ? 'Loan Operations choose' : '')], ['Branch', tr.lender?.branchName || (tr.lenderPending ? 'Loan Operations choose' : '')], ['Loan asked', asked ? rupees(asked) : 'Not given'], ['Status', 'Manual review']]} /></Card>
      <Card title="Documents" action={edit(6)}><ul className="space-y-1.5 text-[14px]">{tr.documents.filter(d => tr.files[d.type]?.length).map(d => <li key={d.type} className="flex items-center gap-2"><Check size={15} className="text-[#18744B]" />{d.section}: {d.label} ({tr.files[d.type].length})</li>)}</ul></Card>
      <p className="px-1 text-[12px] text-[#696A67]">{caseType && TRACTOR_LOAN_CASE_LABEL[caseType]}</p>
    </>
  );
}
