import { Check } from 'lucide-react';
import {
  BUSINESS_TYPES, FREQUENCIES, caseTypeOf, formForCase, IMPLEMENTS, IRRIGATION, LAND_OWNERSHIP, OWNERSHIP, SEASONS, STATES, USAGES, ageOf, businessType, classification, hasRc, isIndividualPan,
  isPurchase, isVehicleNumber, needsLand, ownerMatches, ownershipFor, parseDate, profileOf, profilesFor, purchaseMath, rcAlerts, rcText, readAddress, suggestedFrequency, tractorAge, tractorUseOf,
  type Account, type Person, type TractorCaseType, type TractorForm,
} from '@/lib/tractor/rules';
import type { Who } from '@/lib/tractor/api';
import { FINANCIERS } from '@/lib/financiers';
import { Busy, Card, Choice, Decimal, Facts, Grid, Input, Money, Note, PickOrType, Select, lightButton, percent, rupees, smallButton } from './ui';
import type { Tractor } from './useTractorLead';

const BANKS = FINANCIERS.filter(b => b !== 'Others');
// The guarantor's work, as the usual answers; anything else is typed.
const WORK = ['Salaried', 'Self employed', 'Business', 'Farmer', 'Driver', 'Housewife', 'Retired', 'Student'];
const TRACTOR_MAKES = ['Mahindra', 'Swaraj', 'Sonalika', 'John Deere', 'Massey Ferguson', 'Eicher', 'New Holland', 'Farmtrac', 'Powertrac', 'Kubota', 'Captain', 'Preet', 'ACE', 'Indo Farm', 'VST', 'Solis'];
const digits = (max: number) => (v: string) => v.replace(/\D/g, '').slice(0, max);
const RESIDENCE = [{ value: 'Owned', label: 'Own house' }, { value: 'Rented', label: 'Rented house' }];
const YES_NO = [{ value: 'Yes', label: 'Yes' }, { value: 'No', label: 'No' }];
const RELATIONSHIPS = ['Father', 'Mother', 'Spouse', 'Brother', 'Sister', 'Son', 'Daughter', 'Relative', 'Friend', 'Other'];
export const who = (w: Who) => (w === 'applicant' ? 'Customer' : 'Guarantor');
const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);

export const FileButton = ({ label, onFile }: { label: string; onFile: (f: File) => void }) => (
  <label className={`${lightButton} cursor-pointer focus-within:ring-2 focus-within:ring-[#01BED9]`}>
    {label}
    <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
  </label>
);

export function ReportStatus({ tr, w = 'applicant' }: { tr: Tractor; w?: Who }) {
  const mine = w === 'applicant';
  const report = mine ? tr.report : tr.guarantorReport;
  const person = mine ? 'customer' : 'guarantor';
  if (mine ? tr.reportBusy : tr.guarantorBusy) return <Busy>Getting the {person}&rsquo;s credit report...</Busy>;
  if (!report) return null;
  if (report.status === 'done') return <Note tone="ok">{mine ? 'Credit report' : 'Guarantor credit report'} received{report.score > 0 ? `. Score ${report.score}` : ''}</Note>;
  if (report.status === 'nohit') return <Note tone="info">The {person} has never taken a loan or card, so there is no credit history. This is not a problem: go on.</Note>;
  const retry = <button type="button" className={smallButton} onClick={mine ? tr.retryReport : tr.retryGuarantorReport}>Try again</button>;
  if (report.status === 'skipped') return <Note tone="warn" action={retry}>{mine ? 'Credit report' : 'Guarantor credit report'} is pending. You can go on; our team checks it.</Note>;
  return <Note tone="stop" action={<span className="flex flex-wrap gap-2">{retry}{report.canSkip && <button type="button" className={lightButton} onClick={mine ? tr.skipReport : tr.skipGuarantorReport}>Go on without it</button>}</span>}>{report.error}</Note>;
}

/** Mobile and PAN of one person, as on the Used Car step 1. */
function MobileField({ tr, w }: { tr: Tractor; w: Who }) {
  const p = tr.form[w];
  return <Input label={w === 'applicant' ? 'Customer mobile *' : 'Guarantor mobile *'} type="tel" readOnly={w === 'applicant' && tr.detailsLocked} value={p.mobile} inputMode="numeric" error={tr.errors[`${w}.mobile`]} onChange={v => tr.setPerson(w, { mobile: digits(10)(v) })} />;
}

function PanField({ tr, w }: { tr: Tractor; w: Who }) {
  const p = tr.form[w];
  const pan = tr.pan[w];
  const born = p.dob ? parseDate(p.dob)?.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) || p.dob : '';
  return (
    <>
      <Input label={w === 'applicant' ? 'PAN number *' : 'Guarantor PAN *'} tag="PAN" readOnly={w === 'applicant' && tr.detailsLocked} value={p.pan} maxLength={10} className="uppercase" placeholder="ABCDE1234F" error={pan === 'loading' ? undefined : tr.errors[`${w}.pan`]} onChange={v => tr.changePan(w, v)}
        hint={pan === 'loading' ? <Busy>Checking the PAN...</Busy> : p.name ? <span className="font-medium text-[#18744B]">{p.name}{born ? ` · DOB ${born}` : ''}</span> : undefined} />
      {pan === 'failed' && isIndividualPan(p.pan) && (
        <div className="md:col-span-2">
          <Note tone="warn" action={<span className="flex flex-wrap gap-2"><button type="button" className={smallButton} onClick={() => tr.checkPan(w, p.pan)}>Try again</button><FileButton label="Photo of PAN card" onFile={f => tr.readPan(w, f)} /></span>}>{tr.panError[w]}</Note>
        </div>
      )}
    </>
  );
}

const PLANS: { value: TractorCaseType; label: string }[] = [
  { value: 'tractor_new', label: 'New tractor' }, { value: 'tractor_used', label: 'Used tractor' },
  { value: 'tractor_refinance', label: 'Refinance' }, { value: 'tractor_bt', label: 'BT/Top-up' },
];

// ---------- Screen 1: Lead creation ----------

/** Step 1 as the Used Car step 1: mobile and PAN, the loan plan and the tractor number, then the tractor questions and the guarantor. */
export function LeadStep({ tr }: { tr: Tractor }) {
  const { form, errors, update, setPerson } = tr;
  const profiles = profilesFor(form.ownership);
  const owner = ownerMatches(form.applicant.name, tr.rc?.data);
  const cls = classification(form);
  const planError = errors.purpose || errors.purchase_kind || errors.running_loan ? 'Choose the loan plan' : undefined;
  return (
    <>
      {tr.detailsLocked && <Note tone="info">The customer has a consent link for these details, so the customer&rsquo;s mobile, PAN and tractor number are locked. Start a new lead for a different customer.</Note>}
      <section className="min-w-0 space-y-5">
        <Grid>
          <MobileField tr={tr} w="applicant" />
          <PanField tr={tr} w="applicant" />
        </Grid>
        {/* The tractor number is asked only for a plan with an RC, so a new tractor never starts an RC lookup. */}
        <Choice label="Loan plan *" options={PLANS} value={caseTypeOf(form)} error={planError} onChange={v => update(formForCase(v as TractorCaseType))} />
        {form.running_loan === 'Yes' && <Choice label="Extra money on top of the transfer? *" options={[{ value: 'No', label: 'No, only transfer' }, { value: 'Yes', label: 'Yes, with top-up' }]} value={form.top_up} error={errors.top_up} onChange={v => update({ top_up: v as TractorForm['top_up'] })} />}
        {hasRc(form) && (
          <Grid>
            <Input label="Tractor number *" tag="IND" readOnly={tr.detailsLocked} value={form.vehicle_number} placeholder="RJ14RC1234" className="uppercase" error={errors.vehicle_number} onChange={tr.changeVehicleNumber}
              hint={tr.rcStatus === 'loading' ? <Busy>Getting tractor details...</Busy> : tr.rc ? <span className="font-medium text-[#18744B]">{[rcText(tr.rc.data, 'maker_description', 'maker_name'), rcText(tr.rc.data, 'maker_model', 'model_name')].filter(Boolean).join(' ') || 'Tractor details received'}</span> : undefined} />
          </Grid>
        )}
        {hasRc(form) && (
          <div className="space-y-3 empty:hidden">
            {tr.rcStatus === 'failed' && isVehicleNumber(form.vehicle_number) && (
              <Note tone="warn" action={<span className="flex flex-wrap gap-2">
                <button type="button" className={smallButton} onClick={() => tr.checkRc(form.vehicle_number)}>Try again</button>
                <FileButton label="Photo of RC front" onFile={f => tr.readRc('rc_front', f)} />
                <FileButton label="Photo of RC back" onFile={f => tr.readRc('rc_back', f)} />
                <button type="button" className={lightButton} onClick={tr.skipRc}>Go on without RC</button>
              </span>}>{tr.rcError} Check the number with the RC, or take a photo of the RC.</Note>
            )}
            {tr.rcStatus === 'skipped' && <Note tone="warn" action={<button type="button" className={smallButton} onClick={() => tr.checkRc(form.vehicle_number)}>Try again</button>}>RC details are pending. You can go on; our team checks the RC later.</Note>}
            {tr.rc && <Note tone={tr.rcCheck.level === 'ok' ? 'ok' : tr.rcCheck.level === 'review' ? 'warn' : 'stop'}>{tr.rcCheck.message}{tr.rcCheck.level === 'review' ? ' You can go on; our team checks it.' : ''}</Note>}
            {errors.rc && !tr.rc && tr.rcStatus === 'idle' && <Note tone="stop">{errors.rc}</Note>}
          </div>
        )}
        {form.purchase_kind === 'new' && <Note tone="info">A new tractor has no number yet. Its make, model, HP and price are asked on the next screens, from the dealer quotation.</Note>}
        <Choice label="House *" options={RESIDENCE} value={form.applicant.residence} error={errors['applicant.residence']} onChange={v => setPerson('applicant', { residence: v as Person['residence'] })} />
        {ownershipFor(form.purpose).length > 1 && <Choice label="Tractor before this one *" options={ownershipFor(form.purpose).map(o => ({ value: o.value, label: o.plain }))} value={form.ownership} error={errors.ownership} onChange={v => update({ ownership: v as TractorForm['ownership'] })} />}
        {form.ownership && <Grid><Select label="Main work *" options={profiles.map(p => ({ value: p.id, label: p.plain }))} value={form.profile} error={errors.profile} hint={profiles.find(p => p.id === form.profile)?.hint} onChange={v => update({ profile: v })} /></Grid>}
        {form.profile && <Choice label="Tractor will be used for *" options={USAGES.map(u => ({ value: u.value, label: u.label, hint: u.hint }))} value={form.usage} error={errors.usage} onChange={v => update({ usage: v as TractorForm['usage'] })} />}
        <div className="space-y-3 empty:hidden">
          {cls.text && <Note tone="info">Customer type: <b className="font-semibold">{cls.text}</b>{cls.code === 'FTU' ? ' (first-time user)' : cls.code === 'FTB' ? ' (first-time buyer)' : ''}</Note>}
          {form.purchase_kind === 'used' && owner && <Note tone="warn" action={<button type="button" className={lightButton} onClick={() => update(formForCase('tractor_refinance'))}>Change to Refinance</button>}>The RC is already in this customer&rsquo;s name. If they own the tractor and want a loan on it, that is a refinance.</Note>}
          {form.purpose === 'refinance' && owner === false && <Note tone="warn">The RC is in the name of {rcText(tr.rc?.data, 'owner_name')}, not this customer. Ask who owns the tractor. You can go on; our team checks it.</Note>}
          <ReportStatus tr={tr} />
        </div>
      </section>

      <section className="min-w-0 space-y-4 border-t border-[#EEF2F6] pt-5">
        <div>
          <h3 className="text-[15px] font-semibold text-[#0B1E36] md:text-lg md:font-medium md:text-[#0F2338]">Guarantor</h3>
          <p className="mt-0.5 text-[13px] text-[#64748B] md:text-[#5B6B7C]">Some lenders ask for one. A family member is best.</p>
        </div>
        <Choice label="Is there a guarantor? *" options={YES_NO} value={form.has_guarantor} error={errors.has_guarantor} onChange={v => update({ has_guarantor: v as TractorForm['has_guarantor'] })} />
        {form.has_guarantor === 'No' && form.applicant.residence === 'Rented' && <Note tone="info">The customer lives in a rented house. Some lenders will ask for a guarantor. You can go on; our team tells you if one is needed.</Note>}
        {form.has_guarantor === 'Yes' && (
          <Grid>
            <MobileField tr={tr} w="guarantor" />
            <PanField tr={tr} w="guarantor" />
            <Select label="Relationship *" options={RELATIONSHIPS.map(r => ({ value: r, label: r }))} value={form.guarantor.relationship} error={errors['guarantor.relationship']} onChange={v => setPerson('guarantor', { relationship: v })} />
            <Choice label="Guarantor house *" options={RESIDENCE} value={form.guarantor.residence} error={errors['guarantor.residence']} onChange={v => setPerson('guarantor', { residence: v as Person['residence'] })} />
          </Grid>
        )}
        {form.has_guarantor === 'Yes' && <ReportStatus tr={tr} w="guarantor" />}
      </section>
    </>
  );
}

// ---------- Screen 2: Address and tractor ----------

function AddressCard({ tr, w }: { tr: Tractor; w: Who }) {
  const { form, errors, setPerson } = tr;
  const p = form[w];
  const mine = w === 'applicant';
  const personal = mine ? tr.report?.full?.personal || {} : {};
  const list = (v: unknown): string[] => [...new Set((Array.isArray(v) ? v : []).map(String).map(s => s.trim()).filter(Boolean))].slice(0, 5);
  const emails = [...new Set(list(personal.emailVariations).map(e => e.toLowerCase()))], addresses = list(personal.addressVariations);
  const age = ageOf(p.dob);
  return (
    <Card title={mine ? 'Customer\u2019s address' : 'Guarantor\u2019s address'} hint={[p.name, age != null && `${age} years`, p.residence === 'Rented' ? 'rented house' : p.residence ? 'own house' : ''].filter(Boolean).join(' · ')}
      action={!mine && form.applicant.address ? <button type="button" className={lightButton} onClick={tr.copyAddress}>Same as customer</button> : undefined}>
      <Grid>
        {/* As the Used Car page: the credit report's addresses in a dropdown. The district comes only from the pincode. */}
        <PickOrType wide label={mine ? 'Current address *' : 'Guarantor address *'} typeLabel="House, village / ward and area *" value={p.address} options={addresses} error={errors[`${w}.address`]}
          onPick={a => { const read = readAddress(a); tr.changePincode(w, read.pincode || '', { address: a, city: '', state: read.state || '' }); }} onType={v => setPerson(w, { address: v })} />
        <Input label="Pincode" value={p.pincode} inputMode="numeric" error={errors[`${w}.pincode`]} hint="District and state come by themselves" onChange={v => tr.changePincode(w, v)} />
        <Input label="District / city" value={p.city} error={errors[`${w}.city`]} onChange={v => setPerson(w, { city: v })} />
        <Select label="State" options={STATES.map(s => ({ value: s, label: s }))} value={p.state} error={errors[`${w}.state`]} onChange={v => setPerson(w, { state: v })} />
        <Input label="Landmark (optional)" value={p.landmark} onChange={v => setPerson(w, { landmark: v })} />
        {mine && <Decimal label="Years at this address" value={p.years_at_residence} error={errors['applicant.years_at_residence']} hint="6 months = 0.5" onChange={v => setPerson(w, { years_at_residence: v })} />}
        <PickOrType label="Email (optional)" typeLabel="Enter email" type="email" value={p.email} options={emails} error={errors[`${w}.email`]} onPick={e => setPerson(w, { email: e })} onType={v => setPerson(w, { email: v })} />
      </Grid>
    </Card>
  );
}

const loanLine = (a: Account) => [a.account_type, a.open_date && `opened ${a.open_date}`, a.sanctioned_amount && `sanctioned ${rupees(a.sanctioned_amount)}`, a.current_balance != null && `balance ${rupees(a.current_balance)}`].filter(Boolean).join(' · ');

export function TractorStep({ tr }: { tr: Tractor }) {
  const { form, errors, update } = tr;
  const rc = tr.rc?.data;
  const t = (...keys: string[]) => rcText(rc, ...keys);
  const value = tr.valuation;
  const alerts = rcAlerts(rc);
  const age = tractorAge(rc);
  const rcModel = !!t('maker_model', 'model_name');
  return (
    <>
      <AddressCard tr={tr} w="applicant" />
      {form.has_guarantor === 'Yes' && <AddressCard tr={tr} w="guarantor" />}

      <Card title={form.purchase_kind === 'new' ? 'New tractor' : `Tractor ${form.vehicle_number}`} hint={form.purchase_kind === 'new' ? 'From the dealer quotation' : rc ? (rc.source === 'ocr_fallback' ? 'Read from the RC photo: check every detail' : 'From the registration record. Match it with the RC in hand.') : 'RC details are pending: fill in what the customer says'}>
        {rc && (
          <>
            <Facts rows={[
              ['Tractor', [t('maker_description', 'maker_name'), t('maker_model', 'model_name')].filter(Boolean).join(' ')], ['Owner', t('owner_name')], ['Age', age != null ? `${age} years` : tr.rc?.vehicleAge],
              ['Registration', tr.rcCheck.registration === 'commercial' ? 'Commercial' : tr.rcCheck.registration === 'agricultural' ? 'Agricultural' : ''], ['Loan on this tractor', tr.financed ? `Yes, ${t('financer') || 'lender not named'}` : 'No'], ['RC status', t('rc_status')],
            ]} />
            {alerts.length > 0 && <div className="mt-4"><Note tone="warn">{alerts.join(' ')} Tell the customer to get this done. You can go on.</Note></div>}
            {form.purchase_kind === 'used' && tr.financed && <div className="mt-3"><Note tone="info">The seller still has a loan on this tractor. The closing letter (NOC) is needed before the sale.</Note></div>}
            <details className="mt-4 rounded-[14px] border border-[#DFE7EF] px-4 py-3">
              <summary className="cursor-pointer text-[13px] font-medium">All RC details</summary>
              <div className="mt-4"><Facts rows={[
                ['Vehicle class', t('vehicle_class', 'vehicle_class_desc', 'vehicle_category_description')], ['Category', t('vehicle_category')], ['Manufactured', t('manufacturing_date_formatted', 'manufacturing_date', 'manufacture_date', 'maker_year')],
                ['Registered', t('registration_date')], ['Owner serial', t('owner_number')], ['Chassis number', t('vehicle_chasi_number', 'chassis_number')], ['Engine number', t('vehicle_engine_number', 'engine_number')],
                ['Fuel', t('fuel_type')], ['Insurance valid till', t('insurance_upto', 'insurance_valid_upto')], ['Tax paid till', t('tax_upto', 'tax_paid_upto')],
              ]} /></div>
            </details>
          </>
        )}
        <div className={`${rc ? 'mt-5 border-t border-[#E9E9E6] pt-5' : ''} space-y-4`}>
          <Grid>
            {!rcModel && <PickOrType label="Make" typeLabel="Enter make" value={form.make} options={TRACTOR_MAKES} error={errors.make} onPick={v => update({ make: v })} onType={v => update({ make: v })} />}
            {!rcModel && <Input label="Model" value={form.model} error={errors.model} onChange={v => update({ model: v })} />}
            <Input label="Tractor HP" value={form.hp} inputMode="numeric" error={errors.hp} hint="Written on the quotation, RC or the tractor" onChange={v => update({ hp: digits(3)(v) })} />
            {form.purchase_kind === 'new' && <Input label="Dealer name (optional)" value={form.dealer} onChange={v => update({ dealer: v })} />}
            {hasRc(form) && <Input label="Engine hours (optional)" value={form.engine_hours} inputMode="numeric" error={errors.engine_hours} onChange={v => update({ engine_hours: digits(6)(v) })} />}
          </Grid>
          <Choice label="Implements with it (optional)" options={IMPLEMENTS.map(i => ({ value: i, label: i }))} value={form.implements} onChange={v => update({ implements: toggle(form.implements, v) })} />
          {hasRc(form) && (
            <>
              {value.status === 'loading' && <Busy>Getting the tractor value...</Busy>}
              {value.source === 'service' && <Facts rows={[['Tractor value', rupees(value.value)], ['Source', 'Valuation service. The lender may give another value.']]} />}
              {value.source !== 'service' && value.status !== 'loading' && (
                <>
                  {value.status !== 'idle' && <Note tone="warn" action={value.status === 'failed' && <button type="button" className={smallButton} onClick={tr.getValuation}>Try again</button>}>{value.status === 'none' ? 'The valuation service has no value for this tractor.' : 'The tractor value could not be fetched.'} Enter it from a valuation report if the customer has one, or go on: our team gets it.</Note>}
                  <Grid><Money label="Value from a valuation report (optional)" value={form.manual_value} error={errors.manual_value} onChange={v => update({ manual_value: v })} /></Grid>
                </>
              )}
            </>
          )}
        </div>
      </Card>

      {form.running_loan === 'Yes' && (
        <Card title="Running loan on this tractor" hint={`Choose the loan that is on this tractor.${t('financer') ? ` The RC shows ${t('financer')}.` : ''}`}>
          <div className="space-y-2.5">
            {tr.candidates.map(({ account, matches }) => {
              const on = form.linked_loan === account.account_number;
              return (
                <button key={account.account_number} type="button" role="radio" aria-checked={on} onClick={() => update({ linked_loan: account.account_number, no_loan_reason: '' })} className={`block w-full rounded-[16px] border px-4 py-3 text-left ${on ? 'border-[#01BED9] bg-[#DFF6FA]' : 'border-[#DFE7EF] bg-white hover:bg-[#F4F8FD]'}`}>
                  <span className="flex flex-wrap items-center gap-2 text-[14px] font-medium">{account.subscriber_name || 'Lender not named'}{matches && <span className="rounded-full bg-[#DCF5E5] px-2 py-0.5 text-[11px] text-[#18744B]">Same lender as the RC</span>}</span>
                  <span className="mt-0.5 block text-[12px] text-[#696A67]">{loanLine(account)}</span>
                </button>
              );
            })}
            {tr.candidates.length === 0 && <Note tone="warn">No running vehicle loan was found in the customer&rsquo;s report. Write what the customer says below; our team checks it.</Note>}
            {tr.candidates.length > 0 && form.linked_loan && <button type="button" className={lightButton} onClick={() => update({ linked_loan: '' })}>None of these</button>}
            {!form.linked_loan && <Input label="Why is the loan not here?" value={form.no_loan_reason} error={errors.linked_loan} onChange={v => update({ no_loan_reason: v })} />}
          </div>
        </Card>
      )}
    </>
  );
}

// ---------- Screen 3: Work, land, repayment and money ----------

export function WorkStep({ tr }: { tr: Tractor }) {
  const { form, errors, update, setPerson } = tr;
  const profile = profileOf(form.profile);
  const use = tractorUseOf(form.business_type_id, form.use_id);
  const math = isPurchase(form) ? purchaseMath(form, tr.valuation.value) : null;
  const commercial = form.usage === 'COMMERCIAL' || form.usage === 'MIXED';
  const showWork = profile?.business || commercial;
  const suggested = suggestedFrequency(form.usage);
  return (
    <>
      {needsLand(form.usage) && (
        <Card title="Land and farm income" hint="Land is asked for farm use. A customer without land is not refused.">
          <div className="space-y-4">
            <Choice label="Land the customer farms" options={LAND_OWNERSHIP} value={form.land_ownership} error={errors.land_ownership} onChange={v => update({ land_ownership: v as TractorForm['land_ownership'] })} />
            <Grid>
              {form.land_ownership && form.land_ownership !== 'NONE' && <Decimal label="Land (acres)" value={form.land_acres} error={errors.land_acres} hint="1 bigha is not 1 acre: ask in acres" onChange={v => update({ land_acres: v })} />}
              {form.land_ownership && form.land_ownership !== 'NONE' && <Choice label="Water for the land" options={IRRIGATION} value={form.irrigated} onChange={v => update({ irrigated: v })} />}
              <Money label="Yearly income from farm work" value={form.annual_agri_income} error={errors.annual_agri_income} onChange={v => update({ annual_agri_income: v })} />
            </Grid>
          </div>
        </Card>
      )}

      {(showWork || profile?.experience || form.profile === 'NEW_ENTREPRENEUR') && (
        <Card title="Work and income" hint={profile?.plain}>
          <Grid>
            {showWork && <Select label="Work the tractor does" options={BUSINESS_TYPES.filter(b => form.usage !== 'COMMERCIAL' || b.business_type_id !== 'AGRICULTURE').map(b => ({ value: b.business_type_id, label: b.label }))} value={form.business_type_id} error={errors.business_type_id} onChange={v => update({ business_type_id: v })} />}
            {showWork && form.business_type_id && <Select label="Use" options={(businessType(form.business_type_id)?.usages || []).map(u => ({ value: u.usage_id, label: u.label }))} value={form.use_id} error={errors.use_id} onChange={v => update({ use_id: v })} />}
            {use?.description_required && <Input wide label="Describe the actual use" value={form.other_use_text} error={errors.other_use_text} onChange={v => update({ other_use_text: v })} />}
            {profile?.experience && <Decimal label="Years in this work" value={form.experience_years} error={errors.experience_years} hint="0 if just starting" onChange={v => update({ experience_years: v })} />}
            {form.profile === 'NEW_ENTREPRENEUR' && <Input label="What they do now" value={form.occupation} error={errors.occupation} onChange={v => update({ occupation: v })} />}
            {(commercial || form.profile === 'NEW_ENTREPRENEUR') && <Money label={commercial ? 'Monthly income from this work' : 'Monthly income now'} value={form.monthly_income} error={errors.monthly_income} onChange={v => update({ monthly_income: v })} />}
          </Grid>
          {use?.coverage_review && <div className="mt-4"><Note tone="info">Our team checks which lenders fund this use. You can go on.</Note></div>}
        </Card>
      )}

      <Card title="How the customer will pay" hint="Instalments follow the income: a quarterly or half-yearly one is never counted as a monthly EMI">
        <div className="space-y-4">
          <Choice label="Instalment plan" options={FREQUENCIES.map(f => ({ value: f.value, label: `${f.label}${f.value === suggested ? ' (suits this income)' : ''}`, hint: f.hint }))} value={form.frequency} error={errors.frequency} onChange={v => update({ frequency: v as TractorForm['frequency'] })} />
          {form.frequency && form.frequency !== 'MONTHLY' && needsLand(form.usage) && <Choice label="Harvest seasons (optional)" options={SEASONS.map(s => ({ value: s, label: s }))} value={form.seasons} onChange={v => update({ seasons: toggle(form.seasons, v) })} />}
          <Note tone="info">The lender decides the plan it allows. Nothing is approved yet.</Note>
          <Grid>
            <PickOrType label="Main bank" typeLabel="Enter bank name" value={form.primary_bank} options={BANKS} error={errors.primary_bank} onPick={v => update({ primary_bank: v })} onType={v => update({ primary_bank: v })} />
            <Choice label="Income tax return (ITR)" options={YES_NO} value={form.itr_available} error={errors.itr_available} onChange={v => update({ itr_available: v as 'Yes' | 'No' })} />
            {form.itr_available === 'Yes' && <Money label="Yearly income in the ITR" value={form.itr_income} error={errors.itr_income} onChange={v => update({ itr_income: v })} />}
          </Grid>
        </div>
      </Card>

      {form.has_guarantor === 'Yes' && (
        <Card title="Guarantor&rsquo;s income" hint={form.guarantor.name}>
          <Grid>
            <PickOrType label="Work" typeLabel="Enter work" value={form.guarantor.occupation} options={WORK} error={errors['guarantor.occupation']} onPick={v => setPerson('guarantor', { occupation: v })} onType={v => setPerson('guarantor', { occupation: v })} />
            <Money label="Monthly income" hint="0 if none" value={form.guarantor.monthly_income} error={errors['guarantor.monthly_income']} onChange={v => setPerson('guarantor', { monthly_income: v })} />
          </Grid>
        </Card>
      )}

      <Card title={isPurchase(form) ? 'Price and loan' : 'Loan amount'}>
        <Grid>
          {isPurchase(form) && <Money label={form.purchase_kind === 'new' ? 'Price on the dealer quotation' : 'Price agreed with the seller'} value={form.deal_amount} error={errors.deal_amount} onChange={v => update({ deal_amount: v })} />}
          {isPurchase(form) && <Money label="Margin money (own payment)" hint="0 if none" value={form.margin_amount} error={errors.margin_amount} onChange={v => update({ margin_amount: v })} />}
          {!isPurchase(form) && <Money label={form.running_loan === 'Yes' ? 'Amount to transfer (optional)' : 'Loan amount asked (optional)'} value={form.requested_amount} error={errors.requested_amount} onChange={v => update({ requested_amount: v })} />}
          {form.top_up === 'Yes' && <Money label="Extra money (top-up)" value={form.top_up_amount} error={errors.top_up_amount} onChange={v => update({ top_up_amount: v })} />}
        </Grid>
        {math && <div className="mt-4 rounded-[16px] bg-[#F4F8FD] p-4"><Facts rows={[['Loan needed', rupees(math.loan)], ['Margin', percent(math.marginPct)], ['Funding', percent(math.fundingPct)], ['Loan to tractor value', math.ltv == null ? 'Pending: no tractor value yet' : percent(math.ltv)]]} /></div>}
      </Card>
    </>
  );
}
