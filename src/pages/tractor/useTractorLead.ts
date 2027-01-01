import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { isRcFinanced } from '@/lib/caseTypeRules';
import { clearUnsavedLead, readUnsavedLead, startFreshIfNewMark, writeUnsavedLead } from '@/lib/unsavedLead';
import {
  EMPTY_FORM, TRACTOR_LOAN_CASE_LABEL, USAGE_MASTER_VERSION, businessType, caseTypeOf, changeForm, classification, formForCase, fullAddress, hasRc, instalmentsPerYear,
  isIndividualPan, isMobile, isPurchase, isVehicleNumber, loanCandidates, monthlyIncomeOf, offerKey, parseDate, profileOf, purchaseMath, rcText, requestedAmount, reviewReasons,
  step1Errors, step2Errors, step3Errors, tractorAge, tractorCaseTypeOf, tractorDocuments, tractorRcCheck, tractorUseOf, type Errors, type Guarantor, type TractorForm,
} from '@/lib/tractor/rules';
import * as api from '@/lib/tractor/api';
import type { Lender, RcAnswer, Report, Who } from '@/lib/tractor/api';

type Lookup = 'idle' | 'loading' | 'failed';
type ServiceValue = { vehicle: string; status: 'loading' | 'done' | 'none' | 'failed'; value: number | null; raw?: unknown };
type PickedLender = {
  bank_id: number | string; bank_name: string; logoUrl?: string | null; branch_id?: number | string; branchName?: string; distance_km?: number | null;
  salesManagerName?: string; salesManagerMobile?: string; areaManagerName?: string; areaManagerMobile?: string;
  policy_status: 'PENDING'; requested_amount: number | null;
  /** Everything the choice depended on; a different value means it must be made again. */
  offer_key: string;
};
type Submitted = { id: number | string; public_id?: string; loan_number?: string };

const message = (err: unknown) => (err instanceof Error && err.message ? err.message : 'Something went wrong. Please try again.');
const isoDate = (value: string) => {
  if (/^\d{4}$/.test(value)) return `${value}-01-01`;
  const d = parseDate(value);
  return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null;
};
const mergeForm = (saved: Partial<TractorForm> | undefined): TractorForm => ({
  ...EMPTY_FORM, ...saved,
  applicant: { ...EMPTY_FORM.applicant, ...saved?.applicant },
  guarantor: { ...EMPTY_FORM.guarantor, ...saved?.guarantor },
});
const asObject = (v: unknown) => { if (typeof v !== 'string') return v as Record<string, unknown> | null; try { return JSON.parse(v); } catch { return null; } };

export const missingText = (key: string, text: string) => (/^applicant\b/.test(key) ? `Customer: ${text}` : /^guarantor\b/.test(key) ? `Guarantor: ${text}` : text);

/** State, checks and saving of the Tractor Loan flow. The screens only draw it. */
export function useTractorLead() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const { state } = useLocation();
  const isLoanOps = user?.role === 'loan_operations';

  const reapplyLoanId = params.get('reapply_loan_id') || '';
  const reapplyLeadId = params.get('reapply_lead_id') || '';
  const isReapply = !!(reapplyLoanId || reapplyLeadId);
  const [openId] = useState(() => {
    const inLink = params.get('leadId') || '';
    if (inLink || isReapply) return inLink;
    startFreshIfNewMark('tractor', Number(state?.newLead) || 0);
    return readUnsavedLead('tractor', user?.id)?.leadId || '';
  });
  const leadId = useRef(openId);
  // The lead's number id: the consent link is tied to it (the public id is not accepted there).
  const numericLeadId = useRef('');
  // A consent link went out in this visit, or the saved lead has one out or answered: the customer's mobile, PAN and
  // tractor number are then locked, because the consent is for exactly those details (as on the Used Car page).
  const [linkSent, setLinkSent] = useState(false);
  const [leadConsentStage, setLeadConsentStage] = useState('');
  const sourceId = useRef('');

  const [step, setStep] = useState(1);
  const [form, setForm] = useState<TractorForm>(() => changeForm(EMPTY_FORM, formForCase(tractorCaseTypeOf(params.get('case_type')))));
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
  const [reports, setReports] = useState<Partial<Record<Who, Report>>>({});
  const [reportBusy, setReportBusy] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  // The guarantor's own consent: an OTP to their phone, then their credit report.
  const [guarantorConsentOpen, setGuarantorConsentOpen] = useState(false);
  const [guarantorBusy, setGuarantorBusy] = useState(false);
  const [serviceValue, setServiceValue] = useState<ServiceValue | null>(null);
  const [picked, setPicked] = useState<PickedLender | null>(null);
  const [lenderPendingChosen, setLenderPendingChosen] = useState(false);
  const [files, setAllFiles] = useState<Record<string, File[]>>({});
  const [savedDocs, setSavedDocs] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState<Submitted | null>(null);

  const latest = useRef(form);
  latest.current = form;

  // ----- Answers that belong to the current form only -----
  const caseType = caseTypeOf(form);
  const withRc = hasRc(form);
  const rc = withRc && rcAnswer?.key === form.vehicle_number ? rcAnswer : null;
  const rcStatus = withRc && rcLookup.vehicle === form.vehicle_number ? rcLookup.status : 'idle';
  const report = (() => { const r = reports.applicant; return r?.key === api.reportKey(form.applicant) && api.isFresh(r) ? r : undefined; })();
  const withGuarantor = form.has_guarantor === 'Yes';
  const guarantorReport = (() => { const r = reports.guarantor; return withGuarantor && r?.key === api.reportKey(form.guarantor) && api.isFresh(r) ? r : undefined; })();
  const rcCheck = tractorRcCheck(rc?.data);
  const financed = !!rc && isRcFinanced(rc.data, rc.financeStatus);
  const candidates = loanCandidates(report?.accounts || [], rcText(rc?.data, 'financer'));

  const fromService = withRc && serviceValue?.vehicle === form.vehicle_number ? serviceValue : null;
  const typedValue = Number(form.manual_value) || 0;
  const valuation = form.purchase_kind === 'new'
    ? { status: 'idle' as const, value: Number(form.deal_amount) || null, source: Number(form.deal_amount) ? 'quotation' : '' }
    : { status: fromService?.status || 'idle', value: fromService?.value ?? (typedValue || null), source: fromService?.value ? 'service' : typedValue ? 'manual' : '' };

  const documents = tractorDocuments(form, { financed });
  const key = offerKey(form, valuation.value, [report?.status, report?.score]);
  const lender = picked?.offer_key === key ? picked : null;

  // ----- Lenders (step 5) -----
  const search = { address: fullAddress(form.applicant), pincode: form.applicant.pincode, state: form.applicant.state, case_type: caseType };
  const lenders = useQuery({ queryKey: ['tractor-lenders', search], queryFn: ({ signal }) => api.searchLenders(search, signal), enabled: step === 5 && !!caseType, staleTime: 5 * 60_000, retry: false });
  const serviceable = (lenders.data || []).filter(l => l.is_serviceable !== false);
  // Tractor Loan is new: when no lender has it set up here, the case goes to our team to pick one.
  const noLenderHere = lenders.isSuccess && serviceable.length === 0;
  const lenderPending = noLenderHere && lenderPendingChosen;

  const review = [...reviewReasons(form, { rc: rc?.data, rcSkipped: rcStatus === 'skipped', valuation: valuation.value, valueSource: valuation.source, financed, report: report?.status || '', lenderPending }),
    ...(withGuarantor && guarantorReport?.status !== 'done' && guarantorReport?.status !== 'nohit' ? ['Guarantor credit report is not available.'] : [])];

  const errorsOf = (n: number): Errors => {
    if (n === 1) {
      const e = step1Errors(form);
      if (isLoanOps && !openId && !assignedTo) e.assigned_to = 'Choose the sourcing member';
      if (!confirmed) e.confirm = 'Tick the box to confirm the details';
      if (withRc && rc && rcCheck.level === 'stop') e.vehicle = rcCheck.message;
      if (withRc && isVehicleNumber(form.vehicle_number) && !rc && rcStatus !== 'skipped') e.rc = 'Tractor details are needed';
      if (!report || report.status === 'failed') e.report = 'Credit report is needed. Press Try again, or go on without it';
      if (withGuarantor && (!guarantorReport || guarantorReport.status === 'failed')) e['guarantor.report'] = 'Credit report is needed. Press Try again, or go on without it';
      return e;
    }
    if (n === 2) return step2Errors(form, { hasRcModel: !!rcText(rc?.data, 'maker_model', 'model_name'), financed, loanCandidates: candidates.length });
    if (n === 3) return step3Errors(form);
    if (n === 5) return lender || lenderPending ? {} : { lender: noLenderHere ? 'Tick "Send to Loan Operations" to go on' : 'Choose a lender' };
    if (n === 6) return Object.fromEntries(documents.filter(d => d.required && !files[d.type]?.length && !savedDocs.includes(d.type)).map(d => [`doc.${d.type}`, 'Required']));
    return {};
  };
  // Step 1 shows every question at once, as the Used Car step 1.
  const errors: Errors = tried[step] ? errorsOf(step) : {};
  const missing = [...new Set(Object.entries(errors).filter(([k]) => !k.startsWith('doc.') && !(k === 'report' && !report) && !(k === 'guarantor.report' && !guarantorReport)).map(([k, text]) => missingText(k, text)))];

  // ----- Changing the form -----
  const update = (patch: Partial<TractorForm>) => setForm(f => changeForm(f, patch));
  const setPerson = (w: Who, patch: Partial<Guarantor>) => setForm(f => changeForm(f, { [w]: { ...f[w], ...patch } } as Partial<TractorForm>));

  const verifiedPan = useRef<Record<Who, string>>({ applicant: '', guarantor: '' });
  const checkPan = async (w: Who, number: string) => {
    setPan(s => ({ ...s, [w]: 'loading' }));
    try {
      const found = await api.verifyPan(number);
      if (latest.current[w].pan !== number) return;
      const other = verifiedPan.current[w] && verifiedPan.current[w] !== number;
      setPerson(w, { ...(other ? { email: '', address: '', landmark: '', city: '', state: '', pincode: '', years_at_residence: '' } : {}), name: found.name, dob: found.dob });
      setPan(s => ({ ...s, [w]: 'idle' }));
    } catch (err) {
      if (latest.current[w].pan !== number) return;
      setPanError(s => ({ ...s, [w]: message(err) }));
      setPan(s => ({ ...s, [w]: 'failed' }));
    }
  };
  const changePan = (w: Who, value: string) => {
    const next = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    if (next === form[w].pan) return;
    if (form[w].name) verifiedPan.current[w] = form[w].pan;
    setPerson(w, { pan: next, name: '', dob: '' });
    setPan(s => ({ ...s, [w]: 'idle' }));
    if (isIndividualPan(next)) checkPan(w, next);
  };
  const readPan = async (w: Who, file: File) => {
    const number = form[w].pan;
    setPan(s => ({ ...s, [w]: 'loading' }));
    try {
      const found = await api.readPanCard(file, number);
      if (latest.current[w].pan !== number) return;
      setPerson(w, { pan: found.pan || number, name: found.name, dob: found.dob });
      setFiles(w === 'applicant' ? 'pan_card' : 'guarantor_pan_card', [file]);
      setPan(s => ({ ...s, [w]: 'idle' }));
      toast.success('PAN card read. Please check the name.');
    } catch (err) {
      setPanError(s => ({ ...s, [w]: message(err) }));
      setPan(s => ({ ...s, [w]: 'failed' }));
    }
  };
  const changePincode = async (w: Who, value: string, patch: Partial<Guarantor> = {}) => {
    const pincode = value.replace(/\D/g, '').slice(0, 6);
    if (pincode === form[w].pincode && !Object.keys(patch).length) return;
    setPerson(w, { ...patch, pincode });
    if (!/^[1-9]\d{5}$/.test(pincode)) return;
    const place = await api.placeOfPincode(pincode);
    if (place && latest.current[w].pincode === pincode) setPerson(w, place);
  };
  const copyAddress = () => { const { address, landmark, city, state, pincode } = form.applicant; setPerson('guarantor', { address, landmark, city, state, pincode }); };

  // ----- RC (used, refinance, balance transfer) -----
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
  // Looked up once typing stops, so a half-typed number is never searched (and paid for).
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
      if (found.key !== number) { update({ vehicle_number: found.key }); toast.success(`Tractor number corrected to ${found.key}, as printed on the RC.`); }
      setRcAnswer(found);
      setRcLookup({ vehicle: found.key, status: 'idle' });
    } catch (err) {
      setRcLookup({ vehicle: number, status: 'failed', error: message(err) });
    }
  };
  const skipRc = () => setRcLookup({ vehicle: form.vehicle_number, status: 'skipped' });

  const getValuation = async () => {
    if (!withRc || !form.vehicle_number || fromService?.status === 'loading' || fromService?.status === 'done') return;
    const vehicle = form.vehicle_number;
    setServiceValue({ vehicle, status: 'loading', value: null });
    let answer: ServiceValue;
    try {
      const { value, raw } = await api.fetchValuation(vehicle);
      answer = { vehicle, status: value ? 'done' : 'none', value, raw };
    } catch (err) {
      answer = { vehicle, status: (err as api.ApiError).status === 404 ? 'none' : 'failed', value: null };
    }
    setServiceValue(current => (current?.vehicle === vehicle ? answer : current));
  };

  // ----- Credit reports: the customer's own consent (link), then the guarantor's own OTP; each pull is on that person's consent. -----
  const pullReport = async (consentGiven: boolean): Promise<Report | null> => {
    setReportBusy(true);
    let next: Report;
    try {
      const answer = await api.fetchReport(form.applicant, consentGiven);
      if (answer === 'consent') { setConsentOpen(true); return null; }
      next = answer;
    } catch (err) {
      const e = err as api.ApiError;
      next = /mismatch/i.test(e.message)
        ? { key: api.reportKey(form.applicant), status: 'failed', score: 0, accounts: [], full: {}, mismatch: true, canSkip: true, error: 'The bureau has this mobile number under another PAN. Ask which number the customer gave their bank. If this is their only number, go on without the report.' }
        : { key: api.reportKey(form.applicant), status: 'failed', score: 0, accounts: [], full: {}, error: message(err), canSkip: !(e.status >= 400 && e.status < 500) };
    } finally {
      setReportBusy(false);
    }
    setReports(r => ({ ...r, applicant: next }));
    return next;
  };
  const skipReport = () => setReports(r => ({ ...r, applicant: { key: api.reportKey(form.applicant), status: 'skipped', score: 0, accounts: [], full: {}, mismatch: r.applicant?.mismatch } }));
  const pullGuarantorReport = async (consentGiven: boolean): Promise<Report | null> => {
    setGuarantorBusy(true);
    let next: Report;
    try {
      const answer = await api.fetchReport(form.guarantor, consentGiven);
      if (answer === 'consent') { setGuarantorConsentOpen(true); return null; }
      next = answer;
    } catch (err) {
      const e = err as api.ApiError;
      next = { key: api.reportKey(form.guarantor), status: 'failed', score: 0, accounts: [], full: {}, error: /mismatch/i.test(e.message) ? 'The bureau has the guarantor\u2019s mobile number under another PAN. Check the number, or go on without the report.' : message(err), canSkip: true };
    } finally {
      setGuarantorBusy(false);
    }
    setReports(r => ({ ...r, guarantor: next }));
    return next;
  };
  const skipGuarantorReport = () => setReports(r => ({ ...r, guarantor: { key: api.reportKey(form.guarantor), status: 'skipped', score: 0, accounts: [], full: {} } }));
  const retryGuarantorReport = async () => { setBusy(true); try { await pullGuarantorReport(false); } finally { setBusy(false); } };
  /** After the customer's report: the guarantor's, when there is one. Step 1 goes on once both are settled. */
  const afterCustomerReport = async () => {
    if (!withGuarantor || (guarantorReport && guarantorReport.status !== 'failed')) { setAdvance(true); return; }
    const got = await pullGuarantorReport(false);
    if (got && got.status !== 'failed') setAdvance(true);
    else if (got) showErrors();
  };
  const guarantorConsentDone = async (skipped?: boolean) => {
    setGuarantorConsentOpen(false);
    setBusy(true);
    try {
      if (skipped) { skipGuarantorReport(); setAdvance(true); return; }
      const got = await pullGuarantorReport(true);
      if (got && got.status !== 'failed') setAdvance(true);
      else if (got) showErrors();
    } finally { setBusy(false); }
  };
  const retryReport = async () => { setBusy(true); try { await pullReport(false); } finally { setBusy(false); } };
  const consentDone = async (skipped?: boolean) => {
    setConsentOpen(false);
    setBusy(true);
    try {
      if (skipped) { skipReport(); await afterCustomerReport(); return; }
      const got = await pullReport(true);
      if (got && got.status !== 'failed') await afterCustomerReport();
      else if (got) showErrors();
    } finally { setBusy(false); }
  };

  // ----- Moving between steps -----
  const [advance, setAdvance] = useState(false);
  const saveAfterMove = useRef(false);
  const goTo = (n: number) => { setStep(n); window.scrollTo(0, 0); document.querySelector('main')?.scrollTo?.(0, 0); };
  const forward = () => { saveAfterMove.current = true; goTo(step + 1); };
  const showErrors = () => {
    setTried(t => ({ ...t, [step]: true }));
    window.setTimeout(() => document.querySelector('[data-tr-error]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
  };
  useEffect(() => {
    if (!advance) return;
    setAdvance(false);
    if (Object.keys(errorsOf(1)).length) { showErrors(); return; }
    // The likeliest running loan is picked first; the user can correct it on the next step.
    if (form.running_loan === 'Yes' && !form.linked_loan && !form.no_loan_reason && candidates.length) update({ linked_loan: candidates[0].account.account_number });
    forward();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [advance]);

  const running = useRef(false);
  const next = async () => {
    if (busy || running.current) return;
    const found = errorsOf(step);
    if (step === 1) {
      delete found.report;
      delete found['guarantor.report'];
      if (Object.keys(found).length) {
        if (found.rc && rcStatus === 'idle' && isVehicleNumber(form.vehicle_number)) checkRc(form.vehicle_number);
        showErrors();
        return;
      }
      running.current = true;
      setBusy(true);
      try {
        const got = report && report.status !== 'failed' ? report : await pullReport(false);
        if (got && got.status !== 'failed') await afterCustomerReport();
        else if (got) showErrors();
      } finally { running.current = false; setBusy(false); }
      return;
    }
    if (Object.keys(found).length) { showErrors(); if (step === 5) toast.error(found.lender); return; }
    if (step === 7) { await submit(); return; }
    if (step === 2 && withRc && !valuation.value && valuation.status === 'idle') getValuation();
    forward();
  };
  const back = () => goTo(step - 1);
  // The tractor value is asked as soon as step 2 opens with a known RC.
  useEffect(() => {
    if (step === 2 && rc && !fromService) getValuation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, rc?.key]);

  const pickLender = (l: Lender) => {
    const branch = l.branches?.find(b => b.is_serviceable) || l.branches?.[0];
    setLenderPendingChosen(false);
    setPicked({
      bank_id: l.bank_id, bank_name: l.bank_name, logoUrl: l.logo_url, branch_id: branch?.branch_id, branchName: branch?.branch_name, distance_km: branch?.distance,
      salesManagerName: branch?.sales_manager_name, salesManagerMobile: branch?.sales_manager_mobile, areaManagerName: branch?.area_sales_manager_name, areaManagerMobile: branch?.area_sales_manager_mobile,
      policy_status: 'PENDING', requested_amount: requestedAmount(form), offer_key: key,
    });
  };
  const chooseLenderPending = (on: boolean) => { setLenderPendingChosen(on); if (on) setPicked(null); };
  const presented = (lenders.data || []).map((l, i) => ({ position: i + 1, bank_id: l.bank_id, bank_name: l.bank_name, is_serviceable: l.is_serviceable !== false, bre_status: 'no_policy', branch_name: l.branches?.[0]?.branch_name || null, distance_km: l.branches?.[0]?.distance ?? null }));

  const setFiles = (type: string, list: File[]) => setAllFiles(all => ({ ...all, [type]: list }));

  // ----- What is stored (stage_data.tractor): read by the server's checks and the loan page -----
  const make = rcText(rc?.data, 'maker_description', 'maker_name') || form.make;
  const model = rcText(rc?.data, 'maker_model', 'model_name') || form.model;
  const made = isoDate(rcText(rc?.data, 'manufacturing_date_formatted', 'manufacturing_date', 'manufacture_date', 'maker_year'));
  const tractorDetails = () => {
    const profile = profileOf(form.profile);
    const use = tractorUseOf(form.business_type_id, form.use_id);
    const person = (w: Who) => { const p = form[w]; return { name: p.name, mobile: p.mobile, pan: p.pan, dob: p.dob, residence: p.residence, email: p.email, address: fullAddress(p), city: p.city, state: p.state, pincode: p.pincode }; };
    const math = isPurchase(form) ? purchaseMath(form, valuation.value) : null;
    return {
      version: 1,
      case_type: caseType,
      applicant: { ...person('applicant'), years_at_residence: form.applicant.years_at_residence, primary_bank: form.primary_bank, itr_available: form.itr_available, itr_income: Number(form.itr_income) || null, credit_status: report?.status || null, credit_score: report?.score || null, credit_mismatch: report?.mismatch || undefined, credit_checked_at: report?.fetchedAt || null },
      guarantor: form.has_guarantor === 'Yes' ? { ...person('guarantor'), relationship: form.guarantor.relationship, occupation: form.guarantor.occupation, monthly_income: Number(form.guarantor.monthly_income) || 0, credit_status: guarantorReport?.status || 'not_taken', credit_score: guarantorReport?.score || null, credit_checked_at: guarantorReport?.fetchedAt || null } : null,
      profile: { ownership: form.ownership, customer_profile: form.profile, label: profile?.label || null, usage: form.usage, classification: classification(form).code, classification_text: classification(form).text, experience_years: form.experience_years === '' ? null : Number(form.experience_years), occupation: form.occupation || null },
      work: use ? { master_version: USAGE_MASTER_VERSION, business_type_id: form.business_type_id, business_type: businessType(form.business_type_id)?.label, use_id: use.usage_id, use: use.label, other_use_text: form.other_use_text || null, coverage_review: use.coverage_review } : (form.business_type_id ? { master_version: USAGE_MASTER_VERSION, business_type_id: form.business_type_id, business_type: businessType(form.business_type_id)?.label } : null),
      land: form.land_ownership ? { ownership: form.land_ownership, acres: Number(form.land_acres) || null, irrigated: form.irrigated || null } : null,
      income: { annual_agri_income: Number(form.annual_agri_income) || null, monthly_income: Number(form.monthly_income) || null, monthly_equivalent: monthlyIncomeOf(form) },
      repayment: { frequency: form.frequency, instalments_per_year: instalmentsPerYear(form.frequency), seasons: form.seasons },
      tractor: { make: make || null, model: model || null, hp: Number(form.hp) || null, dealer: form.dealer || null, engine_hours: form.engine_hours === '' ? null : Number(form.engine_hours), implements: form.implements, age_years: tractorAge(rc?.data), registration: rcCheck.registration || null, financed, value: valuation.value, value_source: valuation.source || null },
      linked_loan: candidates.find(c => c.account.account_number === form.linked_loan)?.account || null,
      no_loan_reason: form.no_loan_reason || null,
      top_up: form.top_up === 'Yes' ? { amount: Number(form.top_up_amount) || null } : null,
      purchase: math ? { deal_amount: math.deal, margin_amount: math.margin, required_loan: math.loan, margin_percent: math.marginPct, funding_percent: math.fundingPct, required_ltv: math.ltv } : (isPurchase(form) ? { deal_amount: Number(form.deal_amount) || null, margin_amount: form.margin_amount === '' ? null : Number(form.margin_amount) } : null),
      requested_amount: requestedAmount(form),
      lender_pending: lenderPending,
      review_reasons: review,
    };
  };

  const canSave = !!(form.applicant.name && isMobile(form.applicant.mobile) && caseType && (!withRc || form.vehicle_number));
  // One save at a time: two first saves together would make two leads.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const save = () => {
    const body = {
      leadId: leadId.current || undefined,
      customer_name: form.applicant.name, mobile: form.applicant.mobile, pan_number: form.applicant.pan, vehicle_number: form.vehicle_number || null, case_type: caseType,
      assignedTo: assignedTo || undefined,
      selectedEmail: form.applicant.email, selectedAddress: fullAddress(form.applicant), residenceType: form.applicant.residence, selectedLoanId: lender?.bank_name || '',
      rc_data: rc?.data || null, vehicle_age: rc?.vehicleAge || null, finance_status: rc?.financeStatus || null, manufacture_date: made, maker_name: make, model_variant_name: model,
      creditScore: report?.score || null, fullReport: report?.full || null, autoLoans: candidates.map(c => c.account),
      selectedBankDetails: lender, presented_lenders: presented.length ? presented : null,
      currentStep: step, saved_by: user?.name || user?.phone || 'Unknown',
      tractor: tractorDetails(),
      tractor_draft: { form, report, guarantorReport, rc, rcSkipped: rcStatus === 'skipped', serviceValue: fromService?.status === 'done' ? { ...fromService, raw: undefined } : null, lender },
    };
    const run = async () => {
      const saved = await api.saveDraft({ ...body, leadId: leadId.current || undefined });
      if (saved?.id != null && /^\d+$/.test(String(saved.id))) numericLeadId.current = String(saved.id);
      const id = String(saved?.public_id || saved?.id || '');
      if (id && !leadId.current) {
        leadId.current = id;
        writeUnsavedLead('tractor', user?.id, { leadId: id });
        const url = new URL(window.location.href);
        for (const name of ['case_type', 'step']) url.searchParams.delete(name);
        url.searchParams.set('car', 'tractor');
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
    if (!canSave) { toast.error('Fill the loan type, tractor number, customer mobile and PAN before saving the draft.'); return; }
    setSaving(true);
    try { await save(); toast.success('Draft saved'); } catch (err) { toast.error(message(err)); } finally { setSaving(false); }
  };
  useEffect(() => {
    if (!saveAfterMove.current) return;
    saveAfterMove.current = false;
    if (canSave && !isReapply) save().catch(err => toast.error(message(err), { id: 'tractor-draft' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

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
    if (consentReopened.current || loading || step !== 1 || leadConsentStage !== 'PENDING' || report) return;
    consentReopened.current = true;
    setConsentOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, step, leadConsentStage]);

  const team = useQuery({ queryKey: ['tractor-assignable-users', user?.role], queryFn: () => api.assignableUsers(isLoanOps), staleTime: 5 * 60_000, retry: false });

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
    if (!caseType || (!lender && !lenderPending)) return;
    running.current = true;
    setBusy(true);
    try {
      if (!created.current) {
        if (!isReapply) await save();
        const amount = requestedAmount(form);
        const t = (...keys: string[]) => rcText(rc?.data, ...keys) || null;
        const date = (...keys: string[]) => isoDate(rcText(rc?.data, ...keys));
        created.current = await api.createLoan({
          lead_id: isReapply ? undefined : leadId.current,
          reapply_from_lead_id: reapplyLeadId ? sourceId.current : undefined, reapply_from_loan_id: reapplyLoanId ? sourceId.current : undefined,
          applicant_name: form.applicant.name, customer_name: form.applicant.name, mobile: form.applicant.mobile, pan_number: form.applicant.pan, email: form.applicant.email || null, current_address: fullAddress(form.applicant),
          guarantor_name: form.has_guarantor === 'Yes' ? form.guarantor.name : null, guarantor_mobile: form.has_guarantor === 'Yes' ? form.guarantor.mobile : null,
          case_type: TRACTOR_LOAN_CASE_LABEL[caseType], vehicle_number: form.vehicle_number || null, finance_status: rc?.financeStatus || null, vehicle_age: rc?.vehicleAge || null, manufacturing_date: made,
          engine_number: t('vehicle_engine_number', 'engine_number'), chassis_number: t('vehicle_chasi_number', 'chassis_number'), owner_name: t('owner_name'), maker_name: make || null, maker_model: model || null, model_variant_name: model || null,
          fuel_type: t('fuel_type'), financer: t('financer'), registered_at: t('registered_at'), insurance_company: t('insurance_company'), insurance_valid_upto: date('insurance_upto', 'insurance_valid_upto'),
          financier_name: lender?.bank_name || null, financier_branch_name: lender?.branchName || null, financier_executive_name: lender?.salesManagerName || null, financier_executive_mobile: lender?.salesManagerMobile || null,
          financier_area_manager_name: lender?.areaManagerName || null, financier_area_manager_mobile: lender?.areaManagerMobile || null,
          // What the customer asked for. No rate, tenure or EMI: no lender has given one.
          loan_amount: amount, loan_amount_required: amount, lead_loan_amount: amount, tentative_value: valuation.value,
          profile: profileOf(form.profile)?.label, business_type: businessType(form.business_type_id)?.label || null, business_vintage: form.experience_years || null,
          itr_available: form.itr_available, annual_income_itr: form.itr_income || null,
          stage_data: { tractor: tractorDetails(), tractor_draft: { form }, selectedBankDetails: lender, presented_lenders: presented, rcData: rc?.data || null, idvData: fromService?.raw || null, residenceType: form.applicant.residence },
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
      clearUnsavedLead('tractor');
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
  const [resume, setResume] = useState(0);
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
        const draft = (saved.tractor_draft || {}) as { form?: Partial<TractorForm>; report?: Report; guarantorReport?: Report; rc?: RcAnswer | null; rcSkipped?: boolean; serviceValue?: ServiceValue | null; lender?: PickedLender | null };
        // A tractor lead made elsewhere has only its basic details.
        const basic: Partial<TractorForm> = { ...formForCase(tractorCaseTypeOf(row.case_type)), vehicle_number: row.vehicle_number || '', applicant: { ...EMPTY_FORM.applicant, name: row.customer_name || row.applicant_name || '', mobile: row.phone || row.mobile || '', pan: row.pan_number || '' } };
        setForm(mergeForm(draft.form || basic));
        setAssignedTo(String(saved.assignedTo || (isLoanOps ? row.assigned_to : '') || ''));
        if (draft.rc) setRcAnswer(draft.rc);
        if (draft.rcSkipped && draft.form?.vehicle_number) setRcLookup({ vehicle: draft.form.vehicle_number, status: 'skipped' });
        // Consent was given on this draft, so its details were confirmed then.
        if (draft.report) { setReports({ applicant: draft.report, ...(draft.guarantorReport ? { guarantor: draft.guarantorReport } : {}) }); setConfirmed(true); }
        if (draft.serviceValue) setServiceValue(draft.serviceValue);
        if (draft.lender && !isReapply) setPicked(draft.lender);
        if (!isReapply) setResume(Number(saved.currentStep) || 1);
      } catch (err) {
        if (!gone) { clearUnsavedLead('tractor'); setLoadError(message(err)); }
      } finally {
        if (!gone) setLoading(false);
      }
    })();
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!resume || loading) return;
    const open = [1, 2, 3, 5].find(n => n < resume && Object.keys(errorsOf(n)).filter(k => k !== 'report' && k !== 'guarantor.report').length);
    goTo(Math.min(resume, open ?? 6, 6));
    setResume(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resume, loading]);

  return {
    ensureConsentLead, onConsentLinkReady: () => setLinkSent(true), detailsLocked,
    user, step, form, caseType, errors, missing, confirmed, setConfirmed, update, setPerson, goTo, next, back, busy, saving, saveNow, loading, loadError, submitted, isReapply,
    pan, panError, changePan, checkPan, readPan, changePincode, copyAddress,
    withRc, rc, rcStatus, rcError: rcLookup.error || '', rcCheck, changeVehicleNumber, checkRc, readRc, skipRc, financed,
    report, reportBusy, retryReport, skipReport, consentOpen, consentDone, closeConsent: () => setConsentOpen(false),
    guarantorReport, guarantorBusy, retryGuarantorReport, skipGuarantorReport: () => { skipGuarantorReport(); }, guarantorConsentOpen, guarantorConsentDone, closeGuarantorConsent: () => setGuarantorConsentOpen(false),
    valuation, getValuation, candidates, review,
    lenders, serviceable, noLenderHere, lender, lenderPending, pickLender, chooseLenderPending, staleLender: !!picked && !lender,
    documents, files, setFiles, savedDocs,
    team: team.data || [], assignedTo, setAssignedTo, isLoanOps, make, model,
  };
}
export type Tractor = ReturnType<typeof useTractorLead>;
