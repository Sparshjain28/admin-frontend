import { useState } from 'react';
import { Check } from 'lucide-react';
import {
  BUSINESS_TYPES, CATEGORY_HINTS, CV_CASE_TYPES, CV_CATEGORIES, PROFILE_PLAIN, QUESTIONS, RELATIONSHIPS, STATES, USAGE_MODES, ageOf, businessType, cvProfile, dlReviewReasons, isDlNumber, isIndividualPan, isVehicleNumber, needsDrivingLicence,
  ownerMatches, parseDate, profilesFor, purchaseMath, questionAsk, questionLabel, rcAlerts, challansOf, rcText, readAddress, residencePairError, stagesFor, usageLabelFor, usageOf,
  type Account, type CvForm, type OwnershipStage, type Person,
} from '@/lib/cv/rules';
import type { Who } from '@/lib/cv/api';
import { FINANCIERS } from '@/lib/financiers';
import { Busy, Card, Choice, Decimal, Facts, Grid, Input, Money, MultiSelect, Note, PickOrType, Select, lightButton, percent, rupees, smallButton } from './ui';
import type { Cv } from './useCvLead';

const BANKS = FINANCIERS.filter(b => b !== 'Others');
// The guarantor's work, as the usual answers; anything else is typed.
const WORK = ['Salaried', 'Self employed', 'Business', 'Farmer', 'Driver', 'Housewife', 'Retired', 'Student'];
const BODY_TYPES = ['Open body', 'Container', 'Tipper', 'Tanker', 'Trailer', 'Flatbed', 'Refrigerated', 'Bus', 'Pickup'];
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

/** Mobile and PAN of one person. The customer's are split by the vehicle number, as on the Used Car step 1. */
function MobileField({ cv, w }: { cv: Cv; w: Who }) {
  const p = cv.form[w];
  return <Input label={w === 'applicant' ? 'Customer mobile *' : 'Guarantor mobile *'} type="tel" readOnly={w === 'applicant' && cv.detailsLocked} value={p.mobile} inputMode="numeric" error={cv.errors[`${w}.mobile`]} onChange={v => cv.setPerson(w, { mobile: digits(10)(v) })} />;
}

function PanField({ cv, w }: { cv: Cv; w: Who }) {
  const p = cv.form[w];
  const pan = cv.pan[w];
  const born = p.dob ? parseDate(p.dob)?.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) || p.dob : '';
  return (
    <>
      <Input label={w === 'applicant' ? 'PAN number *' : 'Guarantor PAN *'} tag="PAN" readOnly={w === 'applicant' && cv.detailsLocked} value={p.pan} maxLength={10} className="uppercase" placeholder="ABCDE1234F" error={pan === 'loading' ? undefined : cv.errors[`${w}.pan`]} onChange={v => cv.changePan(w, v)}
        hint={pan === 'loading' ? <Busy>Checking the PAN...</Busy> : p.name ? <span className="font-medium text-[#18744B]">{p.name}{born ? ` · DOB ${born}` : ''}</span> : undefined} />
      {pan === 'failed' && isIndividualPan(p.pan) && (
        <div className="md:col-span-2">
          <Note tone="warn" action={<span className="flex flex-wrap gap-2"><button type="button" className={smallButton} onClick={() => cv.checkPan(w, p.pan)}>Try again</button><FileButton label="Photo of PAN card" onFile={f => cv.readPan(w, f)} /></span>}>
            {cv.panError[w]}
          </Note>
        </div>
      )}
    </>
  );
}

/** Step 1 as the Used Car step 1: mobile, vehicle number and PAN, the loan plan, then the CV questions and the guarantor. */
export function LeadStep({ cv }: { cv: Cv }) {
  const { form, errors, update, setPerson } = cv;
  const profiles = profilesFor(form.case_type, form.ownership_stage);
  const pair = residencePairError(form.applicant, form.guarantor);
  const owner = ownerMatches(form.applicant.name, cv.rc?.data);
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);
  const rented = form.applicant.residence === 'Rented';
  return (
    <>
      {cv.detailsLocked && <Note tone="info">The customer has a consent link for these details, so the customer&rsquo;s mobile, PAN and vehicle number are locked. Start a new lead for a different customer.</Note>}
      <section className="min-w-0 space-y-5">
        <Grid>
          <MobileField cv={cv} w="applicant" />
          <Input label="Vehicle number *" tag="IND" readOnly={cv.detailsLocked} value={form.vehicle_number} placeholder="RJ14GA1234" className="uppercase" error={errors.vehicle_number}
            onChange={v => cv.changeVehicleNumber(v)}
            hint={cv.rcStatus === 'loading' ? <Busy>Getting vehicle details...</Busy> : cv.rc ? <span className="font-medium text-[#18744B]">{[rcText(cv.rc.data, 'maker_description', 'maker_name'), rcText(cv.rc.data, 'maker_model', 'model_name')].filter(Boolean).join(' ') || 'Vehicle details received'}</span> : undefined} />
          {cv.rcStatus === 'failed' && isVehicleNumber(form.vehicle_number) && (
            <div className="md:col-span-2">
              <Note tone="warn" action={
                <span className="flex flex-wrap gap-2">
                  <button type="button" className={smallButton} onClick={() => cv.checkRc(form.vehicle_number)}>Try again</button>
                  <FileButton label="Photo of RC front" onFile={f => cv.readRc('rc_front', f)} />
                  <FileButton label="Photo of RC back" onFile={f => cv.readRc('rc_back', f)} />
                  <button type="button" className={lightButton} onClick={cv.skipRc}>Go on without RC</button>
                </span>
              }>{cv.rcError} Check the number with the RC, or take a photo of the RC.</Note>
            </div>
          )}
          {cv.rcStatus === 'skipped' && <div className="md:col-span-2"><Note tone="warn" action={<button type="button" className={smallButton} onClick={() => cv.checkRc(form.vehicle_number)}>Try again</button>}>RC details are pending. You can go on; our team checks the RC later.</Note></div>}
          {cv.rc && <div className="md:col-span-2"><Note tone={cv.vehicle.level === 'ok' ? 'ok' : cv.vehicle.level === 'review' ? 'warn' : 'stop'}>{cv.vehicle.message}{cv.vehicle.level === 'review' ? ' You can go on; our team checks it.' : ''}</Note></div>}
          <PanField cv={cv} w="applicant" />
        </Grid>
        <Choice label="Loan plan *" options={CV_CASE_TYPES.map(c => ({ value: c.value, label: c.label }))} value={form.case_type} error={errors.case_type} onChange={v => update({ case_type: v as CvForm['case_type'] })} />
        <Choice label="House *" options={RESIDENCE} value={form.applicant.residence} error={errors['applicant.residence']} onChange={v => setPerson('applicant', { residence: v as Person['residence'] })} />
        {form.case_type !== 'cv_refinance' && <Choice label="Commercial vehicle before this one *" options={stagesFor(form.case_type).map(s => ({ value: s.value, label: STAGE_PLAIN[s.value] }))} value={form.ownership_stage} error={errors.ownership_stage} onChange={v => update({ ownership_stage: v as OwnershipStage, ...(v === 'PREVIOUS' ? { sub_profile: 'REENTRY' } : {}) })} />}
        {profiles.length > 1 && <Grid><Select label="Main work *" options={profiles.map(p => ({ value: p.id, label: PROFILE_PLAIN[p.id]?.label || p.id }))} value={form.sub_profile} error={errors.sub_profile} hint={PROFILE_PLAIN[form.sub_profile]?.hint} onChange={v => update({ sub_profile: v })} /></Grid>}
        {form.ownership_stage === 'CURRENT' && (
          <>
            <Grid>
              <Input label="Number of commercial vehicles *" value={form.fleet_count} inputMode="numeric" error={errors.fleet_count} onChange={v => update({ fleet_count: digits(4)(v) })} />
              <MultiSelect label="Which sizes? Choose all that apply *" options={CV_CATEGORIES.map(c => ({ value: c, label: c, hint: CATEGORY_HINTS[c] }))} value={form.fleet_categories} error={errors.fleet_categories} onToggle={v => update({ fleet_categories: toggle(form.fleet_categories, v) })} />
            </Grid>
          </>
        )}
        <div className="space-y-3 empty:hidden">
          {form.case_type === 'cv_purchase' && owner && <Note tone="warn" action={<button type="button" className={lightButton} onClick={() => update({ case_type: 'cv_refinance' })}>Change to Refinance</button>}>The RC is already in this customer&rsquo;s name. If they own the vehicle and want a loan on it, that is a Refinance.</Note>}
          {form.case_type === 'cv_refinance' && owner === false && <Note tone="warn">The RC is in the name of {rcText(cv.rc?.data, 'owner_name')}, not this customer. Ask who owns the vehicle. You can go on; our team checks it.</Note>}
          <ReportStatus cv={cv} w="applicant" />
        </div>
      </section>

      <section className="min-w-0 space-y-4 border-t border-[#EEF2F6] pt-5">
        <div>
          <h3 className="text-[15px] font-semibold text-[#0B1E36] md:text-lg md:font-medium md:text-[#0F2338]">Guarantor</h3>
          <p className="mt-0.5 text-[13px] text-[#64748B] md:text-[#5B6B7C]">A second person who agrees to pay if the customer does not. Mostly from the family.</p>
        </div>
        {rented && !pair && <Note tone="info">The customer lives in a rented house, so the guarantor must have their own house in the same city.</Note>}
        <Grid>
          <MobileField cv={cv} w="guarantor" />
          <PanField cv={cv} w="guarantor" />
          <Select label="Relationship *" options={RELATIONSHIPS.map(r => ({ value: r, label: r }))} value={form.guarantor.relationship} error={errors['guarantor.relationship']} onChange={v => setPerson('guarantor', { relationship: v })} />
          <Choice label="Guarantor house *" options={RESIDENCE} value={form.guarantor.residence} error={errors['guarantor.residence']} onChange={v => setPerson('guarantor', { residence: v as Person['residence'] })} />
          {rented && <Choice wide label="Same city as the customer? *" options={YES_NO} value={form.guarantor.same_city} error={errors['guarantor.same_city']} onChange={v => setPerson('guarantor', { same_city: v as 'Yes' | 'No' })} />}
        </Grid>
        {pair && <Note tone="stop">{pair}</Note>}
        <ReportStatus cv={cv} w="guarantor" />
      </section>
    </>
  );
}

function ContactCard({ cv, w }: { cv: Cv; w: Who }) {
  const { form, errors, setPerson } = cv;
  const p = form[w];
  const mine = w === 'applicant';
  const personal = cv.report(w)?.full?.personal || {};
  const list = (v: unknown): string[] => [...new Set((Array.isArray(v) ? v : []).map(String).map(s => s.trim()).filter(Boolean))].slice(0, 5);
  const emails = [...new Set(list(personal.emailVariations).map(e => e.toLowerCase()))], addresses = list(personal.addressVariations);
  const age = ageOf(p.dob);
  return (
    <Card title={mine ? 'Customer\u2019s address' : 'Guarantor\u2019s address'} hint={[p.name, age != null && `${age} years`, p.residence === 'Rented' ? 'rented house' : 'own house'].filter(Boolean).join(' · ')}
      action={!mine && form.applicant.address ? <button type="button" className={lightButton} onClick={cv.copyAddress}>Same as customer</button> : undefined}>
      <Grid>
        {/* As the Used Car page: the credit report's addresses in a dropdown. The city is never guessed from the text, only from its pincode. */}
        <PickOrType wide label={mine ? 'Current address *' : 'Guarantor address *'} typeLabel="House, street and area *" value={p.address} options={addresses} error={errors[`${w}.address`]}
          onPick={a => { const read = readAddress(a); cv.changePincode(w, read.pincode || '', { address: a, city: '', state: read.state || '' }); }} onType={v => setPerson(w, { address: v })} />
        <Input label="Pincode" value={p.pincode} inputMode="numeric" error={errors[`${w}.pincode`]} hint="City and state come by themselves" onChange={v => cv.changePincode(w, v)} />
        <Input label="City" value={p.city} error={errors[`${w}.city`]} onChange={v => setPerson(w, { city: v })} />
        <Select label="State" options={STATES.map(s => ({ value: s, label: s }))} value={p.state} error={errors[`${w}.state`]} onChange={v => setPerson(w, { state: v })} />
        <Input label="Landmark (optional)" value={p.landmark} onChange={v => setPerson(w, { landmark: v })} />
        {mine && <Decimal label="Years at this address" value={p.years_at_residence} error={errors['applicant.years_at_residence']} hint="6 months = 0.5" onChange={v => setPerson(w, { years_at_residence: v })} />}
        <PickOrType label={mine ? 'Email *' : 'Email (optional)'} typeLabel={mine ? 'Enter email *' : 'Enter email'} type="email" value={p.email} options={emails} error={errors[`${w}.email`]} onPick={e => setPerson(w, { email: e })} onType={v => setPerson(w, { email: v })} />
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
        {form.case_type === 'cv_purchase' && cv.financed && <div className="mt-3"><Note tone="info">The seller still has a loan on this vehicle. Ask when it will be closed. The closing letter (NOC) is needed later.</Note></div>}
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
            <Input label="Kilometres driven" value={km} inputMode="numeric" error={errors.kilometers} hint="The vehicle value comes by itself after this" onBlur={cv.getValuation} onKeyDown={e => { if (e.key === 'Enter') cv.getValuation(); }} onChange={v => { const n = digits(7)(v); setKm(n); update({ kilometers: n }); }} />
            {!t('body_type') && <PickOrType label="Body type" typeLabel="Enter body type" value={form.body_type} options={BODY_TYPES} error={errors.body_type} onPick={v => update({ body_type: v })} onType={v => update({ body_type: v })} />}
          </Grid>
          {value.status === 'loading' && <Busy>Getting the vehicle value...</Busy>}
          {value.source === 'service' && <Facts rows={[['Vehicle value (complete vehicle)', rupees(value.value)], ['Source', 'Valuation service. The lender may give another value.'], ['Chassis and body separately', '']]} />}
          {value.source !== 'service' && value.status !== 'loading' && (
            <>
              {(value.status !== 'idle' || Number(km) > 0) && <Note tone="warn" action={value.status !== 'none' && <button type="button" className={smallButton} onClick={cv.getValuation}>{value.status === 'failed' ? 'Try again' : 'Get value'}</button>}>{value.status === 'none' ? 'No value was found for this vehicle. You can go on; the lender values it.' : value.status === 'failed' ? 'The vehicle value is not available right now. Try again, or go on; our team adds it later.' : 'The vehicle value is not taken yet.'}</Note>}
              {(value.status === 'none' || value.status === 'failed' || form.manual_value) && <Grid><Money label="Value from a valuation report (optional)" value={form.manual_value} error={errors.manual_value} onChange={v => update({ manual_value: v })} hint="Goes for review" /></Grid>}
            </>
          )}
          {form.case_type === 'cv_refinance' && <Grid><Money label="Loan amount asked (optional)" value={form.requested_amount} error={errors.requested_amount} onChange={v => update({ requested_amount: v })} /></Grid>}
        </div>
      </Card>

      {form.case_type === 'cv_refinance' && cv.financed && (
        <Card title="Running loan on this vehicle" hint={`The RC shows a loan${t('financer') ? ` from ${t('financer')}` : ''}. Choose the loan that is on this vehicle.`}>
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
            {!form.linked_loan && <Input label="Why is the loan not here?" value={form.no_loan_reason} error={errors.linked_loan} onChange={v => update({ no_loan_reason: v })} />}
          </div>
        </Card>
      )}
    </>
  );
}

const dmy = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB') : '');

/** Drivers only: licence class and validity, from the licence number and the date of birth on the PAN. Optional. */
function LicenceCard({ cv }: { cv: Cv }) {
  const { form, errors, update } = cv;
  const dl = cv.dl;
  const issues = dl ? dlReviewReasons(form, dl) : [];
  return (
    <Card title="Driving licence (optional)" hint="Checks that the licence allows a commercial vehicle and is still valid">
      <Grid>
        <Input label="Driving licence number" value={form.dl_number} maxLength={20} className="uppercase" error={errors.dl_number}
          placeholder="RJ1420110012345" onChange={v => update({ dl_number: v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16) })} />
        <div className="flex items-end">
          <button type="button" className={smallButton} disabled={!isDlNumber(form.dl_number) || cv.dlStatus === 'loading'} onClick={cv.checkDl}>{dl ? 'Check again' : 'Check licence'}</button>
        </div>
      </Grid>
      <div className="mt-4 space-y-3">
        {cv.dlStatus === 'loading' && <Busy>Checking the driving licence...</Busy>}
        {cv.dlStatus === 'failed' && <Note tone="warn" action={<button type="button" className={smallButton} onClick={cv.checkDl}>Try again</button>}>{cv.dlError} You can go on without it; our team checks the licence.</Note>}
        {dl && (
          <>
            <Facts rows={[
              ['Name on licence', dl.name], ['Vehicle classes', dl.vehicle_classes.join(', ')], ['Commercial (transport)', dl.transport ? 'Yes' : 'No'],
              ['Valid till', dmy(dl.valid_upto)], ['Transport valid till', dmy(dl.transport_valid_upto)], ['Issued in', dl.state],
            ]} />
            {issues.length ? <Note tone="warn">{issues.join(' ')} You can go on; our team checks it.</Note> : <Note tone="ok">Licence allows a commercial vehicle and is valid.</Note>}
          </>
        )}
      </div>
    </Card>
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
            const props = { label: questionLabel(q, profile), value: form.answers[q], error: errors[q], onChange: (v: string) => update({ answers: { ...form.answers, [q]: v } }) };
            const { kind } = QUESTIONS[q];
            return kind === 'money' ? <Money key={q} {...props} /> : kind === 'text' ? <Input key={q} {...props} /> : <Decimal key={q} {...props} />;
          })}
          <PickOrType label="Main bank" typeLabel="Enter bank name" value={form.primary_bank} options={BANKS} error={errors.primary_bank} onPick={v => update({ primary_bank: v })} onType={v => update({ primary_bank: v })} />
          <Choice label="Income tax return (ITR)" options={YES_NO} value={form.itr_available} error={errors.itr_available} onChange={v => update({ itr_available: v as 'Yes' | 'No' })} />
          {form.itr_available === 'Yes' && <Money label="Yearly income in the ITR" value={form.itr_income} error={errors.itr_income} onChange={v => update({ itr_income: v })} />}
        </Grid>
      </Card>

      {needsDrivingLicence(form.sub_profile) && <LicenceCard cv={cv} />}

      {form.sub_profile !== 'FTU' && (
        <Card title={usageLabelFor(form.case_type)} hint={profile?.business ? 'Choose the business, then what the vehicle carries or does' : 'The business is filled in from the work. Correct it if needed.'}>
          <Grid>
            <Select label={profile?.business || form.business_type_id ? 'Business type' : 'Business type (optional)'} options={BUSINESS_TYPES.map(b => ({ value: b.business_type_id, label: b.label }))} value={form.business_type_id} error={errors.business_type_id} onChange={v => update({ business_type_id: v })} />
            {form.business_type_id && <Select label={usageLabelFor(form.case_type)} options={(businessType(form.business_type_id)?.usages || []).map(u => ({ value: u.usage_id, label: u.label }))} value={form.usage_id} error={errors.usage_id} onChange={v => update({ usage_id: v })} />}
            {usage?.description_required && <Input wide label="Describe the actual use" value={form.other_usage_text} error={errors.other_usage_text} onChange={v => update({ other_usage_text: v })} />}
            {usage && <Choice wide label="Own goods or others&rsquo; goods? (optional)" options={USAGE_MODES.map(m => ({ value: m.id, label: m.label }))} value={form.usage_mode} onChange={v => update({ usage_mode: form.usage_mode === v ? '' : v })} />}
          </Grid>
          {usage?.coverage_review && <div className="mt-4"><Note tone="info">Our team checks which lenders accept this use. You can go on.</Note></div>}
        </Card>
      )}

      <Card title="Guarantor&rsquo;s income" hint={form.guarantor.name}>
        <Grid>
          <PickOrType label="Work" typeLabel="Enter work" value={form.guarantor.occupation} options={WORK} error={errors['guarantor.occupation']} onPick={v => setPerson('guarantor', { occupation: v })} onType={v => setPerson('guarantor', { occupation: v })} />
          <Money label="Monthly income" hint="0 if none" value={form.guarantor.monthly_income} error={errors['guarantor.monthly_income']} onChange={v => setPerson('guarantor', { monthly_income: v })} />
        </Grid>
      </Card>

      {form.case_type === 'cv_purchase' && (
        <Card title="Price and loan">
          <Grid>
            <Money label="Deal amount" value={form.deal_amount} error={errors.deal_amount} onChange={v => update({ deal_amount: v })} />
            <Money label="Margin money (own payment)" hint="0 if none" value={form.margin_amount} error={errors.margin_amount} onChange={v => update({ margin_amount: v })} />
          </Grid>
          {math && <div className="mt-4 rounded-[16px] bg-[#F4F8FD] p-4"><Facts rows={[['Loan needed', rupees(math.loan)], ['Margin', percent(math.marginPct)], ['Funding', percent(math.fundingPct)], ['Loan to vehicle value', math.ltv == null ? 'Pending: no vehicle value' : percent(math.ltv)]]} /></div>}
        </Card>
      )}
    </>
  );
}
