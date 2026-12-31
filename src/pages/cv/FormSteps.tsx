import { useState } from 'react';
import { Check } from 'lucide-react';
import {
  BUSINESS_TYPES, CATEGORY_HINTS, CV_CASE_TYPES, CV_CATEGORIES, PROFILE_PLAIN, QUESTIONS, RELATIONSHIPS, STATES, USAGE_MODES, ageOf, businessType, cvProfile, isIndividualPan, isVehicleNumber,
  ownerMatches, parseDate, profilesFor, purchaseMath, questionAsk, questionLabel, rcAlerts, challansOf, rcText, readAddress, residencePairError, stagesFor, usageLabelFor, usageOf,
  type Account, type CvForm, type OwnershipStage, type Person,
} from '@/lib/cv/rules';
import type { Who } from '@/lib/cv/api';
import { Busy, Card, Choice, Decimal, Facts, Grid, Input, Money, Note, Select, lightButton, percent, rupees, smallButton } from './ui';
import type { Cv } from './useCvLead';

const digits = (max: number) => (v: string) => v.replace(/\D/g, '').slice(0, max);
const RESIDENCE = [{ value: 'Owned', label: 'Own house' }, { value: 'Rented', label: 'Rented house' }];
const YES_NO = [{ value: 'Yes', label: 'Yes' }, { value: 'No', label: 'No' }];
export const who = (w: Who) => (w === 'applicant' ? 'Customer' : 'Guarantor');
const STAGE_PLAIN: Record<OwnershipStage, string> = { NEVER: 'No, never', CURRENT: 'Yes, has one now', PREVIOUS: 'Had one earlier, not now' };

/** Picks one image or PDF. */
export const FileButton = ({ label, onFile }: { label: string; onFile: (f: File) => void }) => (
  <label className={`${lightButton} cursor-pointer focus-within:ring-2 focus-within:ring-[#01BED9]`}>
    {label}
    <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
  </label>
);

export function ReportStatus({ cv, w }: { cv: Cv; w: Who }) {
  const report = cv.report(w);
  if (cv.reportBusy === w) return <Busy>Getting the {who(w).toLowerCase()}&rsquo;s credit report...</Busy>;
  if (!report) return null;
  if (report.status === 'done') return <Note tone="ok">{who(w)} credit report received{report.score > 0 ? `. Score ${report.score}` : ''}</Note>;
  if (report.status === 'nohit') return <Note tone="info">{who(w)} has never taken a loan or card, so there is no credit history. This is not a problem: go on.</Note>;
  const retry = <button type="button" className={smallButton} onClick={() => cv.retryReport(w)}>Try again</button>;
  if (report.status === 'skipped') return <Note tone="warn" action={retry}>{who(w)} credit report is pending. You can go on; our team checks it.</Note>;
  return (
    <Note tone="stop" action={<span className="flex flex-wrap gap-2">{retry}{report.canSkip && <button type="button" className={lightButton} onClick={() => cv.skipReport(w)}>Go on without it</button>}</span>}>
      {who(w)}: {report.error}
    </Note>
  );
}

function PersonFields({ cv, w }: { cv: Cv; w: Who }) {
  const { form, errors, setPerson } = cv;
  const p = form[w];
  const pan = cv.pan[w];
  const mine = w === 'applicant';
  return (
    <>
      <Input label="Mobile number" ask={mine ? 'Aapka mobile number kya hai? Wahi jo bank mein diya hai.' : 'Guarantor ka mobile number kya hai? Wahi jo unke bank mein diya hai.'} type="tel" value={p.mobile} inputMode="numeric" error={errors[`${w}.mobile`]} onChange={v => setPerson(w, { mobile: digits(10)(v) })} />
      <Input label="PAN" ask={mine ? 'PAN card dikhaiye, ya number bataiye.' : 'Guarantor ka PAN card dikhaiye, ya number bataiye.'} value={p.pan} maxLength={10} className="uppercase" error={pan === 'loading' ? undefined : errors[`${w}.pan`]} onChange={v => cv.changePan(w, v)}
        hint={pan === 'loading' ? <Busy>Checking the PAN...</Busy> : p.name ? <span className="font-medium text-[#18744B]">{p.name}{p.dob ? ` · born ${parseDate(p.dob)?.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) || p.dob}` : ''}. Is this the right person?</span> : 'The name comes by itself'} />
      {pan === 'failed' && isIndividualPan(p.pan) && (
        <div className="sm:col-span-2">
          <Note tone="warn" action={<span className="flex flex-wrap gap-2"><button type="button" className={smallButton} onClick={() => cv.checkPan(w, p.pan)}>Try again</button><FileButton label="Photo of PAN card" onFile={f => cv.readPan(w, f)} /></span>}>
            {cv.panError[w]}
          </Note>
        </div>
      )}
    </>
  );
}

export function LeadStep({ cv }: { cv: Cv }) {
  const { form, errors, update, setPerson, parts } = cv;
  const profiles = profilesFor(form.case_type, form.ownership_stage);
  const pair = residencePairError(form.applicant, form.guarantor);
  const owner = ownerMatches(form.applicant.name, cv.rc?.data);
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);
  const rented = form.applicant.residence === 'Rented';
  const waiting = (['applicant', 'guarantor'] as const).filter(w => !cv.report(w));
  return (
    <>
      {parts === 1 && !form.vehicle_number && (
        <Card title="Keep these ready" hint="It takes a few minutes. Read each question to the customer and fill the answer.">
          <ul className="space-y-2 text-[14px] text-[#191816]">
            {['The RC, or the vehicle number', 'The customer: PAN card and phone', 'One guarantor: PAN card and phone', 'Both phones nearby: each gets an OTP'].map(t => <li key={t} className="flex items-start gap-2"><Check size={17} className="mt-0.5 shrink-0 text-[#18744B]" />{t}</li>)}
          </ul>
        </Card>
      )}

      <Card title="1. Loan and vehicle">
        <div className="space-y-5">
          <Choice label="What is the loan for?" ask="Gaadi khareedni hai, ya apni gaadi par loan chahiye?" options={CV_CASE_TYPES} value={form.case_type} error={errors.case_type} onChange={v => update({ case_type: v as CvForm['case_type'] })} />
          <Grid>
            <Input label="Vehicle number" ask="Gaadi ka number kya hai?" value={form.vehicle_number} placeholder="RJ14GA1234" className="font-mono uppercase tracking-wide" error={errors.vehicle_number}
              onChange={v => cv.changeVehicleNumber(v)}
              hint={cv.rcStatus === 'loading' ? <Busy>Getting vehicle details...</Busy> : cv.rc ? <span className="font-medium text-[#18744B]">{[rcText(cv.rc.data, 'maker_description', 'maker_name'), rcText(cv.rc.data, 'maker_model', 'model_name')].filter(Boolean).join(' ') || 'Vehicle details received'}</span> : 'As written on the number plate or RC'} />
          </Grid>
          {cv.rcStatus === 'failed' && isVehicleNumber(form.vehicle_number) && (
            <Note tone="warn" action={
              <span className="flex flex-wrap gap-2">
                <button type="button" className={smallButton} onClick={() => cv.checkRc(form.vehicle_number)}>Try again</button>
                <FileButton label="Photo of RC front" onFile={f => cv.readRc('rc_front', f)} />
                <FileButton label="Photo of RC back" onFile={f => cv.readRc('rc_back', f)} />
                <button type="button" className={lightButton} onClick={cv.skipRc}>Go on without RC</button>
              </span>
            }>{cv.rcError} Check the number with the RC, or take a photo of the RC.</Note>
          )}
          {cv.rcStatus === 'skipped' && <Note tone="warn" action={<button type="button" className={smallButton} onClick={() => cv.checkRc(form.vehicle_number)}>Try again</button>}>RC details are pending. You can go on; our team checks the RC later.</Note>}
          {cv.rc && <Note tone={cv.vehicle.level === 'ok' ? 'ok' : cv.vehicle.level === 'review' ? 'warn' : 'stop'}>{cv.vehicle.message}{cv.vehicle.level === 'review' ? ' You can go on; our team checks it.' : ''}</Note>}
        </div>
      </Card>

      {parts >= 2 && (
        <Card title="2. Customer" hint="The person who takes the loan">
          <Grid>
            <PersonFields cv={cv} w="applicant" />
            <Choice wide label="House" ask="Ghar apna hai ya kiraye ka?" options={RESIDENCE} value={form.applicant.residence} error={errors['applicant.residence']} onChange={v => setPerson('applicant', { residence: v as Person['residence'] })} />
          </Grid>
          <div className="mt-4 space-y-3 empty:hidden">
            {form.case_type === 'cv_purchase' && owner && <Note tone="warn" action={<button type="button" className={lightButton} onClick={() => update({ case_type: 'cv_refinance' })}>Change to Refinance</button>}>The RC is already in this customer&rsquo;s name. If they own the vehicle and want a loan on it, that is a Refinance.</Note>}
            {form.case_type === 'cv_refinance' && owner === false && <Note tone="warn">The RC is in the name of {rcText(cv.rc?.data, 'owner_name')}, not this customer. Ask who owns the vehicle. You can go on; our team checks it.</Note>}
            <ReportStatus cv={cv} w="applicant" />
          </div>
        </Card>
      )}

      {parts >= 3 && (
        <Card title="3. Customer&rsquo;s work" hint={form.case_type === 'cv_refinance' ? 'A loan on their own vehicle is only for someone who has one now' : undefined}>
          <div className="space-y-5">
            {form.case_type !== 'cv_refinance' && <Choice label="Commercial vehicle before this one" ask="Kya aapke naam par koi commercial gaadi hai, ya pehle thi?" options={stagesFor(form.case_type).map(s => ({ value: s.value, label: STAGE_PLAIN[s.value] }))} value={form.ownership_stage} error={errors.ownership_stage} onChange={v => update({ ownership_stage: v as OwnershipStage, ...(v === 'PREVIOUS' ? { sub_profile: 'REENTRY' } : {}) })} />}
            {profiles.length > 1 && <Choice label="Main work" ask="Aap kya kaam karte hain?" options={profiles.map(p => ({ value: p.id, ...PROFILE_PLAIN[p.id] }))} value={form.sub_profile} error={errors.sub_profile} onChange={v => update({ sub_profile: v })} />}
            {form.ownership_stage === 'CURRENT' && (
              <>
                <Grid><Input label="Number of commercial vehicles" ask="Abhi aapke paas kitni commercial gaadiyan hain?" value={form.fleet_count} inputMode="numeric" error={errors.fleet_count} onChange={v => update({ fleet_count: digits(4)(v) })} /></Grid>
                <Choice label="Which sizes? Choose all that apply" ask="Kaun kaun si gaadiyan hain?" options={CV_CATEGORIES.map(c => ({ value: c, label: c, hint: CATEGORY_HINTS[c] }))} value={form.fleet_categories} error={errors.fleet_categories} onChange={v => update({ fleet_categories: toggle(form.fleet_categories, v) })} />
              </>
            )}
          </div>
        </Card>
      )}

      {parts >= 4 && (
        <Card title="4. Guarantor" hint="A second person who agrees to pay if the customer does not. Mostly from the family.">
          <div className="space-y-4">
            {rented && !pair && <Note tone="info">The customer lives in a rented house, so the guarantor must have their own house in the same city.</Note>}
            <Grid>
              <PersonFields cv={cv} w="guarantor" />
              <Select label="Relationship" ask="Guarantor aapke kaun lagte hain?" options={RELATIONSHIPS.map(r => ({ value: r, label: r }))} value={form.guarantor.relationship} error={errors['guarantor.relationship']} onChange={v => setPerson('guarantor', { relationship: v })} />
              <Choice label="House" ask="Guarantor ka ghar apna hai ya kiraye ka?" options={RESIDENCE} value={form.guarantor.residence} error={errors['guarantor.residence']} onChange={v => setPerson('guarantor', { residence: v as Person['residence'] })} />
              {rented && <Choice wide label="Same city as the customer?" ask="Kya guarantor aapke hi sheher mein rehte hain?" options={YES_NO} value={form.guarantor.same_city} error={errors['guarantor.same_city']} onChange={v => setPerson('guarantor', { same_city: v as 'Yes' | 'No' })} />}
            </Grid>
            {pair && <Note tone="stop">{pair}</Note>}
            <ReportStatus cv={cv} w="guarantor" />
            {form.guarantor.name && !pair && waiting.length > 0 && !cv.reportBusy && <Note tone="info">Next, an OTP goes to {waiting.map(w => `${form[w].name || who(w)} (${form[w].mobile || 'number missing'})`).join(', then to ')}. Tell them: &ldquo;Yeh OTP aapki credit report dekhne ki permission ke liye hai.&rdquo;</Note>}
          </div>
        </Card>
      )}
    </>
  );
}

function ContactCard({ cv, w }: { cv: Cv; w: Who }) {
  const { form, errors, setPerson } = cv;
  const p = form[w];
  const mine = w === 'applicant';
  const personal = cv.report(w)?.full?.personal || {};
  const list = (v: unknown): string[] => [...new Set((Array.isArray(v) ? v : []).map(String).map(s => s.trim()).filter(Boolean))].slice(0, 5);
  const emails = list(personal.emailVariations), addresses = list(personal.addressVariations);
  const age = ageOf(p.dob);
  const chip = (on: boolean) => `max-w-full break-words rounded-[14px] border px-3 py-2.5 text-left text-[13px] ${on ? 'border-[#01BED9] bg-[#DFF6FA]' : 'border-[#DFE7EF] bg-white hover:bg-[#F4F8FD]'}`;
  return (
    <Card title={mine ? 'Customer\u2019s address' : 'Guarantor\u2019s address'} hint={[p.name, age != null && `${age} years`, p.residence === 'Rented' ? 'rented house' : 'own house'].filter(Boolean).join(' · ')}
      action={!mine && form.applicant.address ? <button type="button" className={lightButton} onClick={cv.copyAddress}>Same as customer</button> : undefined}>
      <Grid>
        <div className="min-w-0 sm:col-span-2">
          <Input label="House, street and area" ask={mine ? 'Abhi aap kahan rehte hain? Pura pata bataiye.' : 'Guarantor abhi kahan rehte hain?'} value={p.address} error={errors[`${w}.address`]} onChange={v => setPerson(w, { address: v })} />
          {addresses.length > 0 && (
            <div className="mt-2">
              <p className="mb-1.5 text-[12px] text-[#696A67]">Found in the credit report. Tap one only if they live there now.</p>
              {/* Another address: the city is never guessed from its text, only from its pincode. */}
              <div className="flex flex-col items-start gap-2">{addresses.map(a => <button key={a} type="button" className={chip(p.address === a)} onClick={() => { const read = readAddress(a); cv.changePincode(w, read.pincode || '', { address: a, city: '', state: read.state || '' }); }}>{a}</button>)}</div>
            </div>
          )}
        </div>
        <Input label="Pincode" ask="Pincode kya hai?" value={p.pincode} inputMode="numeric" error={errors[`${w}.pincode`]} hint="City and state come by themselves" onChange={v => cv.changePincode(w, v)} />
        <Input label="City" value={p.city} error={errors[`${w}.city`]} onChange={v => setPerson(w, { city: v })} />
        <Select label="State" options={STATES.map(s => ({ value: s, label: s }))} value={p.state} error={errors[`${w}.state`]} onChange={v => setPerson(w, { state: v })} />
        <Input label="Landmark (optional)" value={p.landmark} onChange={v => setPerson(w, { landmark: v })} />
        {mine && <Decimal label="Years at this address" ask="Is ghar mein kitne saal se reh rahe hain?" value={p.years_at_residence} error={errors['applicant.years_at_residence']} hint="6 months = 0.5" onChange={v => setPerson(w, { years_at_residence: v })} />}
        <div className="min-w-0">
          <Input label={mine ? 'Email' : 'Email (optional)'} ask={mine ? 'Aapka email kya hai?' : undefined} type="email" value={p.email} error={errors[`${w}.email`]} onChange={v => setPerson(w, { email: v })} />
          {emails.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{emails.map(e => <button key={e} type="button" className={chip(p.email === e.toLowerCase())} onClick={() => setPerson(w, { email: e.toLowerCase() })}>{e.toLowerCase()}</button>)}</div>}
        </div>
      </Grid>
    </Card>
  );
}

const loanLine = (a: Account) => [a.account_type, a.open_date && `opened ${a.open_date}`, a.sanctioned_amount && `sanctioned ${rupees(a.sanctioned_amount)}`, a.current_balance != null && `balance ${rupees(a.current_balance)}`].filter(Boolean).join(' · ');

export function VehicleStep({ cv }: { cv: Cv }) {
  const { form, errors, update } = cv;
  const rc = cv.rc?.data;
  const t = (...keys: string[]) => rcText(rc, ...keys);
  const [km, setKm] = useState(form.kilometers);
  const value = cv.valuation;
  const candidates = cv.candidates;
  const alerts = rcAlerts(rc);
  return (
    <>
      <ContactCard cv={cv} w="applicant" />
      <ContactCard cv={cv} w="guarantor" />
      {errors.residence_rule && <Note tone="stop" action={<button type="button" className={smallButton} onClick={() => cv.goTo(1)}>Change guarantor</button>}>{errors.residence_rule}</Note>}

      <Card title={`Vehicle ${form.vehicle_number}`} hint={rc ? (rc.source === 'ocr_fallback' ? 'Read from the RC photo: check every detail' : 'From the registration record. Match it with the RC in hand.') : 'RC details are pending'}>
        <Facts rows={[
          ['Vehicle', [t('maker_description', 'maker_name'), t('maker_model', 'model_name')].filter(Boolean).join(' ')], ['Owner', t('owner_name')], ['Vehicle age', cv.rc?.vehicleAge],
          ['Loan on this vehicle', cv.financed ? `Yes, ${t('financer') || 'lender not named'}` : rc ? 'No' : ''], ['RC status', t('rc_status')], ['Pending challans', rc ? challansOf(rc)?.count || 'None found' : ''],
        ]} />
        {alerts.length > 0 && <div className="mt-4"><Note tone="warn">{alerts.join(' ')} {form.case_type === 'cv_purchase' ? 'The seller should clear this before the sale.' : 'Tell the customer to get this done.'} You can go on.</Note></div>}
        {form.case_type === 'cv_purchase' && cv.financed && <div className="mt-3"><Note tone="info">The seller still has a loan on this vehicle. Ask: &ldquo;Seller ka loan kab band hoga?&rdquo; The closing letter (NOC) is needed later.</Note></div>}
        <details className="mt-4 rounded-[14px] border border-[#DFE7EF] px-4 py-3">
        <summary className="cursor-pointer text-[13px] font-medium">All RC details</summary>
        <div className="mt-4"><Facts rows={[
          ['Make', t('maker_description', 'maker_name')], ['Model', t('maker_model', 'model_name')], ['Variant', t('variant', 'model_variant')],
          ['Vehicle class', t('vehicle_class', 'vehicle_class_desc', 'vehicle_category_description')], ['Category', t('vehicle_category')], ['Gross weight (GVW)', t('vehicle_gross_weight', 'gross_vehicle_weight', 'gvw')],
          ['Manufactured', t('manufacturing_date_formatted', 'manufacturing_date', 'manufacture_date', 'maker_year')], ['Registered', t('registration_date')], ['Owner serial', t('owner_number')],
          ['Chassis number', t('vehicle_chasi_number', 'chassis_number')], ['Engine number', t('vehicle_engine_number', 'engine_number')], ['Body type', t('body_type')],
          ['Fuel', t('fuel_type')], ['Insurance valid till', t('insurance_upto', 'insurance_valid_upto')],
          ['Fitness valid till', t('fit_up_to', 'fitness_upto')], ['Permit valid till', t('permit_valid_upto', 'national_permit_upto')], ['Tax paid till', t('tax_upto', 'tax_paid_upto')],
        ]} /></div>
        </details>
        <div className="mt-5 space-y-4 border-t border-[#E9E9E6] pt-5">
          <Grid>
            <Input label="Kilometres driven" ask="Gaadi kitne kilometre chali hai? Meter dekh kar bataiye." value={km} inputMode="numeric" error={errors.kilometers} hint="The vehicle value comes by itself after this" onBlur={cv.getValuation} onKeyDown={e => { if (e.key === 'Enter') cv.getValuation(); }} onChange={v => { const n = digits(7)(v); setKm(n); update({ kilometers: n }); }} />
            {!t('body_type') && <Input label="Body type" ask="Gaadi ki body kaisi hai? Khuli, band, tipper..." value={form.body_type} placeholder="Open, container, tipper..." error={errors.body_type} onChange={v => update({ body_type: v })} />}
          </Grid>
          {value.status === 'loading' && <Busy>Getting the vehicle value...</Busy>}
          {value.source === 'service' && <Facts rows={[['Vehicle value (complete vehicle)', rupees(value.value)], ['Source', 'Valuation service. The lender may give another value.'], ['Chassis and body separately', '']]} />}
          {value.source !== 'service' && value.status !== 'loading' && (
            <>
              {(value.status !== 'idle' || Number(km) > 0) && <Note tone="warn" action={value.status !== 'none' && <button type="button" className={smallButton} onClick={cv.getValuation}>{value.status === 'failed' ? 'Try again' : 'Get value'}</button>}>{value.status === 'none' ? 'No value was found for this vehicle. You can go on; the lender values it.' : value.status === 'failed' ? 'The vehicle value is not available right now. Try again, or go on; our team adds it later.' : 'The vehicle value is not taken yet.'}</Note>}
              {(value.status === 'none' || value.status === 'failed' || form.manual_value) && <Grid><Money label="Value from a valuation report (optional)" value={form.manual_value} error={errors.manual_value} onChange={v => update({ manual_value: v })} hint="Goes for review" /></Grid>}
            </>
          )}
          {form.case_type === 'cv_refinance' && <Grid><Money label="Loan amount asked (optional)" ask="Kitna loan chahiye?" value={form.requested_amount} error={errors.requested_amount} onChange={v => update({ requested_amount: v })} /></Grid>}
        </div>
      </Card>

      {form.case_type === 'cv_refinance' && cv.financed && (
        <Card title="Running loan on this vehicle" hint={`The RC shows a loan${t('financer') ? ` from ${t('financer')}` : ''}. Ask: \u201CIs gaadi par kis bank ka loan chal raha hai?\u201D and tap that loan.`}>
          <div className="space-y-2.5">
            {candidates.map(({ account, matches }) => {
              const on = form.linked_loan === account.account_number;
              return (
                <button key={account.account_number} type="button" role="radio" aria-checked={on} onClick={() => update({ linked_loan: account.account_number, no_loan_reason: '' })} className={`block w-full rounded-[16px] border px-4 py-3 text-left ${on ? 'border-[#01BED9] bg-[#DFF6FA]' : 'border-[#DFE7EF] hover:bg-[#F4F8FD]'}`}>
                  <span className="flex flex-wrap items-center gap-2 text-[14px] font-medium">{account.subscriber_name || 'Lender not named'}{matches && <span className="rounded-full bg-[#DCF5E5] px-2 py-0.5 text-[11px] text-[#18744B]">Same lender as RC</span>}</span>
                  <span className="mt-0.5 block text-[12px] text-[#696A67]">{loanLine(account)}</span>
                </button>
              );
            })}
            {candidates.length === 0 && <Note tone="warn">No running vehicle loan was found in the customer&rsquo;s report. Write what the customer says below; our team checks it.</Note>}
            {candidates.length > 0 && form.linked_loan && <button type="button" className={lightButton} onClick={() => update({ linked_loan: '' })}>None of these</button>}
            {!form.linked_loan && <Input label="Why is the loan not here?" ask="Loan kis ke naam par hai? Kya loan band ho gaya hai?" value={form.no_loan_reason} error={errors.linked_loan} onChange={v => update({ no_loan_reason: v })} />}
          </div>
        </Card>
      )}
    </>
  );
}

export function ProfileStep({ cv }: { cv: Cv }) {
  const { form, errors, update, setPerson } = cv;
  const profile = cvProfile(form.sub_profile);
  const usage = usageOf(form.business_type_id, form.usage_id);
  const math = purchaseMath(form, cv.valuation.value);
  return (
    <>
      <Card title="Customer&rsquo;s income" hint={form.sub_profile ? PROFILE_PLAIN[form.sub_profile]?.label : undefined}>
        <Grid>
          {profile?.questions.map(q => {
            const props = { label: questionLabel(q, profile), ask: questionAsk(q, profile), value: form.answers[q], error: errors[q], onChange: (v: string) => update({ answers: { ...form.answers, [q]: v } }) };
            const { kind } = QUESTIONS[q];
            return kind === 'money' ? <Money key={q} {...props} /> : kind === 'text' ? <Input key={q} {...props} /> : <Decimal key={q} {...props} />;
          })}
          <Input label="Main bank" ask="Aapka main bank khata kis bank mein hai?" value={form.primary_bank} error={errors.primary_bank} onChange={v => update({ primary_bank: v })} />
          <Choice label="Income tax return (ITR)" ask="Kya aap income tax return (ITR) bharte hain?" options={YES_NO} value={form.itr_available} error={errors.itr_available} onChange={v => update({ itr_available: v as 'Yes' | 'No' })} />
          {form.itr_available === 'Yes' && <Money label="Yearly income in the ITR" ask="ITR mein saal ki kitni income dikhayi hai?" value={form.itr_income} error={errors.itr_income} onChange={v => update({ itr_income: v })} />}
        </Grid>
      </Card>

      {form.sub_profile !== 'FTU' && (
        <Card title={usageLabelFor(form.case_type)} hint={profile?.business ? 'Choose the business, then what the vehicle carries or does' : 'The business is filled in from the work. Correct it if needed.'}>
          <Grid>
            <Select label={profile?.business || form.business_type_id ? 'Business type' : 'Business type (optional)'} ask="Aapka kaam kis cheez ka hai?" options={BUSINESS_TYPES.map(b => ({ value: b.business_type_id, label: b.label }))} value={form.business_type_id} error={errors.business_type_id} onChange={v => update({ business_type_id: v })} />
            {form.business_type_id && <Select label={usageLabelFor(form.case_type)} ask={form.case_type === 'cv_refinance' ? 'Gaadi mein kya le jaate hain?' : 'Is gaadi mein kya le jaayenge?'} options={(businessType(form.business_type_id)?.usages || []).map(u => ({ value: u.usage_id, label: u.label }))} value={form.usage_id} error={errors.usage_id} onChange={v => update({ usage_id: v })} />}
            {usage?.description_required && <Input wide label="Describe the actual use" ask="Gaadi se exactly kya kaam hoga?" value={form.other_usage_text} error={errors.other_usage_text} onChange={v => update({ other_usage_text: v })} />}
            {usage && <Choice wide label="Own goods or others&rsquo; goods? (optional)" ask="Apna maal le jaate hain ya doosron ka?" options={USAGE_MODES.map(m => ({ value: m.id, label: m.label }))} value={form.usage_mode} onChange={v => update({ usage_mode: form.usage_mode === v ? '' : v })} />}
          </Grid>
          {usage?.coverage_review && <div className="mt-4"><Note tone="info">Our team checks which lenders accept this use. You can go on.</Note></div>}
        </Card>
      )}

      <Card title="Guarantor&rsquo;s income" hint={form.guarantor.name}>
        <Grid>
          <Input label="Work" ask="Guarantor kya kaam karte hain?" value={form.guarantor.occupation} error={errors['guarantor.occupation']} onChange={v => setPerson('guarantor', { occupation: v })} />
          <Money label="Monthly income" ask="Guarantor mahine ka kitna kama lete hain?" hint="0 if none" value={form.guarantor.monthly_income} error={errors['guarantor.monthly_income']} onChange={v => setPerson('guarantor', { monthly_income: v })} />
        </Grid>
      </Card>

      {form.case_type === 'cv_purchase' && (
        <Card title="Price and loan">
          <Grid>
            <Money label="Deal amount" ask="Gaadi kitne mein tay hui hai?" value={form.deal_amount} error={errors.deal_amount} onChange={v => update({ deal_amount: v })} />
            <Money label="Margin money (own payment)" ask="Aap apni taraf se kitna paisa denge?" hint="0 if none" value={form.margin_amount} error={errors.margin_amount} onChange={v => update({ margin_amount: v })} />
          </Grid>
          {math && <div className="mt-4 rounded-[16px] bg-[#F4F8FD] p-4"><Facts rows={[['Loan needed', rupees(math.loan)], ['Margin', percent(math.marginPct)], ['Funding', percent(math.fundingPct)], ['Loan to vehicle value', math.ltv == null ? 'Pending: no vehicle value' : percent(math.ltv)]]} /></div>}
        </Card>
      )}
    </>
  );
}
