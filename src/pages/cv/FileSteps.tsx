import { useState } from 'react';
import { Check, FileText, X } from 'lucide-react';
import PartnerCreditReport from '@/components/PartnerCreditReport';
import { LenderLogo, useLenderColor } from '@/components/PartnerLenderCard';
import { acceptFiles } from '@/components/PartnerDocuments';
import {
  CV_CASE_TYPES, CV_LOAN_CASE_LABEL, OWNERSHIP_STAGES, USAGE_MODES, businessType, cvProfile, fullAddress, isAdverse, isClosed, isCvAccount, maxDpd, monthlyIncomeOf, purchaseMath, questionLabel, reportSummary,
  QUESTIONS, rcText, requestedAmount, usageLabelFor, usageOf, type Account, type Payment,
} from '@/lib/cv/rules';
import type { Lender, Who } from '@/lib/cv/api';
import { Busy, Card, Facts, Note, lightButton, percent, rupees, smallButton } from './ui';
import { ReportStatus, who } from './FormSteps';
import type { Cv } from './useCvLead';

const WINDOWS = [3, 6, 12, 24];
const dpdText = (n: number | null) => (n == null ? 'Not reported' : n === 0 ? 'No delay' : `${n} days`);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function Track({ account, linked }: { account: Account; linked: boolean }) {
  const history = [...(account.payment_history || [])].sort((a: Payment, b: Payment) => b.year * 12 + b.month - (a.year * 12 + a.month)).slice(0, 24);
  return (
    <article className={`rounded-[16px] border p-4 ${linked ? 'border-[#01BED9] bg-[#F2FCFD]' : 'border-[#DFE7EF]'}`}>
      <div className="flex flex-wrap items-center gap-2 text-[14px] font-medium">
        {account.subscriber_name || 'Lender not named'}
        {linked && <span className="rounded-full bg-[#DFF6FA] px-2 py-0.5 text-[11px] text-[#126878]">Loan on this vehicle</span>}
        <span className="rounded-full bg-[#F1F3F5] px-2 py-0.5 text-[11px] text-[#5B6B7C]">{account.account_status || (isClosed(account) ? 'Closed' : 'Status not reported')}</span>
      </div>
      <div className="mt-3"><Facts rows={[['Sanctioned', rupees(account.sanctioned_amount)], ['Balance', rupees(account.current_balance)], ['EMI', account.emi_amount ? rupees(account.emi_amount) : ''], ['Overdue', rupees(account.amount_overdue)], ['Opened', account.open_date], ['Highest delay, 24 months', dpdText(maxDpd([account], 24))]]} /></div>
      {history.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {history.map(h => {
            const late = Number(h.days_past_due) || 0;
            return <span key={`${h.year}-${h.month}`} title={`${MONTHS[h.month - 1]} ${h.year}: ${dpdText(late)}`} className={`rounded-[6px] px-1.5 py-1 text-center text-[10px] leading-tight ${late === 0 ? 'bg-[#DCF5E5] text-[#18744B]' : late < 30 ? 'bg-[#FFF4E5] text-[#8A4B08]' : 'bg-[#FEECEA] text-[#B42318]'}`}>{MONTHS[h.month - 1]} {String(h.year).slice(2)}<br /><b>{late}</b></span>;
          })}
        </div>
      )}
    </article>
  );
}

export function CreditStep({ cv }: { cv: Cv }) {
  const [tab, setTab] = useState<Who>('applicant');
  const report = cv.report(tab);
  const accounts = report?.accounts || [];
  const tracks = accounts.filter(isCvAccount);
  const linked = tab === 'applicant' ? accounts.find(a => a.account_number && a.account_number === cv.form.linked_loan) : undefined;
  if (linked && !tracks.includes(linked)) tracks.unshift(linked);
  const adverse = accounts.filter(isAdverse);
  const person = cv.form[tab];
  const label = who(tab);
  const state = (w: Who) => { const r = cv.report(w); return !r || r.status === 'failed' || r.status === 'skipped' ? 'Pending' : r.status === 'nohit' ? 'No history' : r.score > 0 ? String(r.score) : 'Received'; };
  return (
    <>
      {/* Both reports: the customer's and the guarantor's, each taken on that person's own consent. */}
      {<div role="tablist" aria-label="Credit reports" className="grid grid-cols-2 gap-2 rounded-[20px] border border-[#DFE7EF] bg-white p-1.5">
        {(['applicant', 'guarantor'] as const).map(w => (
          <button key={w} type="button" role="tab" aria-selected={tab === w} onClick={() => setTab(w)} className={`min-w-0 rounded-[15px] px-4 py-2.5 text-left ${tab === w ? 'bg-[#161514] text-white' : 'text-[#191816] hover:bg-[#F4F8FD]'}`}>
            <span className="block text-[14px] font-medium">{who(w)} · {state(w)}</span>
            <span className={`block truncate text-[12px] ${tab === w ? 'text-white/70' : 'text-[#696A67]'}`}>{cv.form[w].name}</span>
          </button>
        ))}
      </div>}
      {report?.status !== 'done' && <ReportStatus cv={cv} w={tab} />}
      {report?.status === 'done' && (
        <>
          <Card title={`What the report says`} hint={`${person.name}${report.score > 0 ? `, score ${report.score}` : ''}`}>
            <div className="space-y-2">{reportSummary(accounts).map(l => <Note key={l.text} tone={l.tone}>{l.text}</Note>)}</div>
          </Card>
          <Card title={`${label} repayment`} hint="Highest delay in days, over every account in the report">
            <Facts rows={[...WINDOWS.map(m => [`Last ${m} months`, dpdText(maxDpd(accounts, m))] as [string, string]), ['Settled, written off or default', adverse.length ? `${adverse.length} account${adverse.length > 1 ? 's' : ''}` : 'None'], ['Vehicle loans (CV)', String(accounts.filter(isCvAccount).length)]]} />
            {adverse.length > 0 && <div className="mt-4 space-y-2">{adverse.map((a, i) => <Note key={i} tone="warn">{a.subscriber_name || 'Lender not named'}: {a.account_status || 'settled'}{a.current_balance ? `, balance ${rupees(a.current_balance)}` : ''}</Note>)}</div>}
          </Card>
          <Card title="Commercial vehicle loan track" hint="Month by month. A delay is what the bureau reported; it does not show cheque bounces.">
            {tracks.length ? <div className="grid gap-3 lg:grid-cols-2">{tracks.map((a, i) => <Track key={a.account_number || i} account={a} linked={a === linked} />)}</div> : <p className="text-[14px] text-[#696A67]">No commercial vehicle loan in this report.</p>}
          </Card>
          {/* compact: the page keeps its own step buttons. */}
          <PartnerCreditReport key={tab} compact name={person.name} monthlyIncome={tab === 'applicant' ? monthlyIncomeOf(cv.form) : Number(cv.form.guarantor.monthly_income) || undefined} fullReport={report.full} creditScore={report.score} selectedLoanId={linked?.account_number || ''} onBack={() => cv.goTo(3)} onNext={cv.next} />
        </>
      )}
      <Card title="What our team will check" hint={cv.review.length ? 'Nothing here stops you. Go on to the lenders.' : undefined}>
        <div className="space-y-2">{cv.review.length ? cv.review.map(r => <Note key={r} tone="info">{r}</Note>) : <Note tone="ok">The credit report, vehicle and value are in place.</Note>}</div>
      </Card>
    </>
  );
}

function LenderCard({ lender, nearest, selected, onSelect }: { lender: Lender; nearest: boolean; selected: boolean; onSelect: () => void }) {
  const color = useLenderColor(lender.bank_name, lender.logo_url) || '#01BED9';
  const branch = lender.branches?.find(b => b.is_serviceable) || lender.branches?.[0];
  return (
    <button type="button" aria-pressed={selected} onClick={onSelect} style={{ background: `linear-gradient(180deg, ${color}14, ${color}08)`, borderColor: selected ? undefined : `${color}40`, borderTop: selected ? undefined : `4px solid ${color}` }} className={`flex flex-col rounded-[20px] border p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#01BED9] ${selected ? 'border-[#01BED9] ring-2 ring-[#01BED9]/40' : 'hover:shadow-md'}`}>
      <span className="flex w-full items-center gap-3">
        <span className="flex h-11 w-[64px] shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-white bg-white text-sm font-semibold" style={{ color }}><LenderLogo name={lender.bank_name} logoUrl={lender.logo_url} className="h-full w-full object-contain p-1.5" fallbackClassName="" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-medium text-[#191816]">{lender.bank_name}</span>
          <span className="mt-1 inline-block rounded-full bg-[#FFF1DB] px-2.5 py-0.5 text-[11px] font-medium text-[#8A4B08]">Manual review</span>{nearest && <span className="ml-1.5 mt-1 inline-block rounded-full bg-[#DCF5E5] px-2.5 py-0.5 text-[11px] font-medium text-[#18744B]">Nearest</span>}
        </span>
        <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-[#01BED9] bg-[#01BED9] text-white' : 'border-[#B9C8D6] bg-white'}`}>{selected && <Check size={14} strokeWidth={3} />}</span>
      </span>
      <span className="mt-3 block text-[13px] text-[#5B6B7C]">{branch?.branch_name ? `${branch.branch_name}${branch.distance != null ? `, ${branch.distance} km away` : ''}` : 'Branch not named'}</span>
      <span className="mt-1 block text-[13px] text-[#5B6B7C]">Amount, rate and tenure: after the lender checks the file</span>
    </button>
  );
}

export function LenderStep({ cv }: { cv: Cv }) {
  const { lenders, form } = cv;
  const all = lenders.data || [];
  const open = all.filter(l => l.is_serviceable), other = all.filter(l => !l.is_serviceable);
  const asked = requestedAmount(form);
  const math = purchaseMath(form, cv.valuation.value);
  return (
    <>
      <Card title="What the customer needs">
        <Facts rows={[['Loan asked', asked ? rupees(asked) : 'Not given'], ['Vehicle value', cv.valuation.value ? rupees(cv.valuation.value) : 'Pending'], ...(math ? [['Margin', `${rupees(math.margin)} (${percent(math.marginPct)})`], ['Loan to vehicle value', math.ltv == null ? 'Pending' : percent(math.ltv)]] as [string, string][] : [])]} />
      </Card>
      <Note tone="info">Choose one lender. The nearest is first. If the customer already has a good record with one of them, choose that one. Nothing is approved yet: do not promise an amount or a rate.</Note>
      {cv.staleLender && <Note tone="warn">The details changed after a lender was chosen. Please choose again.</Note>}
      {lenders.isFetching && <Busy>Finding lenders near the customer...</Busy>}
      {lenders.isError && !lenders.isFetching && <Note tone="stop" action={<button type="button" className={smallButton} onClick={() => lenders.refetch()}>Try again</button>}>{(lenders.error as Error).message} If it fails again, <button type="button" className="underline" onClick={() => cv.goTo(2)}>check the customer&rsquo;s address</button>.</Note>}
      {!lenders.isFetching && cv.noLenderHere && (
        <Card title="No lender set up for Commercial Vehicle Loan here" hint="Commercial Vehicle Loan is new. Lenders are being added.">
          <div className="space-y-3">
            <Note tone="warn">No lender has Commercial Vehicle Loan set up for this address yet. You can still send the application: it goes to your Loan Operations person, who chooses the lender. Tell your manager so the admin can set up Commercial Vehicle Loan for lenders.</Note>
            <label className="flex cursor-pointer items-start gap-3 rounded-[16px] border border-[#DFE7EF] p-4 text-[14px]">
              <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[#01BED9]" checked={cv.lenderPending} onChange={e => cv.chooseLenderPending(e.target.checked)} />
              <span><b className="font-medium">Send to Loan Operations</b><span className="mt-0.5 block text-[13px] text-[#5B6B7C]">Your Loan Operations person chooses the lender for this customer.</span></span>
            </label>
            {cv.errors.lender && <p data-cv-error className="text-[12px] font-medium text-[#B42318]">{cv.errors.lender}</p>}
          </div>
        </Card>
      )}
      {open.length > 0 && <div className="grid gap-3 md:grid-cols-2">{open.map((l, i) => <LenderCard key={l.bank_id} nearest={i === 0 && open.length > 1} lender={l} selected={String(cv.lender?.bank_id) === String(l.bank_id)} onSelect={() => cv.pickLender(l)} />)}</div>}
      {other.length > 0 && (
        <details className="rounded-[20px] border border-[#DFE7EF] bg-white p-4">
          <summary className="cursor-pointer text-[14px] font-medium">Not serving this address ({other.length})</summary>
          <ul className="mt-3 space-y-2 text-[13px]">{other.map(l => <li key={l.bank_id}><b className="font-medium">{l.bank_name}</b><span className="text-[#696A67]"> {(l.ineligible_reasons || []).join(' ')}</span></li>)}</ul>
        </details>
      )}
    </>
  );
}

export function DocumentStep({ cv }: { cv: Cv }) {
  const sections = ['Applicant', 'Guarantor', 'Vehicle', 'Additional'] as const;
  const need = cv.documents.filter(d => d.required), have = need.filter(d => cv.files[d.type]?.length || cv.savedDocs.includes(d.type)).length;
  return (
    <>
      <Note tone={have === need.length ? 'ok' : 'info'}>{have} of {need.length} required files added. Take clear photos: all four corners visible, no shine. Finish this and submit in one go, because files are not kept in a saved draft.</Note>
      {sections.map(section => (
        <Card key={section} title={section === 'Applicant' ? 'Customer' : section === 'Additional' ? 'Other papers, if the customer has them' : section}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cv.documents.filter(d => d.section === section).map(d => {
              const files = cv.files[d.type] || [];
              const saved = !files.length && cv.savedDocs.includes(d.type);
              const missing = !!cv.errors[`doc.${d.type}`] && !files.length;
              return (
                <div key={d.key} className={`rounded-[18px] border p-4 ${missing ? 'border-[#D92D20]' : files.length ? 'border-[#A6DDBB] bg-[#F6FCF8]' : 'border-[#DFE7EF]'}`}>
                  <div className="flex items-center justify-between gap-2"><h3 className="text-[14px] font-medium">{d.label}</h3>{!d.required && <span className="text-[11px] text-[#8A8B88]">Optional</span>}</div>
                  {d.help && <p className="mt-0.5 text-[12px] text-[#696A67]">{d.help}</p>}
                  {files.map((f, i) => (
                    <p key={i} className="mt-2 flex items-center gap-2 text-[12px] text-[#5B6B7C]"><FileText size={14} className="shrink-0" /><span className="min-w-0 flex-1 truncate">{f.name}</span><button type="button" aria-label={`Remove ${f.name}`} className="rounded-full p-1.5 hover:bg-black/5" onClick={() => cv.setFiles(d.type, files.filter((_, n) => n !== i))}><X size={14} /></button></p>
                  ))}
                  <label className={`${lightButton} mt-3 w-full cursor-pointer focus-within:ring-2 focus-within:ring-[#01BED9]`}>
                    {files.length ? 'Add another file' : 'Photo or file'}
                    <input type="file" multiple accept="image/*,application/pdf" className="sr-only" aria-label={`${section} ${d.label}`} onChange={e => { const picked = acceptFiles(Array.from(e.target.files || [])); e.target.value = ''; if (picked.length) cv.setFiles(d.type, [...files, ...picked]); }} />
                  </label>
                  {saved && <p className="mt-1.5 text-[12px] text-[#18744B]">Already on the earlier application</p>}
                  {missing && <p data-cv-error className="mt-1.5 text-[12px] font-medium text-[#B42318]">Required</p>}
                </div>
              );
            })}
          </div>
        </Card>
      ))}
    </>
  );
}

export function ReviewStep({ cv }: { cv: Cv }) {
  const { form } = cv;
  const profile = cvProfile(form.sub_profile);
  const math = purchaseMath(form, cv.valuation.value);
  const edit = (step: number) => <button type="button" className={lightButton} onClick={() => cv.goTo(step)}>Edit</button>;
  const score = (w: Who) => { const r = cv.report(w); return r?.status === 'done' ? (r.score > 0 ? String(r.score) : 'Report received') : r?.status === 'nohit' ? 'No credit history' : 'Report pending'; };
  const usage = usageOf(form.business_type_id, form.usage_id);
  const asked = requestedAmount(form);
  return (
    <>
      {cv.review.length > 0 && <Card title="What our team will check" hint="You can submit. These points go with the application."><div className="space-y-2">{cv.review.map(r => <Note key={r} tone="info">{r}</Note>)}</div></Card>}
      <Card title="Loan" action={edit(1)}><Facts rows={[['Case type', CV_CASE_TYPES.find(c => c.value === form.case_type)?.label], ['Ownership', OWNERSHIP_STAGES.find(s => s.value === form.ownership_stage)?.label], ['Profile', profile?.label], ...(form.fleet_count ? [['Vehicles owned', `${form.fleet_count} (${form.fleet_categories.join(', ')})`]] as [string, string][] : [])]} /></Card>
      {(['applicant', 'guarantor'] as const).map(w => (
        <Card key={w} title={who(w)} action={edit(1)}>
          <Facts rows={[['Name', form[w].name], ['Mobile', form[w].mobile], ['PAN', form[w].pan], ['Date of birth', form[w].dob], ...(w === 'guarantor' ? [['Relationship', form.guarantor.relationship], ['Profession', form.guarantor.occupation], ['Monthly income', rupees(Number(form.guarantor.monthly_income))]] as [string, string][] : []), ['Residence', form[w].residence], ['Email', form[w].email], ['Credit score', score(w)]]} />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#E9E9E6] pt-3 text-[14px]"><span className="min-w-0 flex-1 basis-[200px]">{fullAddress(form[w])}</span><button type="button" className={lightButton} onClick={() => cv.goTo(2)}>Edit address</button></div>
        </Card>
      ))}
      <Card title="Vehicle" action={edit(2)}><Facts rows={[['Number', form.vehicle_number], ['Make', rcText(cv.rc?.data, 'maker_description', 'maker_name')], ['Model', rcText(cv.rc?.data, 'maker_model', 'model_name')], ['Owner on RC', rcText(cv.rc?.data, 'owner_name')], ['Kilometres', Number(form.kilometers).toLocaleString('en-IN')], ['Vehicle value', cv.valuation.value ? `${rupees(cv.valuation.value)}${cv.valuation.source === 'manual' ? ' (entered by hand)' : ''}` : 'Pending'], ...(form.case_type === 'cv_refinance' && cv.financed ? [['Running loan', cv.candidates.find(c => c.account.account_number === form.linked_loan)?.account.subscriber_name || `Not linked: ${form.no_loan_reason}`]] as [string, string][] : [])]} /></Card>
      <Card title="Income and use" action={edit(3)}><Facts rows={[
        ...(profile?.questions || []).map(q => [questionLabel(q, profile), QUESTIONS[q].kind === 'money' ? rupees(Number(form.answers[q])) : form.answers[q]] as [string, string]),
        ['Main bank', form.primary_bank], ['ITR', form.itr_available === 'Yes' ? `Yes, ${rupees(Number(form.itr_income))} a year` : 'No'],
        ...(form.dl_number ? [['Driving licence', `${form.dl_number}${cv.dl ? (cv.dl.transport && cv.dl.valid ? ', commercial, valid' : ', to be checked') : ', not verified'}`]] as [string, string][] : []),
        ...(usage ? [['Business type', businessType(form.business_type_id)?.label], [usageLabelFor(form.case_type), form.other_usage_text || usage.label], ['Used for', USAGE_MODES.find(m => m.id === form.usage_mode)?.label || 'Not asked']] as [string, string][] : []),
      ]} /></Card>
      {math && <Card title="Deal and margin" action={edit(3)}><Facts rows={[['Deal amount', rupees(math.deal)], ['Margin money', `${rupees(math.margin)} (${percent(math.marginPct)})`], ['Loan needed', rupees(math.loan)], ['Funding', percent(math.fundingPct)], ['Loan to vehicle value', math.ltv == null ? 'Pending' : percent(math.ltv)]]} /></Card>}
      <Card title="Lender" action={edit(5)}><Facts rows={[['Lender', cv.lender?.bank_name || (cv.lenderPending ? 'Loan Operations choose' : '')], ['Branch', cv.lender?.branchName || (cv.lenderPending ? 'Loan Operations choose' : '')], ['Loan asked', asked ? rupees(asked) : 'Not given'], ['Status', 'Manual review']]} /></Card>
      <Card title="Documents" action={edit(6)}><ul className="space-y-1.5 text-[14px]">{cv.documents.filter(d => cv.files[d.type]?.length).map(d => <li key={d.key} className="flex items-center gap-2"><Check size={15} className="text-[#18744B]" />{d.section === 'Applicant' ? 'Customer' : d.section}: {d.label} ({cv.files[d.type].length})</li>)}</ul></Card>
      <p className="px-1 text-[12px] text-[#696A67]">{form.case_type && CV_LOAN_CASE_LABEL[form.case_type]}</p>
    </>
  );
}
