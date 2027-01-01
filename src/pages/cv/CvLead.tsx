import { useLocation, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import ConsentModal from '@/components/ConsentModal';
import GuarantorConsentOtp from '@/components/GuarantorConsentOtp';
import type { VerificationRow } from '@/components/CustomerVerificationAside';
import LeadStepLayout from '@/components/LeadStepLayout';
import { ConfirmDetails, MapLeadPicker, StepOneActions } from '@/components/LeadStepOneExtras';
import { LeadSubmittedReceipt, PartnerFooter, PartnerSaveDraftContext } from '@/components/PartnerLeadPages';
import { useIsDesktop } from '@/hooks/use-mobile';
import { CV_CASE_TYPES } from '@/lib/cv/rules';
import { LeadStep, ProfileStep, VehicleStep } from './FormSteps';
import { CreditStep, DocumentStep, LenderStep, ReviewStep } from './FileSteps';
import { Card, Note, Select, lightButton } from './ui';
import { useCvLead, type Cv } from './useCvLead';

const TITLES = ['Customer verification', 'Address and vehicle', 'Income and price', 'Credit reports', 'Choose a lender', 'Documents', 'Check and submit'];
const STOPS = ['Customer', 'Vehicle', 'Income', 'Credit report', 'Lenders', 'Documents', 'Review'] as const;
const NEXT = ['Continue', 'Next: Income', 'Next: Credit reports', 'Find lenders', 'Next: Documents', 'Next: Check', 'Submit application'];

const done = (status: string): Omit<VerificationRow, 'label'> => ({ status, tone: 'done' });
const attention = (status: string): Omit<VerificationRow, 'label'> => ({ status, tone: 'attention' });
const pending = (status = 'Pending'): Omit<VerificationRow, 'label'> => ({ status, tone: 'pending' });

/** The left card on laptops: what has really been checked so far. */
function verificationRows(cv: Cv): VerificationRow[] {
  const { form } = cv;
  const report = cv.report('applicant');
  const pan = form.applicant.name ? done('Verified') : cv.pan.applicant === 'failed' ? attention('Not found') : pending();
  const rc = cv.rc ? done(cv.rc.data?.source === 'ocr_fallback' ? 'Read from RC' : cv.vehicle.level === 'ok' ? 'Verified' : 'To be checked') : cv.rcStatus === 'failed' ? attention('Not found') : cv.rcStatus === 'skipped' ? attention('Skipped') : pending();
  const creditOf = (r: ReturnType<Cv['report']>) => r?.status === 'done' ? done(r.score > 0 ? `Score ${r.score}` : 'Received') : r?.status === 'nohit' ? done('No history') : r?.status === 'skipped' ? attention('Skipped') : r?.status === 'failed' ? attention('Not received') : pending();
  const credit = creditOf(report);
  const guarantor = form.guarantor.name ? done(form.guarantor.name) : cv.pan.guarantor === 'failed' ? attention('Not found') : pending();
  const need = cv.documents.filter(d => d.required), have = need.filter(d => cv.files[d.type]?.length || cv.savedDocs.includes(d.type)).length;
  return [
    { label: 'PAN verification', ...pan },
    { label: 'Vehicle (RC) check', ...rc },
    { label: 'Credit report', ...credit },
    { label: 'Guarantor PAN', ...guarantor },
    { label: 'Guarantor credit report', ...creditOf(cv.report('guarantor')) },
    ...(cv.step >= 5 ? [{ label: 'Lender', ...(cv.lender ? done(cv.lender.bank_name) : cv.lenderPending ? done('Loan Ops') : pending()) }] : []),
    ...(cv.step >= 6 ? [{ label: 'Documents', ...(have === need.length ? done(`${have} of ${need.length}`) : pending(`${have} of ${need.length}`)) }] : []),
  ];
}

/** Commercial Vehicle Loan: used CV, purchase or refinance, one applicant and one guarantor. */
export default function CvLead() {
  const cv = useCvLead();
  const navigate = useNavigate();
  const { state } = useLocation();
  const isDesktop = useIsDesktop();
  const { step } = cv;
  const plan = CV_CASE_TYPES.find(c => c.value === cv.form.case_type)?.label;
  const leave = () => navigate(state?.from || '/dashboard');
  const back = step > 1 ? cv.back : leave;

  if (cv.loading) return <div className="flex min-h-[50vh] items-center justify-center" role="status"><Loader2 className="mr-2 animate-spin" size={18} />Loading lead...</div>;
  if (cv.loadError) return <div className="mx-auto max-w-lg p-6"><Note tone="stop" action={<button type="button" className={lightButton} onClick={() => navigate('/leads-list')}>Saved drafts</button>}>{cv.loadError}</Note></div>;
  if (cv.submitted) {
    const id = cv.submitted.public_id || cv.submitted.id;
    return (
      <div className="max-md:p-4">
        <LeadSubmittedReceipt reference={cv.submitted.loan_number} caseLabel={`Commercial Vehicle${plan ? ` ${plan}` : ''}`} applicant={cv.form.applicant.name} vehicle={`${[cv.make, cv.model].filter(Boolean).join(' ') || 'Vehicle'} · ${cv.form.vehicle_number}`} lender={cv.lender?.bank_name || ''} loanPath={id ? `/loans/${id}` : '/loans'} onAddAnother={() => window.location.assign('/add-lead?car=cv')} />
      </div>
    );
  }

  const nextLabel = cv.busy ? 'Please wait...' : NEXT[step - 1];
  // The customer gives consent by the link; the guarantor by an OTP to their own phone.
  const person = cv.consentFor === 'applicant' ? cv.form.applicant : null;
  const guarantor = cv.form.guarantor;
  // Loan operations must name who sourced the lead, so theirs is asked first; anyone else may map it, as on the Used Car page.
  const sourcing = step === 1 && cv.isLoanOps && (
    <Card title="Sourcing">
      <Select label="Sourcing member *" value={cv.assignedTo} onChange={cv.setAssignedTo} error={cv.errors.assigned_to} options={cv.team.map(u => ({ value: String(u.id), label: u.full_name || `User ${u.id}` }))} />
    </Card>
  );
  const stepOneEnd = step === 1 && (
    <section className="min-w-0 space-y-3 border-t border-[#EEF2F6] pt-5">
      {!cv.isLoanOps && cv.team.length > 0 && <MapLeadPicker users={cv.team} value={cv.assignedTo} onChange={cv.setAssignedTo} />}
      <ConfirmDetails checked={cv.confirmed} onChange={cv.setConfirmed} error={cv.errors.confirm} compact={!isDesktop} />
      {!isDesktop && <StepOneActions onContinue={cv.next} busy={cv.busy} onSave={cv.isReapply ? undefined : cv.saveNow} saving={cv.saving} />}
    </section>
  );
  const stillNeeded = cv.missing.length > 0 && (
    <div role="status" className="rounded-[16px] border border-[#F3B8B2] bg-[#FEF6F5] px-4 py-3 text-[13px] text-[#7A271A]">
      <p className="font-semibold">Still needed before you go on</p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5">{cv.missing.slice(0, 6).map(t => <li key={t}>{t}</li>)}</ul>
      {cv.missing.length > 6 && <p className="mt-1.5">and {cv.missing.length - 6} more</p>}
    </div>
  );
  const phoneButtons = !isDesktop && step > 1 && (
    <div className="flex flex-col gap-2 pt-1">
      <button type="button" onClick={cv.next} disabled={cv.busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#2CC0D8] text-[15px] font-extrabold text-[#0B1E36] disabled:opacity-60">{cv.busy && <Loader2 size={16} className="animate-spin" />}{nextLabel}</button>
      <div className="flex items-center justify-between">
        <button type="button" onClick={back} className="h-10 px-2 text-sm font-semibold text-[#475569]">&larr; Back</button>
        {!cv.isReapply && <button type="button" onClick={cv.saveNow} disabled={cv.saving} className="h-10 px-2 text-sm font-semibold text-[#0E7490] disabled:opacity-50">{cv.saving ? 'Saving...' : 'Save draft'}</button>}
      </div>
    </div>
  );
  return (
    <PartnerSaveDraftContext.Provider value={cv.isReapply ? null : { onSave: cv.saveNow, saving: cv.saving }}>
      <div data-cv-step={step}>
        {/* As admin's Used Car page: the customer's OTP, in the popup. */}
        <ConsentModal
          key={cv.consentFor || 'none'}
          isOpen={!!person}
          onClose={cv.closeConsent}
          onSuccess={cv.consentDone}
          mobile={person?.mobile || ''}
          pan={person?.pan}
          customerName={person?.name}
          associateName={cv.user?.name || cv.user?.phone || 'Our Associate'}
        />
        <GuarantorConsentOtp isOpen={cv.consentFor === 'guarantor'} name={guarantor.name} mobile={guarantor.mobile} pan={guarantor.pan} onClose={cv.closeConsent} onSuccess={cv.consentDone} />
        <LeadStepLayout
          title={TITLES[step - 1]}
          step={step}
          stops={STOPS}
          onBack={back}
          isDesktop={isDesktop}
          aside={{ name: cv.form.applicant.name, mobile: cv.form.applicant.mobile, caseLabel: plan ? `Commercial Vehicle - ${plan}` : 'Commercial Vehicle Loan', rows: verificationRows(cv) }}
          chip={cv.missing.length ? 'Details pending' : 'Details ready'}
          chipDone={!cv.missing.length}
          bottom={<>{stillNeeded}{phoneButtons}</>}
        >
          {/* Locked while a check runs, so its answer always belongs to what is on the screen. */}
          <fieldset disabled={cv.busy} className="min-w-0 space-y-5 md:space-y-6">
            {sourcing}
            {step === 1 && <LeadStep cv={cv} />}
            {stepOneEnd}
            {step === 2 && <VehicleStep cv={cv} />}
            {step === 3 && <ProfileStep cv={cv} />}
            {step === 4 && <CreditStep cv={cv} />}
            {step === 5 && <LenderStep cv={cv} />}
            {step === 6 && <DocumentStep cv={cv} />}
            {step === 7 && <ReviewStep cv={cv} />}
          </fieldset>
        </LeadStepLayout>
        {isDesktop && <PartnerFooter onBack={back} onNext={cv.next} nextLabel={nextLabel} nextDisabled={cv.busy} />}
      </div>
    </PartnerSaveDraftContext.Provider>
  );
}
