import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { isRcFinanced } from '@/lib/caseTypeRules';
import { clearUnsavedLead, readUnsavedLead, startFreshIfNewMark, writeUnsavedLead } from '@/lib/unsavedLead';
import {
  CV_LOAN_CASE_LABEL, EMPTY_FORM, dlReviewReasons, needsDrivingLicence, USAGE_MASTER_VERSION, businessType, changeForm, cvCaseTypeOf, cvDocuments, cvProfile, cvVehicleCheck, fullAddress, isIndividualPan, isMobile, isVehicleNumber,
  loanCandidates, missingText, monthlyIncomeOf, offerKey, parseDate, purchaseMath, rcText, requestedAmount, reviewReasons, step1Errors, step2Errors, step3Errors, usageLabelFor, usageOf, type CvForm, type DlCheck, type Errors, type Guarantor,
} from '@/lib/cv/rules';
import * as api from '@/lib/cv/api';
import type { Lender, RcAnswer, Report, Who } from '@/lib/cv/api';

type Reports = Partial<Record<Who, Report>>;
type Lookup = 'idle' | 'loading' | 'failed';
type ServiceValue = { vehicle: string; kilometers: string; status: 'loading' | 'done' | 'none' | 'failed'; value: number | null; raw?: unknown };
type PickedLender = {
  bank_id: number | string; bank_name: string; logoUrl?: string | null; branch_id?: number | string; branchName?: string; distance_km?: number | null;
  salesManagerName?: string; salesManagerMobile?: string; areaManagerName?: string; areaManagerMobile?: string;
  is_serviceable: true; policy_status: 'PENDING'; policy_version: null; requested_amount: number | null;
  /** Everything the choice depended on; a different value means it must be made again. */
  offer_key: string;
};
type Submitted = { id: number | string; public_id?: string; loan_number?: string };

const message = (err: unknown) => (err instanceof Error && err.message ? err.message : 'Something went wrong. Please try again.');
/** What went wrong with a report, and whether the user may go on without it. */
const reportProblem = (err: api.ApiError): Pick<Report, 'error' | 'canSkip' | 'mismatch'> => {
  if (/mismatch/i.test(err.message)) return { mismatch: true, canSkip: true, error: 'The bureau has this mobile number under another PAN. Ask which number they gave their bank and use that one. If this is their only number, go on without the report.' };
  return { error: message(err), canSkip: !(err.status >= 400 && err.status < 500) };
};
const PEOPLE = ['applicant', 'guarantor'] as const;
/** Both credit reports are taken, each on that person's own consent: the customer by the link, the guarantor by an OTP to their phone. */
const REPORT_FOR: Who[] = ['applicant', 'guarantor'];
const isoDate = (value: string) => {
  if (/^\d{4}$/.test(value)) return `${value}-01-01`;
  const monthYear = value.match(/^(\d{1,2})[-/](\d{4})$/);
  if (monthYear) return `${monthYear[2]}-${monthYear[1].padStart(2, '0')}-01`;
  const d = parseDate(value);
  return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null;
};
const mergeForm = (saved: Partial<CvForm> | undefined): CvForm => ({
  ...EMPTY_FORM, ...saved,
  applicant: { ...EMPTY_FORM.applicant, ...saved?.applicant },
  guarantor: { ...EMPTY_FORM.guarantor, ...saved?.guarantor },
  answers: { ...EMPTY_FORM.answers, ...saved?.answers },
});
const asObject = (v: unknown) => { if (typeof v !== 'string') return v as Record<string, unknown> | null; try { return JSON.parse(v); } catch { return null; } };

/** State, checks and saving of the Commercial Vehicle loan flow. The screens only draw it. */
export function useCvLead() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const { state } = useLocation();
  const isLoanOps = user?.role === 'loan_operations';

  const reapplyLoanId = params.get('reapply_loan_id') || '';
  const reapplyLeadId = params.get('reapply_lead_id') || '';
  const isReapply = !!(reapplyLoanId || reapplyLeadId);
  // The draft in the link, else the one saved earlier in this tab (unless a product card asked for a new lead).
  const [openId] = useState(() => {
    const inLink = params.get('leadId') || '';
    if (inLink || isReapply) return inLink;
    startFreshIfNewMark('cv', Number(state?.newLead) || 0);
    return readUnsavedLead('cv', user?.id)?.leadId || '';
  });
  const leadId = useRef(openId);
  // The lead's number id: the consent link is tied to it (the public id is not accepted there).
  const numericLeadId = useRef('');
  // A consent link went out in this visit, or the saved lead has one out or answered: the customer's mobile, PAN and
  // vehicle are then locked, because the consent is for exactly those details (as on the Used Car page).
  const [linkSent, setLinkSent] = useState(false);
  const [leadConsentStage, setLeadConsentStage] = useState('');
  // The server copies the old documents by this number, not by the id in the link.
  const sourceId = useRef('');

  const [step, setStep] = useState(1);
  const [form, setForm] = useState<CvForm>(() => (params.get('case_type') ? changeForm(EMPTY_FORM, { case_type: cvCaseTypeOf(params.get('case_type')) }) : EMPTY_FORM));
  const [assignedTo, setAssignedTo] = useState('');
  // The Used Car confirm tick on step 1.
  const [confirmed, setConfirmed] = useState(false);
  const [tried, setTried] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(!!openId || isReapply);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  const [pan, setPan] = useState<Record<Who, Lookup>>({ applicant: 'idle', guarantor: 'idle' });
  const [panError, setPanError] = useState<Record<Who, string>>({ applicant: '', guarantor: '' });
  const [rcAnswer, setRcAnswer] = useState<RcAnswer | null>(null);
  const [rcLookup, setRcLookup] = useState<{ vehicle: string; status: Lookup | 'skipped'; error?: string }>({ vehicle: '', status: 'idle' });
  const [reports, setReports] = useState<Reports>({});
  const [reportBusy, setReportBusy] = useState<Who | null>(null);
  const [consentFor, setConsentFor] = useState<Who | null>(null);
  const [serviceValue, setServiceValue] = useState<ServiceValue | null>(null);
  const [picked, setPicked] = useState<PickedLender | null>(null);
  const [lenderPendingChosen, setLenderPendingChosen] = useState(false);
  const [files, setAllFiles] = useState<Record<string, File[]>>({});
  const [savedDocs, setSavedDocs] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState<Submitted | null>(null);
  // Driving licence answer, for this licence number and this customer only.
  const [dlAnswer, setDlAnswer] = useState<{ key: string; data: DlCheck } | null>(null);
  const [dlLookup, setDlLookup] = useState<{ key: string; status: Lookup; error?: string }>({ key: '', status: 'idle' });

  // Late answers are matched against what is in the form now.
  const latest = useRef(form);
  latest.current = form;

  // ----- Answers that belong to the current form only -----
  const rc = rcAnswer?.key === form.vehicle_number ? rcAnswer : null;
  const rcStatus = rcLookup.vehicle === form.vehicle_number ? rcLookup.status : 'idle';
  const reportOf = (w: Who, from: Reports = reports): Report | undefined => (from[w]?.key === api.reportKey(form[w]) && api.isFresh(from[w]) ? from[w] : undefined);
  const dlKey = `${form.dl_number}|${form.applicant.pan}`;
  const dl = needsDrivingLicence(form.sub_profile) && dlAnswer?.key === dlKey ? dlAnswer.data : null;
  const dlStatus = dlLookup.key === dlKey ? dlLookup.status : 'idle';
  const vehicle = cvVehicleCheck(rc?.data);
  const financed = !!rc && isRcFinanced(rc.data, rc.financeStatus);
  const applicantReport = reportOf('applicant');
  const candidates = useMemo(() => loanCandidates(applicantReport?.accounts || [], rcText(rc?.data, 'financer'), rcText(rc?.data, 'registration_date')), [applicantReport, rc]);

  const fromService = serviceValue && serviceValue.vehicle === form.vehicle_number && serviceValue.kilometers === form.kilometers ? serviceValue : null;
  const typedValue = Number(form.manual_value) || 0;
  const valuation = {
    status: fromService?.status || 'idle',
    value: fromService?.value ?? (typedValue || null),
    source: fromService?.value ? 'service' : typedValue ? 'manual' : '',
  };

  // Lenders near the customer. While none has CV set up here, the case can go to the user's Loan Operations, who choose the lender.
  const search = { address: fullAddress(form.applicant), pincode: form.applicant.pincode, state: form.applicant.state, case_type: form.case_type };
  const lenders = useQuery({ queryKey: ['cv-lenders', search], queryFn: ({ signal }) => api.searchLenders(search, signal), enabled: step === 5, staleTime: 5 * 60_000, retry: false });
  const noLenderHere = lenders.isSuccess && !(lenders.data || []).some(l => l.is_serviceable);
  const lenderPending = noLenderHere && lenderPendingChosen;

  const documents = cvDocuments(form, { financed });
  const key = offerKey(form, valuation.value, PEOPLE.map(w => [reportOf(w)?.status, reportOf(w)?.score]));
  const lender = picked?.offer_key === key ? picked : null;
  const review = [...reviewReasons(form, { rc: rc?.data, valuation: valuation.value, valueSource: valuation.source, financed, reports: { applicant: reportOf('applicant')?.status || '', guarantor: reportOf('guarantor')?.status || '' } }),
    ...PEOPLE.filter(w => reportOf(w)?.mismatch).map(w => `The bureau has the ${w}\u2019s mobile number under another PAN.`),
    ...dlReviewReasons(form, dl),
    ...(lenderPending ? ['No lender has CV set up here: Loan Operations choose the lender.'] : [])];

  const errorsOf = (n: number): Errors => {
    if (n === 1) {
      const e = step1Errors(form);
      if (isLoanOps && !openId && !assignedTo) e.assigned_to = 'Choose the sourcing member';
      if (!confirmed) e.confirm = 'Tick the box to confirm the details';
      if (rc && vehicle.level === 'stop') e.vehicle = vehicle.message;
      if (!rc && rcStatus !== 'skipped') e.rc = 'Vehicle details are needed';
      for (const w of REPORT_FOR) { const r = reportOf(w); if (!r || r.status === 'failed') e[`report.${w}`] = 'Credit report is needed. Press Try again, or go on without it'; }
      return e;
    }
    if (n === 2) return step2Errors(form, { financed, hasBodyType: !!rcText(rc?.data, 'body_type'), loanCandidates: candidates.length });
    if (n === 3) return step3Errors(form);
    if (n === 5) return lender || lenderPending ? {} : { lender: noLenderHere ? 'Tick "Send to Loan Operations" to go on' : 'Choose a lender' };
    if (n === 6) return Object.fromEntries(documents.filter(d => d.required && !files[d.type]?.length && !savedDocs.includes(d.type)).map(d => [`doc.${d.type}`, 'Required']));
    return {};
  };
  // Step 1 shows every question at once, as the Used Car step 1.
  const errors: Errors = tried[step] ? errorsOf(step) : {};
  const missing = [...new Set(Object.entries(errors).filter(([k]) => !k.startsWith('doc.') && !(k.startsWith('report.') && !reportOf(k.slice(7) as Who))).map(([k, text]) => missingText(k, text)))];

  // ----- Changing the form -----
  const update = (patch: Partial<CvForm>) => setForm(f => changeForm(f, patch));
  const setPerson = (w: Who, patch: Partial<Guarantor>) => setForm(f => changeForm(f, { [w]: { ...f[w], ...patch } } as Partial<CvForm>));

  const checkPan = async (w: Who, number: string) => {
    setPan(s => ({ ...s, [w]: 'loading' }));
    try {
      const found = await api.verifyPan(number);
      if (latest.current[w].pan !== number) return;
      // Another person: the earlier one's address and email go.
      const other = verifiedPan.current[w] && verifiedPan.current[w] !== number;
      setPerson(w, { ...(other ? { email: '', address: '', landmark: '', city: '', state: '', pincode: '', years_at_residence: '' } : {}), name: found.name, dob: found.dob });
      setPan(s => ({ ...s, [w]: 'idle' }));
    } catch (err) {
      if (latest.current[w].pan !== number) return;
      setPanError(s => ({ ...s, [w]: message(err) }));
      setPan(s => ({ ...s, [w]: 'failed' }));
    }
  };
  const verifiedPan = useRef<Record<Who, string>>({ applicant: '', guarantor: '' });
  const changePan = (w: Who, value: string) => {
    const next = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    if (next === form[w].pan) return;
    if (form[w].name) verifiedPan.current[w] = form[w].pan;
    setPerson(w, { pan: next, name: '', dob: '' });
    setPan(s => ({ ...s, [w]: 'idle' }));
    if (isIndividualPan(next)) checkPan(w, next);
  };
  /** City and state follow from the pincode; both can still be corrected. */
  const changePincode = async (w: Who, value: string, patch: Partial<Guarantor> = {}) => {
    const pincode = value.replace(/\D/g, '').slice(0, 6);
    if (pincode === form[w].pincode && !Object.keys(patch).length) return;
    setPerson(w, { ...patch, pincode });
    if (!/^[1-9]\d{5}$/.test(pincode)) return;
    const place = await api.placeOfPincode(pincode);
    if (place && latest.current[w].pincode === pincode) setPerson(w, place);
  };
  const copyAddress = () => { const { address, landmark, city, state, pincode } = form.applicant; setPerson('guarantor', { address, landmark, city, state, pincode }); };
  const readPan = async (w: Who, file: File) => {
    const number = form[w].pan;
    setPan(s => ({ ...s, [w]: 'loading' }));
    try {
      const found = await api.readPanCard(file, number);
      if (latest.current[w].pan !== number) return;
      setPerson(w, { pan: found.pan || number, name: found.name, dob: found.dob });
      // The same photo fills this person's PAN document, so it is not asked twice.
      setFiles(w === 'applicant' ? 'pan_card' : 'guarantor_pan_card', [file]);
      setPan(s => ({ ...s, [w]: 'idle' }));
      toast.success('PAN card read. Please check the name.');
    } catch (err) {
      setPanError(s => ({ ...s, [w]: message(err) }));
      setPan(s => ({ ...s, [w]: 'failed' }));
    }
  };

  const checkRc = async (number: string) => {
    setRcLookup({ vehicle: number, status: 'loading' });
    try {
      const found = await api.lookupRc(number, latest.current.applicant.mobile);
      if (latest.current.vehicle_number !== number) return;
      setRcAnswer(found);
      setRcLookup({ vehicle: number, status: 'idle' });
    } catch (err) {
      if (latest.current.vehicle_number === number) setRcLookup({ vehicle: number, status: 'failed', error: message(err) });
    }
  };
  // Looked up once typing stops, so a number is not searched (and paid for) while it is half typed.
  const rcTimer = useRef<number>();
  useEffect(() => () => window.clearTimeout(rcTimer.current), []);
  const changeVehicleNumber = (value: string) => {
    const next = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11);
    if (next === form.vehicle_number) return;
    update({ vehicle_number: next });
    window.clearTimeout(rcTimer.current);
    if (isVehicleNumber(next) && next.length >= 8) rcTimer.current = window.setTimeout(() => checkRc(next), 900);
  };
  const readRc = async (type: 'rc_front' | 'rc_back', file: File) => {
    const number = form.vehicle_number;
    const front = type === 'rc_front' ? file : files.rc_front?.[0], back = type === 'rc_back' ? file : files.rc_back?.[0];
    setFiles(type, [file]);
    setRcLookup({ vehicle: number, status: 'loading' });
    try {
      const found = await api.readRcPhotos(front, back, number);
      if (latest.current.vehicle_number !== number) return;
      if (found.key !== number) { update({ vehicle_number: found.key }); toast.success(`Vehicle number corrected to ${found.key}, as printed on the RC.`); }
      setRcAnswer(found);
      setRcLookup({ vehicle: found.key, status: 'idle' });
    } catch (err) {
      setRcLookup({ vehicle: number, status: 'failed', error: message(err) });
    }
  };
  const skipRc = () => setRcLookup({ vehicle: form.vehicle_number, status: 'skipped' });

  /** The licence is checked against the customer's date of birth from the PAN. */
  const checkDl = async () => {
    const asked = dlKey;
    const dob = isoDate(form.applicant.dob);
    if (!dob) { setDlLookup({ key: asked, status: 'failed', error: 'The customer\u2019s date of birth is needed. Verify the PAN on step 1 first.' }); return; }
    setDlLookup({ key: asked, status: 'loading' });
    try {
      const found = await api.verifyDrivingLicence(form.dl_number, dob);
      if (`${latest.current.dl_number}|${latest.current.applicant.pan}` !== asked) return;
      setDlAnswer({ key: asked, data: found });
      setDlLookup({ key: asked, status: 'idle' });
    } catch (err) {
      setDlLookup(current => (current.key === asked ? { key: asked, status: 'failed', error: message(err) } : current));
    }
  };

  const getValuation = async () => {
    if (!Number(latest.current.kilometers) || fromService?.status === 'loading' || fromService?.status === 'done') return;
    const asked = { vehicle: form.vehicle_number, kilometers: form.kilometers };
    setServiceValue({ ...asked, status: 'loading', value: null });
    let answer: ServiceValue;
    try {
      const { value, raw } = await api.fetchValuation(asked.vehicle, asked.kilometers);
      answer = { ...asked, status: value ? 'done' : 'none', value, raw };
    } catch (err) {
      answer = { ...asked, status: (err as api.ApiError).status === 404 ? 'none' : 'failed', value: null };
    }
    setServiceValue(current => (current?.vehicle === asked.vehicle && current.kilometers === asked.kilometers ? answer : current));
  };

  // ----- Credit report: the customer's own OTP, then the pull. Nothing is asked from the bureau about the guarantor, who gives no consent. -----
  const pullReport = async (w: Who, consentGiven: boolean, known: Reports): Promise<Reports | null> => {
    const who = form[w];
    setReportBusy(w);
    let report: Report;
    try {
      const answer = await api.fetchReport(who, consentGiven);
      if (answer === 'consent') { setConsentFor(w); return null; }
      report = answer;
    } catch (err) {
      report = { key: api.reportKey(who), status: 'failed', score: 0, accounts: [], full: {}, ...reportProblem(err as api.ApiError) };
    } finally {
      setReportBusy(null);
    }
    const next = { ...known, [w]: report };
    setReports(next);
    return next;
  };
  const skipReport = (w: Who, known: Reports = reports) => {
    const next: Reports = { ...known, [w]: { key: api.reportKey(form[w]), status: 'skipped', score: 0, accounts: [], full: {}, mismatch: known[w]?.key === api.reportKey(form[w]) && known[w]?.mismatch } };
    setReports(next);
    return next;
  };
  /** Pulls what is missing. True when it is settled. */
  const settleReports = async (known: Reports): Promise<boolean> => {
    let current = known;
    for (const w of REPORT_FOR) {
      if (reportOf(w, current)) continue;
      const next = await pullReport(w, false, current);
      if (!next) return false; // The consent popup is open; it calls back.
      current = next;
    }
    const settled = REPORT_FOR.every(w => reportOf(w, current)?.status !== 'failed');
    if (!settled) showErrors();
    return settled;
  };
  const retryReport = async (w: Who) => { setBusy(true); try { await pullReport(w, false, { ...reports, [w]: undefined }); } finally { setBusy(false); } };
  const consentDone = async (skipped?: boolean) => {
    const w = consentFor;
    setConsentFor(null);
    if (!w) return;
    setBusy(true);
    try {
      const next = skipped ? skipReport(w) : await pullReport(w, true, reports);
      if (step === 1 && next && (await settleReports(next))) setAdvance(true);
    } finally { setBusy(false); }
  };

  // ----- Moving between steps -----
  const [advance, setAdvance] = useState(false);
  const saveAfterMove = useRef(false);
  const goTo = (n: number) => {
    setStep(n);
    window.scrollTo(0, 0);
    document.querySelector('main')?.scrollTo?.(0, 0);
  };
  const forward = () => { saveAfterMove.current = true; goTo(step + 1); };
  const showErrors = () => {
    setTried(t => ({ ...t, [step]: true }));
    window.setTimeout(() => document.querySelector('[data-cv-error]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
  };
  // Step 1 goes on by itself once the report is in and nothing else is open.
  useEffect(() => {
    if (!advance) return;
    setAdvance(false);
    if (Object.keys(errorsOf(1)).length) { showErrors(); return; }
    // The likeliest running loan is picked first; the user can correct it on the next step.
    if (form.case_type === 'cv_refinance' && financed && !form.linked_loan && !form.no_loan_reason && candidates.length) update({ linked_loan: candidates[0].account.account_number });
    forward();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [advance]);

  // The busy state reaches the buttons only after a render: a double click gets there first.
  const running = useRef(false);
  const next = async () => {
    if (busy || running.current) return;
    const found = errorsOf(step);
    if (step === 1) {
      delete found['report.applicant'];
      delete found['report.guarantor'];
      if (Object.keys(found).length) {
        if (found.rc && rcStatus === 'idle' && isVehicleNumber(form.vehicle_number)) checkRc(form.vehicle_number);
        showErrors();
        return;
      }
      running.current = true;
      setBusy(true);
      try { if (await settleReports(reports)) setAdvance(true); } finally { running.current = false; setBusy(false); }
      return;
    }
    if (Object.keys(found).length) {
      showErrors();
      if (step === 5) toast.error('Choose a lender to go on.');
      return;
    }
    if (step === 7) { await submit(); return; }
    // Leaving the kilometres box asks for the value; this covers Enter and a restored draft. The answer may come a step later.
    if (step === 2 && !valuation.value && valuation.status === 'idle') getValuation();
    forward();
  };
  const back = () => goTo(step - 1);

  // ----- Lenders -----
  const pickLender = (l: Lender) => {
    const branch = l.branches?.find(b => b.is_serviceable) || l.branches?.[0];
    setLenderPendingChosen(false);
    setPicked({
      bank_id: l.bank_id, bank_name: l.bank_name, logoUrl: l.logo_url, branch_id: branch?.branch_id, branchName: branch?.branch_name, distance_km: branch?.distance,
      salesManagerName: branch?.sales_manager_name, salesManagerMobile: branch?.sales_manager_mobile, areaManagerName: branch?.area_sales_manager_name, areaManagerMobile: branch?.area_sales_manager_mobile,
      is_serviceable: true, policy_status: 'PENDING', policy_version: null, requested_amount: requestedAmount(form), offer_key: key,
    });
  };
  const chooseLenderPending = (on: boolean) => { setLenderPendingChosen(on); if (on) setPicked(null); };
  const presented = (lenders.data || []).map((l, i) => ({ position: i + 1, bank_id: l.bank_id, bank_name: l.bank_name, is_serviceable: !!l.is_serviceable, bre_status: 'no_policy', branch_name: l.branches?.[0]?.branch_name || null, distance_km: l.branches?.[0]?.distance ?? null, logo_url: l.logo_url || null }));

  const setFiles = (type: string, list: File[]) => setAllFiles(all => ({ ...all, [type]: list }));

  // ----- What is stored -----
  /** The CV answers in one place (stage_data.cv): read by the server's checks and by the loan page. */
  const cvDetails = () => {
    const profile = cvProfile(form.sub_profile);
    const usage = usageOf(form.business_type_id, form.usage_id);
    const personOut = (w: Who) => {
      const p = form[w], r = reportOf(w);
      return { name: p.name, mobile: p.mobile, pan: p.pan, dob: p.dob, residence: p.residence, email: p.email, address: fullAddress(p), city: p.city, state: p.state, pincode: p.pincode, credit_status: r?.status || (w === 'guarantor' ? 'not_taken' : null), credit_mismatch: r?.mismatch || undefined, credit_score: r?.score || null, credit_checked_at: r?.fetchedAt || null };
    };
    return {
      version: 1,
      case_type: form.case_type,
      applicant: { ...personOut('applicant'), years_at_residence: form.applicant.years_at_residence, primary_bank: form.primary_bank, itr_available: form.itr_available, itr_income: Number(form.itr_income) || null, monthly_income: monthlyIncomeOf(form) ?? null },
      guarantor: { ...personOut('guarantor'), relationship: form.guarantor.relationship, occupation: form.guarantor.occupation, monthly_income: Number(form.guarantor.monthly_income) || 0 },
      profile: { ownership_stage: form.ownership_stage, sub_profile: form.sub_profile, label: profile?.label || null, fleet_count: Number(form.fleet_count) || null, fleet_categories: form.fleet_categories, answers: Object.fromEntries((profile?.questions || []).map(q => [q, form.answers[q]])) },
      usage: usage ? { master_version: USAGE_MASTER_VERSION, business_type_id: form.business_type_id, business_type: businessType(form.business_type_id)?.label, usage_id: usage.usage_id, usage: usage.label, usage_heading: usageLabelFor(form.case_type), other_usage_text: form.other_usage_text || null, usage_mode: form.usage_mode || null, coverage_review: usage.coverage_review } : null,
      vehicle: { kilometers: Number(form.kilometers) || null, body_type: rcText(rc?.data, 'body_type') || form.body_type || null, financed, value: valuation.value, value_source: valuation.source || null },
      linked_loan: candidates.find(c => c.account.account_number === form.linked_loan)?.account || null,
      no_loan_reason: form.no_loan_reason || null,
      purchase: form.case_type === 'cv_purchase' ? { deal_amount: Number(form.deal_amount) || null, margin_amount: form.margin_amount === '' ? null : Number(form.margin_amount), ...(({ loan, marginPct, fundingPct, ltv }) => ({ required_loan: loan, margin_percent: marginPct, funding_percent: fundingPct, required_ltv: ltv }))(purchaseMath(form, valuation.value) || { loan: null, marginPct: null, fundingPct: null, ltv: null }) } : null,
      requested_amount: requestedAmount(form),
      driving_licence: needsDrivingLicence(form.sub_profile) ? { dl_number: form.dl_number || null, verified: !!dl, ...(dl ? { name: dl.name, state: dl.state, valid_upto: dl.valid_upto, transport_valid_upto: dl.transport_valid_upto, vehicle_classes: dl.vehicle_classes, transport: dl.transport, valid: dl.valid } : {}) } : null,
      review_reasons: review,
      lender_pending: lenderPending,
    };
  };
  const make = rcText(rc?.data, 'maker_description', 'maker_name'), model = rcText(rc?.data, 'maker_model', 'model_name');
  const made = isoDate(rcText(rc?.data, 'manufacturing_date_formatted', 'manufacturing_date', 'manufacture_date', 'maker_year'));

  const canSave = !!(form.applicant.name && isMobile(form.applicant.mobile) && form.vehicle_number && form.case_type);
  // One save at a time: two first saves together would make two leads.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const save = () => {
    const body = {
      leadId: leadId.current || undefined,
      customer_name: form.applicant.name, mobile: form.applicant.mobile, pan_number: form.applicant.pan, vehicle_number: form.vehicle_number, case_type: form.case_type,
      assignedTo: assignedTo || undefined,
      selectedEmail: form.applicant.email, selectedAddress: fullAddress(form.applicant), residenceType: form.applicant.residence, selectedLoanId: lender?.bank_name || '',
      rc_data: rc?.data || null, vehicle_age: rc?.vehicleAge || null, finance_status: rc?.financeStatus || null, manufacture_date: made, maker_name: make, model_variant_name: model,
      kilometers: form.kilometers || null,
      // Shown on the lead page, as for Used Car: the applicant's report only.
      creditScore: reportOf('applicant')?.score || null, fullReport: reportOf('applicant')?.full || null, autoLoans: candidates.map(c => c.account),
      selectedBankDetails: lender, presented_lenders: presented.length ? presented : null,
      currentStep: step, saved_by: user?.name || user?.phone || 'Unknown',
      cv: cvDetails(),
      cv_draft: { form, reports: Object.fromEntries(PEOPLE.map(w => [w, reportOf(w)])), rc, rcSkipped: rcStatus === 'skipped', serviceValue: fromService?.status === 'done' ? { ...fromService, raw: undefined } : null, lender, dl: dl ? dlAnswer : null },
    };
    const run = async () => {
      const saved = await api.saveDraft({ ...body, leadId: leadId.current || undefined });
      if (saved?.id != null && /^\d+$/.test(String(saved.id))) numericLeadId.current = String(saved.id);
      const id = String(saved?.public_id || saved?.id || '');
      if (id && !leadId.current) {
        leadId.current = id;
        writeUnsavedLead('cv', user?.id, { leadId: id });
        // So a refresh opens this draft.
        const url = new URL(window.location.href);
        for (const name of ['case_type', 'step']) url.searchParams.delete(name);
        url.searchParams.set('car', 'cv');
        url.searchParams.set('leadId', id);
        window.history.replaceState(window.history.state, '', url.toString());
      }
    };
    const job = queue.current.catch(() => undefined).then(run);
    queue.current = job;
    return job;
  };
  const saveNow = async () => {
    if (saving) return;
    if (!canSave) { toast.error('Fill the case type, vehicle number, customer mobile and PAN before saving the draft.'); return; }
    setSaving(true);
    try { await save(); toast.success('Draft saved'); } catch (err) { toast.error(message(err)); } finally { setSaving(false); }
  };
  useEffect(() => {
    if (!saveAfterMove.current) return;
    saveAfterMove.current = false;
    if (canSave && !isReapply) save().catch(err => toast.error(message(err), { id: 'cv-draft' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // ----- Submit -----
  const created = useRef<Submitted | null>(null);
  const uploaded = useRef(new Set<File>());
  const submit = async () => {
    // Every step is checked again: an edit made from the review can open an earlier one.
    const open = [1, 2, 3, 5, 6].find(n => Object.keys(errorsOf(n)).length);
    if (open) {
      setTried(t => ({ ...t, [open]: true }));
      goTo(open);
      toast.error(open === 5 ? 'The details changed. Choose the lender again.' : 'Something is missing here. Please complete it.');
      return;
    }
    if (!form.case_type || (!lender && !lenderPending)) return;
    running.current = true;
    setBusy(true);
    try {
      // The application is tied to its saved lead, so pressing Submit twice never makes two.
      if (!created.current) {
        if (!isReapply) await save();
        const amount = requestedAmount(form);
        const t = (...keys: string[]) => rcText(rc?.data, ...keys) || null;
        const date = (...keys: string[]) => isoDate(rcText(rc?.data, ...keys));
        created.current = await api.createLoan({
          lead_id: isReapply ? undefined : leadId.current,
          reapply_from_lead_id: reapplyLeadId ? sourceId.current : undefined, reapply_from_loan_id: reapplyLoanId ? sourceId.current : undefined,
          applicant_name: form.applicant.name, customer_name: form.applicant.name, mobile: form.applicant.mobile, pan_number: form.applicant.pan, email: form.applicant.email, current_address: fullAddress(form.applicant),
          guarantor_name: form.guarantor.name, guarantor_mobile: form.guarantor.mobile,
          case_type: CV_LOAN_CASE_LABEL[form.case_type], vehicle_number: form.vehicle_number, finance_status: rc?.financeStatus || null, vehicle_age: rc?.vehicleAge || null, manufacturing_date: made,
          engine_number: t('vehicle_engine_number', 'engine_number'), chassis_number: t('vehicle_chasi_number', 'chassis_number'), owner_name: t('owner_name'), maker_name: make, maker_model: model, model_variant_name: model,
          fuel_type: t('fuel_type'), financer: t('financer'), registered_at: t('registered_at'), insurance_company: t('insurance_company'), insurance_valid_upto: date('insurance_upto', 'insurance_valid_upto'), pucc_valid_upto: date('pucc_upto', 'pucc_valid_upto'),
          financier_name: lender?.bank_name || null, financier_branch_name: lender?.branchName || null, financier_executive_name: lender?.salesManagerName || null, financier_executive_mobile: lender?.salesManagerMobile || null,
          financier_area_manager_name: lender?.areaManagerName || null, financier_area_manager_mobile: lender?.areaManagerMobile || null,
          // What the customer asked for. No rate, tenure or EMI: no lender has given one.
          loan_amount: amount, loan_amount_required: amount, lead_loan_amount: amount, tentative_value: valuation.value,
          profile: cvProfile(form.sub_profile)?.label, business_type: businessType(form.business_type_id)?.label || null, business_vintage: form.answers.vintage_years || null,
          itr_available: form.itr_available, annual_income_itr: form.itr_income || null,
          stage_data: { cv: cvDetails(), cv_draft: { form }, selectedBankDetails: lender, presented_lenders: presented, rcData: rc?.data || null, idvData: fromService?.raw || null, residenceType: form.applicant.residence },
          application_stage: 'SUBMITTED', status: 'submitted', assigned_to: assignedTo || null, sourcing_person_name: team.data?.find(u => String(u.id) === assignedTo)?.full_name || null,
        });
      }
      const loan = created.current;
      for (const doc of documents) for (const file of files[doc.type] || []) {
        if (uploaded.current.has(file)) continue;
        try { await api.uploadDocument(loan.id, doc.type, file); } catch {
          throw new Error(`The application is saved, but "${doc.section}: ${doc.label}" could not be uploaded. Press Submit again to send the remaining files.`);
        }
        uploaded.current.add(file);
      }
      clearUnsavedLead('cv');
      setSubmitted(loan);
      window.scrollTo(0, 0);
    } catch (err) {
      toast.error(message(err), { duration: 8000 });
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  // ----- Opening a saved draft, or an earlier application to apply again -----
  useEffect(() => {
    if (!loading) return;
    let gone = false;
    (async () => {
      try {
        const row = reapplyLoanId ? await api.loadLoan(reapplyLoanId) : await api.loadLead(reapplyLeadId || openId);
        if (gone) return;
        if (isReapply) {
          sourceId.current = String(row.id ?? '');
          const types = await api.savedDocumentTypes(reapplyLoanId, reapplyLeadId).catch(() => []);
          if (gone) return;
          setSavedDocs(types);
        }
        if (!isReapply && /^\d+$/.test(String(row.id ?? ''))) numericLeadId.current = String(row.id);
        if (!isReapply) setLeadConsentStage(String(row.consent_stage || '').toUpperCase());
        const saved = asObject(row.stage_data) || {};
        const draft = (saved.cv_draft || {}) as { form?: Partial<CvForm>; reports?: Reports; rc?: RcAnswer | null; rcSkipped?: boolean; serviceValue?: ServiceValue | null; lender?: PickedLender | null; dl?: { key: string; data: DlCheck } | null };
        // A CV lead made elsewhere has only its basic details.
        const basic: Partial<CvForm> = { case_type: cvCaseTypeOf(row.case_type), vehicle_number: row.vehicle_number || '', applicant: { ...EMPTY_FORM.applicant, name: row.customer_name || row.applicant_name || '', mobile: row.phone || row.mobile || '', pan: row.pan_number || '' } };
        setForm(mergeForm(draft.form || basic));
        setAssignedTo(String(saved.assignedTo || (isLoanOps ? row.assigned_to : '') || ''));
        if (draft.rc) setRcAnswer(draft.rc);
        if (draft.rcSkipped && draft.form?.vehicle_number) setRcLookup({ vehicle: draft.form.vehicle_number, status: 'skipped' });
        // Consent was given on this draft, so its details were confirmed then.
        if (draft.reports) { setReports(draft.reports); setConfirmed(true); }
        if (draft.serviceValue) setServiceValue(draft.serviceValue);
        if (draft.dl) setDlAnswer(draft.dl);
        if (draft.lender && !isReapply) setPicked(draft.lender);
        if (!isReapply) setResume(Number(saved.currentStep) || 1);
      } catch (err) {
        if (!gone) { clearUnsavedLead('cv'); setLoadError(message(err)); }
      } finally {
        if (!gone) setLoading(false);
      }
    })();
    return () => { gone = true; };
    // Runs once, for the draft in the link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The saved step, or the first one before it that is not complete. Files are not in a draft, so it never opens after documents.
  const [resume, setResume] = useState(0);
  useEffect(() => {
    if (!resume || loading) return;
    const open = [1, 2, 3, 5].find(n => n < resume && Object.keys(errorsOf(n)).length);
    goTo(Math.min(resume, open ?? 6, 6));
    setResume(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resume, loading]);

  /** Saves the draft when it is not saved yet and returns the lead's number id, so the consent link belongs to it. */
  const ensureConsentLead = async (): Promise<string | null> => {
    if (numericLeadId.current) return numericLeadId.current;
    if (isReapply || !canSave) return null;
    try { await save(); return numericLeadId.current || null; } catch { return null; }
  };
  const detailsLocked = linkSent || leadConsentStage === 'PENDING' || leadConsentStage === 'RECEIVED';
  // A draft whose consent link is still out opens on the same live link (as on the Used Car page).
  const consentReopened = useRef(false);
  useEffect(() => {
    if (consentReopened.current || loading || step !== 1 || leadConsentStage !== 'PENDING' || reportOf('applicant')) return;
    consentReopened.current = true;
    setConsentFor('applicant');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, step, leadConsentStage]);

  const team = useQuery({ queryKey: ['cv-assignable-users', user?.role], queryFn: () => api.assignableUsers(isLoanOps), staleTime: 5 * 60_000, retry: false });

  return {
    ensureConsentLead, onConsentLinkReady: () => setLinkSent(true), detailsLocked,
    user, step, form, errors, missing, confirmed, setConfirmed, update, setPerson, goTo, next, back, busy, saving, saveNow, loading, loadError, submitted, isReapply,
    pan, panError, changePan, checkPan, readPan, changePincode, copyAddress,
    rc, rcStatus, rcError: rcLookup.error || '', changeVehicleNumber, checkRc, readRc, skipRc, vehicle, financed,
    report: (w: Who) => reportOf(w), reportBusy, retryReport, skipReport: (w: Who) => { skipReport(w); }, consentFor, consentDone, closeConsent: () => setConsentFor(null),
    valuation, getValuation, candidates, review,
    dl, dlStatus, dlError: dlLookup.error || '', checkDl,
    lenders, lender, pickLender, noLenderHere, lenderPending, chooseLenderPending, staleLender: !!picked && !lender,
    documents, files, setFiles, savedDocs,
    team: team.data || [], assignedTo, setAssignedTo, isLoanOps, make, model,
  };
}
export type Cv = ReturnType<typeof useCvLead>;
