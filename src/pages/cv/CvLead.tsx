import { useLocation, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import ConsentModal from '@/components/ConsentModal';
import { LeadSubmittedReceipt, PartnerCardHeading, PartnerFooter, PartnerPageHeader, PartnerSaveDraftContext } from '@/components/PartnerLeadPages';
import { StepProgress } from '@/components/VehicleVerificationCard';
import { useIsDesktop } from '@/hooks/use-mobile';
import { CV_CASE_TYPES } from '@/lib/cv/rules';
import { LeadStep, ProfileStep, VehicleStep } from './FormSteps';
import { CreditStep, DocumentStep, LenderStep, ReviewStep } from './FileSteps';
import { Card, Note, Select, lightButton } from './ui';
import { useCvLead } from './useCvLead';

const TITLES = ['Commercial vehicle loan', 'Address and vehicle', 'Income and price', 'Credit reports', 'Choose a lender', 'Documents', 'Check and submit'];
const HELP = [
  'Ask the customer the questions in blue. The app finds the rest.',
  'Where both people live, and how far the vehicle has run.',
  'What the customer earns, and what the vehicle costs.',
  'Read the short summary. There is nothing to fill here.',
  'Pick one lender for this customer.',
  'Take photos of the papers.',
  'Read everything once with the customer, then submit.',
];
const NEXT = ['Next: Address', 'Next: Income', 'Next: Credit reports', 'Find lenders', 'Next: Documents', 'Next: Check', 'Submit application'];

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

  const reportsLeft = (['applicant', 'guarantor'] as const).filter(w => !cv.report(w));
  const nextLabel = cv.busy ? 'Please wait...' : step === 1 && cv.parts === 4 && reportsLeft.length ? 'Send OTP and go on' : NEXT[step - 1];
  const person = cv.consentFor ? cv.form[cv.consentFor] : null;
  const sourcing = step === 1 && (
    <Card title={cv.isLoanOps ? 'Sourcing' : 'Give this lead to someone else? (optional)'} hint={cv.isLoanOps ? undefined : 'Leave it empty to keep it in your name'}>
      <Select label={cv.isLoanOps ? 'Sourcing member' : 'Team member'} value={cv.assignedTo} onChange={cv.setAssignedTo} error={cv.errors.assigned_to} options={cv.team.map(u => ({ value: String(u.id), label: u.full_name || `User ${u.id}` }))} />
    </Card>
  );
  return (
    <PartnerSaveDraftContext.Provider value={cv.isReapply ? null : { onSave: cv.saveNow, saving: cv.saving }}>
      <div data-cv-step={step} className={isDesktop ? 'pb-24' : 'relative min-h-screen w-full bg-[#F4F7FB] p-4 pb-8 sm:-mx-6 sm:-mt-6 sm:w-[calc(100%+3rem)] sm:p-6'}>
        {/* Two people get an OTP one after the other: say whose is asked for now. */}
        {cv.consentFor && person && (
          <p role="status" className="fixed inset-x-4 top-3 z-[110] mx-auto max-w-[400px] rounded-[16px] bg-white px-4 py-3 text-center text-[13px] shadow-lg">
            <b className="font-semibold">{cv.consentFor === 'applicant' ? 'Customer' : 'Guarantor'}: {person.name}</b>
            <span className="mt-0.5 block text-[#126878]">&ldquo;Aapke phone {person.mobile.slice(-4)} par OTP ya WhatsApp link aayega. OTP mujhe bataiye.&rdquo;</span>
          </p>
        )}
        <ConsentModal
          key={cv.consentFor || 'none'}
          isOpen={!!person}
          onClose={cv.closeConsent}
          onSuccess={cv.consentDone}
          mobile={person?.mobile || ''}
          pan={person?.pan}
          customerName={person?.name}
          associateName={cv.user?.name || cv.user?.phone || 'Our Associate'}
          hideSkipButton
        />
        <PartnerPageHeader title={TITLES[step - 1]} onBack={back} />
        <div className="mb-4 md:hidden">
          <button type="button" onClick={back} className="rounded-full border border-[#E7EEF5] bg-white px-3.5 py-1.5 text-xs font-medium">Back</button>
          <h1 className="mt-3 text-[22px] font-semibold tracking-tight text-[#0F2338]">{TITLES[step - 1]}</h1>
          <p className="mt-1 text-[14px] text-[#5B6B7C]">{HELP[step - 1]}</p>
          <StepProgress current={step} className="mt-3" />
        </div>
        <div className="mx-auto w-full max-w-[1100px] space-y-4">
          <div className="max-md:hidden rounded-[20px] border border-[#DFE7EF] bg-white px-5 py-4"><PartnerCardHeading step={step} chip={`Commercial Vehicle${plan ? ` ${plan}` : ''}`} /><p className="mt-3 text-[14px] text-[#5B6B7C]">{HELP[step - 1]}</p></div>
          {/* Locked while a check runs, so its answer always belongs to what is on the screen. */}
          <fieldset disabled={cv.busy} className="min-w-0 space-y-4">
            {cv.isLoanOps && sourcing}
            {step === 1 && <LeadStep cv={cv} />}
            {/* Optional for everybody else, so it is asked last. */}
            {!cv.isLoanOps && cv.parts === 4 && cv.team.length > 0 && sourcing}
            {step === 2 && <VehicleStep cv={cv} />}
            {step === 3 && <ProfileStep cv={cv} />}
            {step === 4 && <CreditStep cv={cv} />}
            {step === 5 && <LenderStep cv={cv} />}
            {step === 6 && <DocumentStep cv={cv} />}
            {step === 7 && <ReviewStep cv={cv} />}
          </fieldset>
          {cv.missing.length > 0 && (
            <div role="status" className="rounded-[16px] border border-[#F3B8B2] bg-[#FEF6F5] px-4 py-3 text-[13px] text-[#7A271A]">
              <p className="font-semibold">Still needed before you go on</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">{cv.missing.slice(0, 6).map(t => <li key={t}>{t}</li>)}</ul>
              {cv.missing.length > 6 && <p className="mt-1.5">and {cv.missing.length - 6} more</p>}
            </div>
          )}
          {isDesktop ? <PartnerFooter onBack={back} onNext={cv.next} nextLabel={nextLabel} nextDisabled={cv.busy} /> : (
            <div className="flex flex-col gap-2 pt-2">
              <button type="button" onClick={cv.next} disabled={cv.busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#2CC0D8] text-[15px] font-extrabold text-[#0B1E36] disabled:opacity-60">{cv.busy && <Loader2 size={16} className="animate-spin" />}{nextLabel}</button>
              <div className="flex items-center justify-between">
                <button type="button" onClick={back} className="h-10 px-2 text-sm font-semibold text-[#475569]">&larr; Back</button>
                {!cv.isReapply && <button type="button" onClick={cv.saveNow} disabled={cv.saving} className="h-10 px-2 text-sm font-semibold text-[#0E7490] disabled:opacity-50">{cv.saving ? 'Saving...' : 'Save draft'}</button>}
              </div>
            </div>
          )}
        </div>
      </div>
    </PartnerSaveDraftContext.Provider>
  );
}
