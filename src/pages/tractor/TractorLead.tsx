import { useLocation, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import ConsentModal from '@/components/ConsentModal';
import GuarantorConsentOtp from '@/components/GuarantorConsentOtp';
import type { VerificationRow } from '@/components/CustomerVerificationAside';
import LeadStepLayout from '@/components/LeadStepLayout';
import { ConfirmDetails, MapLeadPicker, StepOneActions } from '@/components/LeadStepOneExtras';
import { LeadSubmittedReceipt, PartnerFooter, PartnerSaveDraftContext } from '@/components/PartnerLeadPages';
import { useIsDesktop } from '@/hooks/use-mobile';
import { CASE_TITLE } from '@/lib/tractor/rules';
import { LeadStep, TractorStep, WorkStep } from './FormSteps';
import { CreditStep, DocumentStep, LenderStep, ReviewStep } from './FileSteps';
import { Card, Note, Select, lightButton } from './ui';
import { useTractorLead, type Tractor } from './useTractorLead';

// The 8 screens of Tractor Loan Workflow V1: the 8th, submission, is the receipt shown after Submit.
const TITLES = ['Customer verification', 'Address and tractor', 'Work, land and repayment', 'Credit report', 'Choose a lender', 'Documents', 'Check and submit'];
const STOPS = ['Customer', 'Tractor', 'Work', 'Credit report', 'Lenders', 'Documents', 'Review'] as const;
const NEXT = ['Continue', 'Next: Work and land', 'Next: Credit report', 'Find lenders', 'Next: Documents', 'Next: Check', 'Submit application'];

const done = (status: string): Omit<VerificationRow, 'label'> => ({ status, tone: 'done' });
const attention = (status: string): Omit<VerificationRow, 'label'> => ({ status, tone: 'attention' });
const pending = (status = 'Pending'): Omit<VerificationRow, 'label'> => ({ status, tone: 'pending' });

/** The left card on laptops: what has really been checked so far. */
function verificationRows(tr: Tractor): VerificationRow[] {
  const { form, report } = tr;
  const pan = form.applicant.name ? done('Verified') : tr.pan.applicant === 'failed' ? attention('Not found') : pending();
  const rc = tr.rc ? done(tr.rc.data?.source === 'ocr_fallback' ? 'Read from RC' : tr.rcCheck.level === 'ok' ? 'Verified' : 'To be checked') : tr.rcStatus === 'failed' ? attention('Not found') : tr.rcStatus === 'skipped' ? attention('Skipped') : pending();
  const creditOf = (r: Tractor['report']) => r?.status === 'done' ? done(r.score > 0 ? `Score ${r.score}` : 'Received') : r?.status === 'nohit' ? done('No history') : r?.status === 'skipped' ? attention('Skipped') : r?.status === 'failed' ? attention('Not received') : pending();
  const credit = creditOf(report);
  const guarantor = form.has_guarantor === 'No' ? done('None') : form.has_guarantor === 'Yes' ? (form.guarantor.name ? done(form.guarantor.name) : pending()) : pending();
  const lender = tr.lender ? done(tr.lender.bank_name) : tr.lenderPending ? done('Loan Ops') : pending();
  const need = tr.documents.filter(d => d.required), have = need.filter(d => tr.files[d.type]?.length || tr.savedDocs.includes(d.type)).length;
  return [
    { label: 'PAN verification', ...pan },
    ...(tr.withRc ? [{ label: 'Tractor (RC) check', ...rc }] : []),
    { label: 'Credit report', ...credit },
    { label: 'Guarantor', ...guarantor },
    ...(tr.form.has_guarantor === 'Yes' ? [{ label: 'Guarantor credit report', ...creditOf(tr.guarantorReport) }] : []),
    ...(tr.step >= 5 ? [{ label: 'Lender', ...lender }] : []),
    ...(tr.step >= 6 ? [{ label: 'Documents', ...(have === need.length ? done(`${have} of ${need.length}`) : pending(`${have} of ${need.length}`)) }] : []),
  ];
}

/** Tractor Loan: new or used purchase, refinance or balance transfer; one applicant, guarantor optional. */
export default function TractorLead() {
  const tr = useTractorLead();
  const navigate = useNavigate();
  const { state } = useLocation();
  const isDesktop = useIsDesktop();
  const { step } = tr;
  const plan = tr.caseType ? CASE_TITLE[tr.caseType] : '';
  const leave = () => navigate(state?.from || '/dashboard');
  const back = step > 1 ? tr.back : leave;

  if (tr.loading) return <div className="flex min-h-[50vh] items-center justify-center" role="status"><Loader2 className="mr-2 animate-spin" size={18} />Loading lead...</div>;
  if (tr.loadError) return <div className="mx-auto max-w-lg p-6"><Note tone="stop" action={<button type="button" className={lightButton} onClick={() => navigate('/leads-list')}>Saved drafts</button>}>{tr.loadError}</Note></div>;
  if (tr.submitted) {
    const id = tr.submitted.public_id || tr.submitted.id;
    return (
      <div className="max-md:p-4">
        <LeadSubmittedReceipt reference={tr.submitted.loan_number} caseLabel={`Tractor${plan ? `: ${plan}` : ''}`} applicant={tr.form.applicant.name} vehicle={`${[tr.make, tr.model].filter(Boolean).join(' ') || 'Tractor'}${tr.form.vehicle_number ? ` · ${tr.form.vehicle_number}` : ''}`} lender={tr.lender?.bank_name || (tr.lenderPending ? 'Loan Operations choose the lender' : '')} loanPath={id ? `/loans/${id}` : '/loans'} onAddAnother={() => window.location.assign('/add-lead?car=tractor')} />
      </div>
    );
  }

  const nextLabel = tr.busy ? 'Please wait...' : NEXT[step - 1];
  // Loan operations must name who sourced the lead, so theirs is asked first; anyone else may map it, as on the Used Car page.
  const sourcing = step === 1 && tr.isLoanOps && (
    <Card title="Sourcing">
      <Select label="Sourcing member *" value={tr.assignedTo} onChange={tr.setAssignedTo} error={tr.errors.assigned_to} options={tr.team.map(u => ({ value: String(u.id), label: u.full_name || `User ${u.id}` }))} />
    </Card>
  );
  const stepOneEnd = step === 1 && (
    <section className="min-w-0 space-y-3 border-t border-[#EEF2F6] pt-5">
      {!tr.isLoanOps && tr.team.length > 0 && <MapLeadPicker users={tr.team} value={tr.assignedTo} onChange={tr.setAssignedTo} />}
      <ConfirmDetails checked={tr.confirmed} onChange={tr.setConfirmed} error={tr.errors.confirm} compact={!isDesktop} />
      {!isDesktop && <StepOneActions onContinue={tr.next} busy={tr.busy} onSave={tr.isReapply ? undefined : tr.saveNow} saving={tr.saving} />}
    </section>
  );
  const person = tr.consentOpen ? tr.form.applicant : null;
  const stillNeeded = tr.missing.length > 0 && (
    <div role="status" className="rounded-[16px] border border-[#F3B8B2] bg-[#FEF6F5] px-4 py-3 text-[13px] text-[#7A271A]">
      <p className="font-semibold">Still needed before you go on</p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5">{tr.missing.slice(0, 6).map(t => <li key={t}>{t}</li>)}</ul>
      {tr.missing.length > 6 && <p className="mt-1.5">and {tr.missing.length - 6} more</p>}
    </div>
  );
  const phoneButtons = !isDesktop && step > 1 && (
    <div className="flex flex-col gap-2 pt-1">
      <button type="button" onClick={tr.next} disabled={tr.busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#2CC0D8] text-[15px] font-extrabold text-[#0B1E36] disabled:opacity-60">{tr.busy && <Loader2 size={16} className="animate-spin" />}{nextLabel}</button>
      <div className="flex items-center justify-between">
        <button type="button" onClick={back} className="h-10 px-2 text-sm font-semibold text-[#475569]">&larr; Back</button>
        {!tr.isReapply && <button type="button" onClick={tr.saveNow} disabled={tr.saving} className="h-10 px-2 text-sm font-semibold text-[#0E7490] disabled:opacity-50">{tr.saving ? 'Saving...' : 'Save draft'}</button>}
      </div>
    </div>
  );
  return (
    <PartnerSaveDraftContext.Provider value={tr.isReapply ? null : { onSave: tr.saveNow, saving: tr.saving }}>
      <div data-tractor-step={step}>
        {/* As admin's Used Car page: the customer's OTP, in the popup. */}
        <ConsentModal
          isOpen={!!person}
          onClose={tr.closeConsent}
          onSuccess={tr.consentDone}
          mobile={person?.mobile || ''}
          pan={person?.pan}
          customerName={person?.name}
          associateName={tr.user?.name || tr.user?.phone || 'Our Associate'}
        />
        {/* The guarantor's own consent: an OTP to their phone, no link. */}
        <GuarantorConsentOtp isOpen={tr.guarantorConsentOpen} name={tr.form.guarantor.name} mobile={tr.form.guarantor.mobile} pan={tr.form.guarantor.pan} onClose={tr.closeGuarantorConsent} onSuccess={tr.guarantorConsentDone} />
        <LeadStepLayout
          title={TITLES[step - 1]}
          step={step}
          stops={STOPS}
          onBack={back}
          isDesktop={isDesktop}
          aside={{ name: tr.form.applicant.name, mobile: tr.form.applicant.mobile, caseLabel: plan ? `Tractor - ${plan}` : 'Tractor Loan', rows: verificationRows(tr) }}
          chip={tr.missing.length ? 'Details pending' : 'Details ready'}
          chipDone={!tr.missing.length}
          bottom={<>{stillNeeded}{phoneButtons}</>}
        >
          {/* Locked while a check runs, so its answer always belongs to what is on the screen. */}
          <fieldset disabled={tr.busy} className="min-w-0 space-y-5 md:space-y-6">
            {sourcing}
            {step === 1 && <LeadStep tr={tr} />}
            {stepOneEnd}
            {step === 2 && <TractorStep tr={tr} />}
            {step === 3 && <WorkStep tr={tr} />}
            {step === 4 && <CreditStep tr={tr} />}
            {step === 5 && <LenderStep tr={tr} />}
            {step === 6 && <DocumentStep tr={tr} />}
            {step === 7 && <ReviewStep tr={tr} />}
          </fieldset>
        </LeadStepLayout>
        {isDesktop && <PartnerFooter onBack={back} onNext={tr.next} nextLabel={nextLabel} nextDisabled={tr.busy} />}
      </div>
    </PartnerSaveDraftContext.Provider>
  );
}
