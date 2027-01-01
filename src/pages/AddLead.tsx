import { API_URL, getAuthHeaders } from '@/lib/api';
import React, { useState, useEffect, useRef } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronDown, Loader2, Link as LinkIcon, Car, CreditCard, User, Info, AlertTriangle, CheckCircle, Tag, RefreshCw, X, UserPlus, Check } from 'lucide-react';
import { toast } from 'sonner';
import { pickValidatedFile, pickValidatedFiles } from '@/lib/fileValidation';
import PartnerCreditReport from '@/components/PartnerCreditReport';
import LinkLoanFinderStep from '@/components/LinkLoanFinderStep';
import { NEW_CAR_DOCS, NEW_CAR_DOC_ALIASES, newCarDocumentChecklist } from '@/lib/newCarDocuments';
import ConsentModal from '@/components/ConsentModal';
import VehicleRejectionDialog from '@/components/VehicleRejectionDialog';
import CustomerVerificationAside, { CompactVerificationSide, type VerificationRow } from '@/components/CustomerVerificationAside';
import VehicleVerificationCard, { OdometerEdit, StepProgress, type VehicleField } from '@/components/VehicleVerificationCard';
import { useAuth } from '@/contexts/AuthContext';
import JourneyHeader from '@/components/add-lead-mobile/JourneyHeader';
import JourneyRoad from '@/components/add-lead-mobile/JourneyRoad';
import { journeyProgress } from '@/components/add-lead-mobile/subScreens';
import DocumentPreview from '@/components/DocumentPreview';
import { BulkDocDrop, DocumentsAside, EmiCalculatorDialog, PartnerDocCard, type DocOption, type DocSlot } from '@/components/PartnerDocuments';
import { useIsMobile } from '@/hooks/use-mobile';
import { ALL_USED_CAR_CASE_TYPES, usedCarCaseOptions, type UsedCarCaseType } from '@/lib/caseTypeRules';
import { isRcForVehicle, vehicleRejectionReason } from '@/lib/vehicleEligibility';
import {
  areBusinessFieldsValid,
  sanitizeBusinessVintageInput,
  validateBusinessName,
  validateBusinessType,
  validateBusinessVintage,
} from '@/lib/businessValidation';
import DriveButton from '@/components/add-lead-mobile/DriveButton';
import StillNeeded from '@/components/add-lead-mobile/StillNeeded';
import { CustomerLenderAside, LeadSubmittedReceipt, LeadSummaryAside, PartnerCardHeading, PartnerFooter, PartnerNotice, PartnerPageHeader, PartnerSaveDraftContext, partnerFloatBar } from '@/components/PartnerLeadPages';
import { clearUnsavedLead, leadKindOf, readUnsavedLead, startFreshIfNewMark, writeUnsavedLead } from '@/lib/unsavedLead';
import { isCvCase } from '@/lib/cv/rules';
import { isTractorCase } from '@/lib/tractor/rules';

const inputClass = "w-full px-4 py-3.5 text-sm font-medium rounded-[16px] border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] placeholder:text-[#94A3B8] placeholder:font-normal focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#3B82F6]/20 focus:border-[#3B82F6] transition-all shadow-2xs";
const selectClass = "w-full px-4 py-3.5 text-sm font-medium rounded-[16px] border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] appearance-none focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#3B82F6]/20 focus:border-[#3B82F6] transition-all shadow-2xs pr-10 cursor-pointer";
const labelClass = "block text-xs font-semibold text-[#475569] mb-1.5 uppercase tracking-wide";

// Figma field look for the redesigned desktop pages: small label on top, plain grey box.
const partnerLabel = "block h-[18px] leading-[18px] mb-1.5 text-xs text-[#5B6B7C]";
const partnerInput = "w-full min-h-12 px-4 py-3 rounded-[12px] border border-transparent bg-[#F5F5F5] text-sm font-medium text-[#0F2338] placeholder:text-[#8A97A5] focus:outline-none focus:bg-white focus:border-[#01BED9] focus:ring-2 focus:ring-[#01BED9]/20 transition-colors";
const partnerSelect = `${partnerInput} appearance-none pr-10 cursor-pointer`;
// The same look as md: overrides, for the fields phones also use (phones keep the floating label).
const partnerBoxMd = "md:h-12 md:py-0 md:rounded-[12px] md:border-transparent md:bg-[#F5F5F5] md:font-medium md:text-[#0F2338] md:shadow-none md:focus:bg-white md:focus:border-[#01BED9] md:focus:ring-[#01BED9]/20";
const partnerLabelMd = "md:static md:order-first md:block md:h-[18px] md:leading-[18px] md:mb-1.5 md:text-xs md:font-normal md:tracking-normal md:text-[#5B6B7C]";
const partnerFileInput = "md:text-xs md:file:mr-2 md:file:px-3 md:file:py-1.5 md:file:rounded-full md:file:text-xs md:file:bg-white md:hover:file:bg-[#EDEDED]";
// The older steps' fields: phones keep their look, tablets and desktops get the Figma one.
const stepLabel = `${labelClass} md:text-[13px] md:font-normal md:normal-case md:tracking-normal md:text-[#696A67] md:mb-2`;
const stepInput = `${inputClass} md:min-h-[52px] md:rounded-[14px] md:border-transparent md:bg-[#F9F9F7] md:py-3 md:text-[#191816] md:shadow-none md:focus:border-[#01BED9] md:focus:ring-[#01BED9]/20`;
const stepFileInput = `${stepInput} md:text-xs md:file:mr-3 md:file:rounded-full md:file:border-0 md:file:bg-[#161514] md:file:px-4 md:file:py-2 md:file:text-xs md:file:font-medium md:file:text-white`;
const stepReadOnly = "w-full px-4 py-3 rounded-[16px] border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-medium text-[#0F172A] md:min-h-[52px] md:rounded-[14px] md:border-transparent md:bg-[#F9F9F7] md:text-[15px] md:text-[#191816] md:flex md:items-center";
const partnerSection = "md:rounded-[28px] md:border md:border-[#DFE7EF] md:bg-white md:p-7";
const reviewCard = "rounded-[20px] border border-[#E9E9E6] overflow-hidden";
const reviewLabel = "block mb-2 text-[13px] text-[#696A67]";
const reviewValue = "block break-words rounded-[14px] bg-[#F9F9F7] px-4 py-3 text-[15px] font-medium text-[#191816]";

// Phone and tablet look of the laptop flow (opened from the Used Car page), in the Auto Partner app
// style: an outlined box whose label sits inside it while empty and moves onto the top border (the
// line breaks behind it) once the box is tapped or filled.
const CompactLookContext = React.createContext(false);
const compactLabel = (floating: boolean, focused: boolean, leftInset = 'left-3', floatInset = 'left-2.5') =>
  `pointer-events-none absolute z-10 max-w-[calc(100%-1.5rem)] truncate transition-all duration-150 ${
    floating
      ? `${floatInset} top-0 -translate-y-1/2 bg-white px-1 text-[11px] font-semibold leading-4 ${focused ? 'text-[#0E7490]' : 'text-[#64748B]'}`
      : `${leftInset} top-1/2 -translate-y-1/2 text-sm leading-5 text-[#64748B]`
  }`;
const compactBox = (focused: boolean, error = false) =>
  `relative flex h-11 w-full items-center rounded-[10px] border bg-white transition-colors ${
    focused ? 'border-[#01BED9] ring-2 ring-[#01BED9]/15' : error ? 'border-red-400' : 'border-[#CBD5E1]'
  }`;
// Number plate / PAN tag at the start of the box, as in the Auto Partner app.
const COMPACT_TAG = { IND: 'bg-[#1B4A9C]', PAN: 'bg-[#0B1E36]' } as const;

const FloatingInput = ({
  label,
  placeholder,
  value,
  onChange,
  required = false,
  type = 'text',
  maxLength,
  error = false,
  className = '',
  tag,
  ...props
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  required?: boolean;
  type?: string;
  maxLength?: number;
  error?: boolean;
  className?: string;
  /** Phone/tablet look only: number plate or PAN tag inside the box. */
  tag?: keyof typeof COMPACT_TAG;
  [key: string]: any;
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const compact = React.useContext(CompactLookContext);
  const hasValue = value !== undefined && value !== null && String(value).trim().length > 0;
  const isFloating = isFocused || hasValue;

  if (compact) {
    return (
      // With a tag the box is a number plate: thick dark border and the tag filling its left end.
      <div className={`${compactBox(isFocused, error)} self-start ${tag ? `!border-2 ${error ? '!border-red-500' : '!border-[#0B1E36]'}` : ''}`}>
        {tag && (
          <span aria-hidden className={`flex h-full shrink-0 items-center rounded-l-[8px] px-2.5 text-[11px] font-extrabold tracking-wide text-white ${COMPACT_TAG[tag]}`}>
            {tag}
          </span>
        )}
        <input
          type={type}
          required={required}
          maxLength={maxLength}
          value={value || ''}
          onChange={onChange}
          placeholder={placeholder || ''}
          aria-label={label}
          {...props}
          // After the spread: the field's own focus/blur handlers still run.
          onFocus={(e: React.FocusEvent<HTMLInputElement>) => { setIsFocused(true); props.onFocus?.(e); }}
          onBlur={(e: React.FocusEvent<HTMLInputElement>) => { setIsFocused(false); props.onBlur?.(e); }}
          className={`h-full min-w-0 flex-1 rounded-[10px] bg-transparent pr-3 text-sm font-semibold text-[#0B1E36] outline-none ${tag ? 'pl-3 uppercase tracking-[0.12em] font-extrabold' : 'pl-3'} ${isFloating ? 'placeholder:text-[#94A3B8] placeholder:font-medium placeholder:normal-case placeholder:tracking-normal' : 'placeholder:text-transparent'} ${className}`}
        />
        <span aria-hidden className={compactLabel(isFloating, isFocused, tag ? 'left-[56px]' : 'left-3', tag ? 'left-[50px]' : 'left-2.5')}>{label}</span>
      </div>
    );
  }

  return (
    <div className="relative w-full md:flex md:flex-col md:self-start">
      <input
        type={type}
        required={required}
        maxLength={maxLength}
        value={value || ''}
        onChange={onChange}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        placeholder={placeholder || ''}
        className={`w-full px-4 ${
          isFloating ? 'pt-5 pb-1.5 text-sm font-semibold text-[#0F172A]' : 'py-3.5 text-sm font-medium text-[#0F172A]'
        } rounded-[16px] border ${
          isFocused
            ? 'border-[#829CF8] ring-2 ring-[#829CF8]/20 bg-white'
            : error
            ? 'border-red-400 bg-red-50/40 text-[#0F172A]'
            : hasValue
            ? 'border-[#CBD5E1] bg-white text-[#0F172A]'
            : 'border-[#E2E8F0] bg-[#F8FAFC]'
        } focus:outline-none transition-all shadow-2xs ${isFloating ? '' : 'max-md:placeholder:text-transparent'} ${partnerBoxMd} md:placeholder:text-[#8A97A5] ${error ? 'md:border-red-400 md:bg-red-50/40' : ''} ${className}`}
        {...props}
      />
      <label
        className={`absolute left-4 transition-all duration-200 pointer-events-none ${
          isFloating
            ? 'top-1.5 text-[10px] font-bold text-[#829CF8] tracking-wide'
            : 'top-3.5 text-sm font-medium text-[#8E9BAE]'
        } ${partnerLabelMd}`}
      >
        {label}
      </label>
    </div>
  );
};

// Phone/tablet look of a dropdown: up to three choices show as pills (as in the Auto Partner app),
// more stay a dropdown with the border label. The real select stays (hidden) for the form's checks.
const CompactChoice = ({
  label,
  value,
  onChange,
  required,
  className = '',
  children,
  asDropdown = false,
  ...props
}: {
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  required: boolean;
  className?: string;
  children: React.ReactNode;
  /** Keep the dropdown even with one to three answers (long ones such as emails and addresses). */
  asDropdown?: boolean;
} & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange' | 'required' | 'className' | 'children'>) => {
  const [isFocused, setIsFocused] = useState(false);
  const hasValue = value !== undefined && value !== null && String(value).trim().length > 0;
  const choices = React.Children.toArray(children)
    .filter((c): c is React.ReactElement<{ value?: string; children?: React.ReactNode }> => React.isValidElement(c) && c.type === 'option')
    .filter(c => String(c.props.value ?? '') !== '')
    .map(c => ({ value: String(c.props.value), text: String(c.props.children ?? c.props.value) }));
  const select = (hidden: boolean) => (
    <select
      required={required}
      value={value || ''}
      onChange={onChange}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      aria-label={label}
      aria-hidden={hidden || undefined}
      tabIndex={hidden ? -1 : undefined}
      className={hidden ? 'sr-only' : `h-full w-full appearance-none rounded-[10px] bg-transparent pl-3 pr-9 text-sm font-semibold outline-none cursor-pointer ${hasValue ? 'text-[#0B1E36]' : 'text-transparent'} ${className}`}
      {...props}
    >
      {children}
    </select>
  );

  if (!asDropdown && choices.length > 0 && choices.length <= 3) {
    return (
      // Full row on tablets, so the pills sit side by side.
      <div className="relative w-full self-start md:col-span-2" role="radiogroup" aria-label={label}>
        <span className="mb-1.5 block text-xs font-semibold text-[#475569]">{label}</span>
        <div className="flex flex-wrap gap-2">
          {choices.map(c => {
            const on = String(value) === c.value;
            return (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange({ target: { value: c.value }, currentTarget: { value: c.value } } as React.ChangeEvent<HTMLSelectElement>)}
                className={`h-9 rounded-full border px-4 text-[13px] font-semibold transition-colors ${on ? 'border-[#0B1E36] bg-[#0B1E36] text-white' : 'border-[#E2E8F0] bg-white text-[#0B1E36] hover:border-[#94A3B8]'}`}
              >
                {/* "Used Car - Refinance" → "Refinance"; a bare "Used Car" stays as it is. */}
                {c.text.replace(/^Used Car\s*-?\s*/i, '') || c.text}
              </button>
            );
          })}
        </div>
        {select(true)}
      </div>
    );
  }

  return (
    <div className={`${compactBox(isFocused)} self-start`}>
      {select(false)}
      <span aria-hidden className={compactLabel(isFocused || hasValue, isFocused)}>{label}</span>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
    </div>
  );
};

const FloatingSelect = ({
  label,
  value,
  onChange,
  required = false,
  children,
  className = '',
  ...props
}: {
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
  [key: string]: any;
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const compact = React.useContext(CompactLookContext);
  const hasValue = value !== undefined && value !== null && String(value).trim().length > 0;
  const isFloating = isFocused || hasValue;

  if (compact) {
    return (
      <CompactChoice label={label} value={value} onChange={onChange} required={required} className={className} {...props}>
        {children}
      </CompactChoice>
    );
  }

  return (
    <div className="relative w-full md:flex md:flex-col md:self-start">
      <select
        required={required}
        value={value || ''}
        onChange={onChange}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        className={`w-full px-4 ${
          isFloating ? 'pt-5 pb-1.5 text-sm font-semibold text-[#0F172A]' : 'py-3.5 text-sm font-medium text-transparent'
        } rounded-[16px] border ${
          isFocused
            ? 'border-[#829CF8] ring-2 ring-[#829CF8]/20 bg-white text-[#0F172A]'
            : hasValue
            ? 'border-[#CBD5E1] bg-white text-[#0F172A]'
            : 'border-[#E2E8F0] bg-[#F8FAFC]'
        } appearance-none focus:outline-none transition-all shadow-2xs pr-10 cursor-pointer ${partnerBoxMd} ${className}`}
        {...props}
      >
        {children}
      </select>
      <label
        className={`absolute left-4 transition-all duration-200 pointer-events-none ${
          isFloating
            ? 'top-1.5 text-[10px] font-bold text-[#829CF8] tracking-wide'
            : 'top-3.5 text-sm font-medium text-[#8E9BAE]'
        } ${partnerLabelMd}`}
      >
        {label}
      </label>
      {!hasValue && <span aria-hidden="true" className="max-md:hidden pointer-events-none absolute bottom-3.5 left-4 text-sm font-medium text-[#8A97A5]">Select</span>}
      <ChevronDown className="w-4 h-4 text-[#8E9BAE] pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 md:top-auto md:bottom-4 md:translate-y-0" />
    </div>
  );
};


// Maps a lead/loan's stored `case_type` (which can be any of several
// human-readable variants that have accumulated in the DB over time, e.g.
// "Used Car-purchase", "Used Car-Refine", "Used Car-Refinance", "Used Car
// BT/Top-up", "Purchase", "Refinance", "BT") back to this form's own
// dropdown value ('used_car_purchase' | 'used_car_refinance' |
// 'used_car_bt_topup' | 'new_car_purchase'). Substring-based (not an exact
// list) so it keeps working regardless of which exact spelling a given
// record was saved with — a strict exact-match list previously left every
// "Used Car-*" variant unmatched, falling through to the raw stored string,
// which the <select> below can't match against any of its option values,
// so a resumed draft would silently show the Case Type dropdown as blank.
const reverseCaseType = (ct: string): string => {
  const norm = (ct || '').toUpperCase();
  if (!norm) return 'used_car_bt_topup';
  if (norm.includes('REFIN')) return 'used_car_refinance';
  if (norm.includes('BT') || norm.includes('TOP-UP') || norm.includes('TOP UP') || norm.includes('TOPUP')) return 'used_car_bt_topup';
  if (norm.includes('NEW') && norm.includes('PURCHASE')) return 'new_car_purchase';
  if (norm.includes('PURCHASE')) return 'used_car_purchase';
  return ct;
};

// Case Type <select> option values; a ?case_type= URL param is only honoured if it is one of these.
const CASE_TYPE_VALUES = ['new_car_purchase', 'used_car_purchase', 'used_car_refinance', 'used_car_bt_topup'];

// Self Employed "Profile" — a single flat list of real job/profession
// types, same pattern as Find My Eligibility's Profile field. Picking one
// auto-selects the broader category (profile) and, where applicable, the
// matching subtype field (professionalSubtype / freelancerSubtype) that
// the existing step 5 Income Source Details fields already read — so
// whatever's picked here at step 1 shows up already-selected there.
const PROFILE_SUBTYPES: { label: string; profile: string; professionalSubtype?: string; freelancerSubtype?: string }[] = [
  { label: 'Business', profile: 'Business' },
  { label: 'CA', profile: 'Professional', professionalSubtype: 'CA' },
  { label: 'Doctor', profile: 'Professional', professionalSubtype: 'Doctor' },
  { label: 'Engineer', profile: 'Professional', professionalSubtype: 'Engineer' },
  { label: 'Architect', profile: 'Professional', professionalSubtype: 'Architect' },
  { label: 'IT Freelancer', profile: 'Freelancer/Agent', freelancerSubtype: 'IT Freelancer' },
  { label: 'LIC Agent', profile: 'Freelancer/Agent', freelancerSubtype: 'LIC Agent' },
  { label: 'Property Broker', profile: 'Freelancer/Agent', freelancerSubtype: 'Property Broker' },
  { label: 'Gig Worker', profile: 'Freelancer/Agent', freelancerSubtype: 'Gig Worker' },
  { label: 'Farmer', profile: 'Farmer' },
  { label: 'Other Income', profile: 'Other Income' },
];



// Used-car loan plans (the web app's case-type values) with the Auto Loans app's lines.
const USED_PLAN_INFO: Record<UsedCarCaseType, { title: string; subtitle: string }> = {
  used_car_purchase: { title: 'Used Car - Purchase', subtitle: 'The customer is buying this car from its current owner.' },
  used_car_refinance: { title: 'Used Car - Refinance', subtitle: 'Unlock cash against the car’s market value.' },
  used_car_bt_topup: { title: 'Used Car BT/Top-up', subtitle: 'Move the existing car loan to another lender, with a top-up.' },
};

// KYC documents the website requires before review (same fields and document types as the desktop form).
const KYC_DOCS = [
  { key: 'aadharFront', type: 'aadhar_front', label: 'Aadhaar Card (Front)', hint: 'Front side of the original Aadhaar card with photo, full name and UIDAI number.' },
  { key: 'aadharBack', type: 'aadhar_back', label: 'Aadhaar Card (Back)', hint: 'Back side of the original Aadhaar card showing the current address and QR code.' },
  { key: 'panCard', type: 'pan_card', label: 'PAN Card', hint: 'Clear photo or scan of the customer’s PAN card.' },
  { key: 'rcFront', type: 'rc_front', label: 'RC Copy (Front)', hint: 'Front page of the RC showing owner name and registration details.' },
  { key: 'rcBack', type: 'rc_back', label: 'RC Copy (Back)', hint: 'Back page of the RC showing hypothecation and engine / chassis details.' },
] as const;

// Reads an Aadhaar photo for display on the documents step. The route saves nothing.
type AadhaarCard = { aadhaar_number?: string; full_name?: string; dob?: string; address?: string };
const readAadhaarPhoto = (file: File): Promise<AadhaarCard | null> => {
  const body = new FormData();
  body.append('document', file);
  return fetch(`${API_URL}/kyc/aadhaar-extract-ocr`, { method: 'POST', headers: getAuthHeaders(), credentials: 'include', body })
    .then(res => res.json().then(json => (res.ok ? (json?.data as AadhaarCard) ?? null : null)))
    .catch(() => null);
};

// Reads a PAN or RC photo and checks it against the lead's details. The route saves nothing.
// null when the route could not be reached: the card then counts as not checked.
type CardRead = {
  pan_number?: string | null; full_name?: string | null; dob?: string | null;
  registration_number?: string | null; owner_name?: string | null; maker?: string | null; model?: string | null;
  fuel_type?: string | null; chassis_number?: string | null; engine_number?: string | null; financer?: string | null;
};
type CardMatch = { status: 'match' | 'mismatch' | 'unchecked'; message?: string | null };
const readCardPhoto = (kind: 'pan' | 'rc', file: File, lead: Record<string, string | undefined>): Promise<{ card: CardRead | null; match: CardMatch } | null> => {
  const body = new FormData();
  body.append('kind', kind);
  Object.entries(lead).forEach(([k, v]) => { if (v) body.append(k, String(v)); });
  body.append('document', file);
  return fetch(`${API_URL}/link-loan/read-document`, { method: 'POST', headers: getAuthHeaders(), credentials: 'include', body })
    .then(res => (res.ok ? res.json() : null))
    .then(json => (json?.success && json.match ? { card: json.card ?? null, match: json.match } : null))
    .catch(() => null);
};
const isoToDmy = (v?: string | null) => {
  const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : v || undefined;
};

// Bulk upload: asks the backend which KYC document each file is (it reads only, saves nothing),
// up to 10 files a call. Unsure or unknown files come back as null.
type IdentifiedDoc = { type: 'aadhaar' | 'pan' | 'rc' | 'unknown'; side: 'front' | 'back' | null; sure: boolean } | null;
const identifyDocumentFiles = async (files: File[]): Promise<IdentifiedDoc[]> => {
  const out: IdentifiedDoc[] = [];
  for (let i = 0; i < files.length; i += 10) {
    const chunk = files.slice(i, i + 10);
    const body = new FormData();
    chunk.forEach(f => body.append('documents', f));
    const answer = await fetch(`${API_URL}/link-loan/identify-documents`, { method: 'POST', headers: getAuthHeaders(), credentials: 'include', body })
      .then(res => (res.ok ? res.json() : null))
      .catch(() => null);
    const list = Array.isArray(answer?.files) ? answer.files : [];
    chunk.forEach((_, j) => {
      const k = list[j];
      out.push(k && k.sure && ['aadhaar', 'pan', 'rc'].includes(k.type) ? { type: k.type, side: k.side === 'back' ? 'back' : k.side === 'front' ? 'front' : null, sure: true } : null);
    });
  }
  return out;
};

// Optional documents (several files each).
const EXTRA_DOCS = [
  { key: 'customerPhoto', label: 'Customer Photo', type: 'customer_photo' },
  { key: 'drivingLicence', label: 'Driving Licence', type: 'driving_licence' },
  { key: 'lightBill', label: 'Light Bill', type: 'light_bill' },
  { key: 'bankStatement', label: 'Bank Statement', type: 'bank_statement' },
  { key: 'cheque', label: 'Cheque', type: 'cheque' },
  { key: 'incomeProof', label: 'Income Proof', type: 'income_proof' },
  { key: 'rentAgreement', label: 'Rent Agreement', type: 'rent_agreement' },
  { key: 'disbursementMemo', label: 'Disbursement Memo', type: 'disbursement_memo' },
  { key: 'insurance', label: 'Insurance', type: 'insurance' },
  { key: 'customerLedger', label: 'Customer Ledger', type: 'customer_ledger' },
  { key: 'loanTrack', label: 'Loan Track', type: 'loan_track' },
] as const;

// cols3: three fields a row on laptop (lg), for long forms.
// Header band of the phone/tablet look, as on the Leads page: back and title (the menu is in the bottom bar).
// Auto Partner app header: back, a small teal eyebrow and the step title.
// Phone/tablet look: one road stop for each page of the flow.
const COMPACT_STOPS = ['Customer', 'Vehicle', 'Credit report', 'Lenders', 'Profile', 'Documents', 'Review'] as const;
// With `step`, the Auto Partner app's road (car and stops) runs under the title, the car at that page's stop.
const CompactHeader = ({ eyebrow, title, onBack, step }: { eyebrow?: string; title: string; onBack: () => void; step?: number }) => (
  <div className="rounded-b-[28px] bg-[#E2ECF8] px-4 pt-4 pb-4 md:rounded-b-[32px] md:px-6 md:pt-6 md:pb-5">
  <div className="flex items-center gap-3">
    <button type="button" onClick={onBack} aria-label="Back" className="w-11 h-11 shrink-0 rounded-[14px] bg-white text-[#0B1E36] flex items-center justify-center shadow-sm active:scale-95 transition-transform">
      <ChevronLeft size={20} strokeWidth={2.5} />
    </button>
    <div className="min-w-0">
      {eyebrow && <p className="truncate text-[11px] font-bold uppercase tracking-[0.16em] text-[#0E7490]">{eyebrow}</p>}
      <h1 className="truncate text-lg font-extrabold uppercase tracking-wide text-[#0B1E36] md:text-xl">{title}</h1>
    </div>
  </div>
  {step != null && (
    <div className="mt-4">
      <JourneyRoad progress={(step - 1) / COMPACT_STOPS.length} stops={COMPACT_STOPS} />
    </div>
  )}
  </div>
);

const FormSection = ({ title, children, icon: Icon, stretched = false, partner = false, cols3 = false, pairs = false }: { title?: string; children: React.ReactNode, icon?: any, stretched?: boolean, partner?: boolean, cols3?: boolean, pairs?: boolean }) => {
  // pairs: in the phone/tablet look, one field a row on phones (as in the Auto Partner app), two on tablets.
  const twoUp = React.useContext(CompactLookContext) && pairs;
  return (
  <div className={`mb-6 last:mb-0 ${stretched ? 'pb-3 mb-3 border-b border-gray-200' : ''}`}>
    {title && (
      <h3 className={`text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2 ${partner ? 'md:text-lg md:font-medium md:text-[#0F2338]' : ''}`}>
        {Icon && <Icon size={15} className="text-gray-400" />}
        {title}
      </h3>
    )}
    <div className={`grid ${twoUp ? 'grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-5' : stretched ? 'grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3' : 'grid-cols-1 md:grid-cols-2 gap-4'} ${cols3 ? 'lg:grid-cols-3' : ''}`}>
      {children}
    </div>
  </div>
  );
};


type LeadFormData = {
  customer_name: string;
  mobile: string;
  vehicle_number: string;
  case_type: string;
  pan_number: string;
  car_make?: string;
  car_model?: string;
  car_variant?: string;
  city?: string;
  price?: string;
  ex_showroom_price?: string;
  car_fuel?: string;
  // Price-list breakup of the picked new car variant (road tax, insurance, TCS, price-list on-road).
  car_rto?: string;
  car_insurance?: string;
  car_tcs?: string;
  car_list_on_road?: string;
  employerType?: string;

  // Income fields
  incomeSource: string;
  companyName: string;
  designation: string;
  currentJobYears: string;
  totalWorkExp: string;
  netMonthlySalary: string;
  salaryCreditMode: string;
  salarySlipAvailable: string;
  itrAvailable: string;
  annualIncomeItr: string;
  profile: string;
  businessName: string;
  businessType: string;
  businessVintage: string;
  professionalSubtype: string;
  practiceExperience: string;
  freelancerSubtype: string;
  otherIncomeType: string;
  hasOfficeSetup?: string;
  agricultureLandOwnership?: string;
  dairyIncome?: string;
  numberOfCattles?: string;
  jamabandhiAvailable?: string;

  // New Personal fields
  maritalStatus?: string;
  spouseName?: string;
  motherName?: string;
  assignedTo?: string;

  // KYC Documents
  aadharFront?: File | null;
  aadharBack?: File | null;
  panCard?: File | null;
  rcFront?: File | null;
  rcBack?: File | null;
  customerPhoto?: File[];
  drivingLicence?: File[];
  lightBill?: File[];
  bankStatement?: File[];
  cheque?: File[];
  incomeProof?: File[];
  rentAgreement?: File[];
  disbursementMemo?: File[];
  insurance?: File[];
  customerLedger?: File[];
  loanTrack?: File[];
  additionalDocs?: File[];
  // New car loan documents
  vehicleQuotation?: File[];
  salarySlip?: File[];
  form16?: File[];
  form26as?: File[];
  itrFy2526?: File[];
  computationFy2526?: File[];
  itrFy2425?: File[];
  computationFy2425?: File[];
};

/**
 * Hides the last four characters of a bureau account number.
 *
 * Display only — the dropdown at the loan selector keys its value off the raw
 * number, and masking that would break which loan the lead is attached to.
 *
 * Left alone when masking would leave nothing to read: card numbers often
 * arrive already masked by the bureau (XXXXXXXX1234) or as just the last few
 * digits, and blanking those turns the field into nothing but X. Mirrors
 * _maskAccountNumber in the Flutter credit report screen.
 */
const maskAccountNumber = (raw: unknown): string => {
  const value = String(raw ?? '').trim();
  if (!value || value.toUpperCase() === 'N/A') return 'N/A';
  if (value.length <= 4) return value;

  const head = value.slice(0, -4);
  const readable = head.replace(/[Xx*\s-]/g, '').length;
  if (readable < 4) return value;

  return `${head}XXXX`;
};

/** Pending challans as "3 (₹4,500)", or "No" when the vehicle is clear. */
const formatPendingChallan = (challanInfo: unknown): { text: string; pending: boolean } | null => {
  if (!challanInfo || typeof challanInfo !== 'object') return null;
  const info = challanInfo as { count?: unknown; amount?: unknown };

  const count = Number(info.count) || 0;
  if (count <= 0) return { text: 'No', pending: false };

  const amount = Number(info.amount) || 0;
  if (amount <= 0) return { text: String(count), pending: true };

  return { text: `${count} (₹${amount.toLocaleString('en-IN')})`, pending: true };
};

/**
 * The scraped vehicle photo, if the valuation lookup returned one.
 *
 * n8n supplies it, and it lands on whichever object the caller passes, so the
 * same fallback chain the Flutter screen uses is applied here.
 */
// The tentative car value (IDV) from the valuation response, wherever the
// provider put it (same search the step-2 "Tentative Car Value" field always used).
const extractIdvValue = (obj: any): number | null => {
  if (!obj || typeof obj !== 'object') return null;
  if (obj.fair_market_retail_value || obj.book_value || obj.dealer_purchase_price || obj.idv || obj.idv_value || obj.tentative_idv || obj.vehicle_value) {
    const val = Number(obj.fair_market_retail_value || obj.book_value || obj.dealer_purchase_price || obj.idv || obj.idv_value || obj.tentative_idv || obj.vehicle_value);
    return val > 0 ? val : null;
  }
  for (const key in obj) {
    if (typeof obj[key] === 'number' && obj[key] > 0 && (key.toLowerCase().includes('idv') || key.toLowerCase().includes('value'))) return obj[key];
    const res = extractIdvValue(obj[key]);
    if (res && res > 0) return res;
  }
  return null;
};

// Lender names as the RC and the credit report write them differ ("AXIS BANK LTD." / "Axis Bank"):
// compared without case, punctuation and the words bank, ltd, limited, the, pvt, private.
const bankKey = (name: unknown) =>
  String(name || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/).filter(w => w && !['bank', 'ltd', 'limited', 'the', 'pvt', 'private', 'co'].includes(w)).join('');
type LinkLoan = { account_number?: string | number; subscriber_name?: string; open_date?: string };
const sameBank = (a: unknown, b: unknown) => {
  const x = bankKey(a), y = bankKey(b);
  return x.length >= 3 && y.length >= 3 && (x.startsWith(y) || y.startsWith(x));
};
/** "yyyy-mm-dd", "dd-mm-yyyy", "dd/mm/yyyy" or "dd-Mon-yyyy"; null when unreadable. */
const readDate = (value: unknown): Date | null => {
  const text = String(value || '').trim();
  if (!text) return null;
  let m = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? null : new Date(parsed);
};

// The server's own message out of a failed answer ({ "error": "..." }), never the raw text of the answer.
const serverMessage = async (res: Response, fallback: string): Promise<string> => {
  const body = await res.json().catch(() => null);
  return typeof body?.error === 'string' && body.error ? body.error : fallback;
};

type AssignableUser = { id: number | string; full_name?: string | null; user_id?: string | null; role?: string | null };

/**
 * "Want to map this lead to someone else?" link. It opens, with a short slide, a row of people
 * the lead can be mapped to, in one row that scrolls sideways (a small search shows for more than
 * five); tapping one picks it (tapping it again goes back to yourself).
 * Starts open when someone is already picked, e.g. on a reopened draft.
 */
function AssignPicker({ users, value, onChange, required = false }: { users: AssignableUser[]; value: string; onChange: (id: string) => void; required?: boolean }) {
  // Loan Ops must create the lead under a sourcing member, so the list stays open and a pick stays picked.
  const [open, setOpen] = useState(!!value || required);
  const [find, setFind] = useState('');
  const picked = users.find(u => String(u.id) === value);
  const needle = find.trim().toLowerCase();
  const shown = needle ? users.filter(u => `${u.full_name || ''} ${u.user_id || ''} ${u.role || ''}`.toLowerCase().includes(needle)) : users;
  const nameOf = (u: AssignableUser) => u.full_name || u.user_id || 'User';
  const roleOf = (u: AssignableUser) => (u.role || '').replace(/_/g, ' ');
  return (
    <div className="pt-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="assign-picker"
        onClick={() => { if (!required) setOpen(o => !o); }}
        className="flex items-center gap-2 text-[13px] font-medium text-[#00758B] hover:underline"
      >
        <UserPlus size={15} />
        {picked
          ? <>{required ? 'Sourcing member' : 'Mapped to'} <span className="font-semibold">{nameOf(picked)}</span></>
          : required ? 'Select the sourcing member (BM / DSA / TL / Executive) *' : 'Want to map this lead to someone else?'}
        <ChevronDown size={14} className={`transition-transform duration-300 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      <div
        id="assign-picker"
        className="grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none"
        style={{ gridTemplateRows: open ? '1fr' : '0fr', opacity: open ? 1 : 0 }}
        aria-hidden={!open}
      >
        <div className="overflow-hidden">
          {users.length > 5 && (
            <input
              type="search"
              value={find}
              onChange={e => setFind(e.target.value)}
              placeholder="Search team"
              aria-label="Search team members"
              tabIndex={open ? 0 : -1}
              className="mt-3 h-9 w-[220px] rounded-full border border-[#E2E8F0] bg-white px-4 text-[13px] outline-none focus:border-[#01BED9]"
            />
          )}
          <div role="radiogroup" aria-label="Map this lead to" className="flex gap-2 overflow-x-auto pb-2 pt-3 [scrollbar-width:thin]">
            {shown.length === 0 && <p className="py-2 text-[13px] text-[#64748B]">{needle ? <>No team member matches “{find.trim()}”.</> : 'No team members found.'}</p>}
            {shown.map((u, i) => {
              const on = String(u.id) === value;
              return (
                <button
                  key={u.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={open ? 0 : -1}
                  onClick={() => onChange(on && !required ? '' : String(u.id))}
                  className={`flex shrink-0 items-center gap-2 rounded-full border py-[5px] pl-[5px] pr-3 text-left transition-all duration-200 active:scale-95 motion-reduce:transition-none ${open ? 'translate-y-0' : '-translate-y-1'} ${on ? 'border-[#01BED9] bg-[#E6F9FC] shadow-[0_2px_8px_rgba(1,190,217,0.25)]' : 'border-[#E2E8F0] bg-white hover:border-[#01BED9]/60'}`}
                  style={{ transitionDelay: open ? `${Math.min(i, 8) * 30}ms` : '0ms' }}
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold transition-colors ${on ? 'bg-[#01BED9] text-white' : 'bg-[#F1F5F9] text-[#334155]'}`}>
                    {on ? <Check size={14} /> : nameOf(u).charAt(0).toUpperCase()}
                  </span>
                  <span className="flex flex-col leading-tight">
                    <span className="max-w-[150px] truncate text-[13px] font-medium text-[#191816]">{nameOf(u)}</span>
                    {roleOf(u) && <span className="text-[11px] capitalize text-[#64748B]">{roleOf(u)}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Opens the form, or the draft this tab was filling for the same product when it has one. */
// Document fields hold the browser's File objects. JSON turns a File into an empty {}, which a
// reopened draft then treated as an attached file: the real file was never restored and Submit sent
// nothing ("No file uploaded"). So these fields stay out of the saved draft and out of a restored one;
// the files themselves come back from the lead's uploaded documents.
const DOC_FORM_FIELDS = [
  'aadharFront', 'aadharBack', 'panCard', 'rcFront', 'rcBack', 'customerPhoto', 'drivingLicence',
  'lightBill', 'bankStatement', 'cheque', 'incomeProof', 'rentAgreement', 'disbursementMemo',
  'insurance', 'customerLedger', 'loanTrack', 'additionalDocs', 'vehicleQuotation', 'salarySlip',
  'form16', 'form26as', 'itrFy2526', 'computationFy2526', 'itrFy2425', 'computationFy2425',
];
const withoutDocFields = <T extends object>(data: T): T => {
  const copy = { ...data } as Record<string, unknown>;
  for (const key of DOC_FORM_FIELDS) delete copy[key];
  return copy as T;
};

export default function AddLead({ compactLook = false }: { compactLook?: boolean } = {}) {
  const { user } = useAuth();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const leadKind = leadKindOf(searchParams);
  const isNewLead = !['leadId', 'reapply_lead_id', 'reapply_loan'].some(name => searchParams.has(name));
  // "Start new lead" travels with the link, so the empty form opens together with its new address.
  // Going back in the browser carries no such mark and must not reset the form, hence the kept value.
  const asked: number = state?.newLead ?? 0;
  const [openedWith] = useState(asked);
  const [round, setRound] = useState(asked);
  if (asked > round) setRound(asked);
  // Opened from a product card: start empty. The kept form is only for coming back with Back.
  useState(() => { if (isNewLead) startFreshIfNewMark(leadKind, asked); });
  // Read only when the page opens: a draft saved while filling must not reload the form.
  const [draftId] = useState(() => (isNewLead ? readUnsavedLead(leadKind, user?.id)?.leadId : undefined));

  if (draftId && isNewLead && round === openedWith) {
    const params = new URLSearchParams(searchParams);
    params.set('leadId', draftId);
    return <Navigate to={`/add-lead?${params}`} state={state} replace />;
  }
  const startNew = () => {
    if (!leadKind) return;
    clearUnsavedLead(leadKind);
    navigate(leadKind === 'new' ? '/add-lead?case_type=new_car_purchase' : '/add-lead?car=used', { state: { ...state, newLead: Date.now() } });
  };
  return <AddLeadWizard key={round} onStartNew={startNew} compactLook={compactLook} />;
}

function AddLeadWizard({ onStartNew, compactLook }: { onStartNew: () => void; compactLook: boolean }) {
  const navigate = useNavigate();
  const { state: routeState } = useLocation();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const leadId = searchParams.get('leadId');
  const reapplyLeadId = searchParams.get('reapply_lead_id');
  const reapplyLoanId = searchParams.get('reapply_loan_id');
  const reapplyLoanIdRef = React.useRef<string | number | undefined>(
    reapplyLoanId ? (/^\d+$/.test(reapplyLoanId) ? Number(reapplyLoanId) : reapplyLoanId) : undefined
  );
  const loadId = leadId || reapplyLeadId;
  // Loan Ops create leads for a member of their team: picking that sourcing member is required.
  const isLoanOps = user?.role === 'loan_operations';
  // Links to a saved lead do not name its product: a commercial vehicle or tractor one opens in its own flow.
  const openCvLead = (caseType: unknown) => {
    const tractor = isTractorCase(caseType);
    if (!tractor && !isCvCase(caseType)) return false;
    const params = new URLSearchParams(searchParams);
    params.set('car', tractor ? 'tractor' : 'cv');
    navigate(`/add-lead?${params}`, { replace: true });
    return true;
  };
  const initialStep = parseInt(searchParams.get('step') || '1');
  const isReapplyMode = !!reapplyLeadId || searchParams.get('reapply_loan') === 'true';
  const [step, setStep] = useState((loadId || isReapplyMode) ? initialStep : 1);
  // What was typed here before the partner left the page (see lib/unsavedLead).
  const leadKind = leadKindOf(searchParams);
  const [unsaved] = useState(() => (isReapplyMode ? null : readUnsavedLead(leadKind, user?.id)));
  const restored = loadId ? null : unsaved;
  const isResumed = !!restored || (!!loadId && unsaved?.leadId === loadId);
  const [isScrolled, setIsScrolled] = useState(false);
  const [showConsentModal, setShowConsentModal] = useState(false);
  const hasLoadedLead = React.useRef(false);
  const pendingAutoSaveRef = React.useRef(false);
  // Laptop: set when step 1 succeeds, so the form moves on to the vehicle step once the new data has rendered.
  const advanceAfterStep1Ref = React.useRef(false);
  const [isReapplyLoading, setIsReapplyLoading] = useState(isReapplyMode);
  // True once a saved draft / reapply data has been restored (or there is none),
  // so the lender guard below doesn't bounce a step before its lender loads.
  const [draftLoaded, setDraftLoaded] = useState(!loadId && !isReapplyMode);
  // The saved lead could not be fetched: show a retry card instead of an empty form.
  const [draftLoadFailed, setDraftLoadFailed] = useState(false);
  const [existingDocs, setExistingDocs] = useState<any[]>([]);

  useEffect(() => {
    const mainEl = document.querySelector('main');
    if (!mainEl) return;

    const handleScroll = () => {
      setIsScrolled(mainEl.scrollTop > 20);
    };

    mainEl.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    return () => mainEl.removeEventListener('scroll', handleScroll);
  }, []);

  React.useEffect(() => {
    const isReapplyLoan = searchParams.get('reapply_loan') === 'true';
    if (isReapplyLoan && !hasLoadedLead.current) {
      hasLoadedLead.current = true;
      sessionStorage.removeItem('reapply_loan_data');
      if (loadId) { fetch(`${API_URL}/documents/lead/${loadId}`, { headers: getAuthHeaders() }).then(res => res.json()).then(data => { if (Array.isArray(data)) setExistingDocs(data); }).catch(() => { }); }
      if (!reapplyLoanId) {
        setIsReapplyLoading(false);
        setDraftLoaded(true);
        return;
      }
      let cancelled = false;
      fetch(`${API_URL}/loans/${encodeURIComponent(reapplyLoanId)}`, { headers: getAuthHeaders() })
        .then(res => {
          if (!res.ok) throw new Error('loan');
          return res.json();
        })
        .then((loanData) => {
          if (cancelled || !loanData || loanData.error) {
            setIsReapplyLoading(false);
            setDraftLoaded(true);
            return;
          }
          if (openCvLead(loanData.case_type)) return;
          reapplyLoanIdRef.current = loanData.id ?? reapplyLoanIdRef.current;
          // Fetch existing documents for the loan and prefill them as File objects (prefilled images)
          const docTypeMap: { [key: string]: string } = {
            aadhar_front: 'aadharFront', aadhar_back: 'aadharBack', aadhaar_front: 'aadharFront', aadhaar_back: 'aadharBack',
            aadhar: 'aadharFront', aadhaar: 'aadharFront', pan_card: 'panCard', pan: 'panCard',
            rc_front: 'rcFront', rc_back: 'rcBack', rc: 'rcFront',
            bank_statement: 'bankStatement', loan_statement: 'loanStatement',
            driving_licence: 'drivingLicence', driving_license: 'drivingLicence',
            light_bill: 'lightBill', cheque: 'cheque', income_proof: 'incomeProof',
            rent_agreement: 'rentAgreement', customer_photo: 'customerPhoto',
            disbursement_memo: 'disbursementMemo', insurance: 'insurance', customer_ledger: 'customerLedger',
          vehicle_quotation: 'vehicleQuotation', quotation: 'vehicleQuotation', salary_slip: 'salarySlip', form_16: 'form16', form_26as: 'form26as',
          itr_fy2526: 'itrFy2526', computation_fy2526: 'computationFy2526', itr_fy2425: 'itrFy2425', computation_fy2425: 'computationFy2425',
          };
          fetch(`${API_URL}/loans/${encodeURIComponent(String(loanData.id))}/documents`, { headers: getAuthHeaders() })
            .then(res => res.json())
            .then((data) => {
              if (cancelled) return;
              if (Array.isArray(data)) {
                const docList = data.filter((d: any) => d.document_type && d.id != null);
                setExistingDocs(docList);
                const loaders: Promise<void>[] = [];
                docList.forEach((doc: any) => {
                  const formField = docTypeMap[String(doc.document_type).toLowerCase().trim()];
                  if (!formField) return;
                  loaders.push(
                    fetch(`${API_URL}/documents/${doc.id}/download`, { headers: getAuthHeaders() })
                      .then(r => { if (!r.ok) throw new Error('doc'); return r.blob(); })
                      .then(blob => {
                        const fileName = doc.file_name || `${doc.document_type}.pdf`;
                        const file = new File([blob], fileName, { type: blob.type });
                    setForm(f => {
                      const key = formField as keyof typeof f;
                      if (Array.isArray(f[key])) {
                        return { ...f, [key]: [...(f[key] as File[]), file] } as typeof f;
                      }
                      if (f[key] instanceof File) return f;
                      return { ...f, [key]: file } as typeof f;
                    });
                      })
                      .catch(() => { })
                  );
                });
                void Promise.all(loaders).finally(() => setIsReapplyLoading(false));
              } else {
                setIsReapplyLoading(false);
              }
            }).catch(() => setIsReapplyLoading(false));

          let stageData = null;
          try {
            if (loanData.stage_data) stageData = typeof loanData.stage_data === 'string' ? JSON.parse(loanData.stage_data) : loanData.stage_data;
            else if (loanData.lead_stage_data) stageData = typeof loanData.lead_stage_data === 'string' ? JSON.parse(loanData.lead_stage_data) : loanData.lead_stage_data;
          } catch (e) { }

          setForm(f => ({
            ...f,
            ...(stageData || {}),
            customer_name: loanData.applicant_name || loanData.customer_name || stageData?.customer_name || '',
            mobile: loanData.mobile || loanData.phone || stageData?.mobile || '',
            vehicle_number: loanData.vehicle_number || loanData.registration_number || stageData?.vehicle_number || '',
            case_type: loanData.case_type ? reverseCaseType(loanData.case_type) : reverseCaseType(stageData?.case_type || 'used_car_bt_topup'),
            pan_number: loanData.pan_number || stageData?.pan_number || '',
            assignedTo: loanData.assigned_to?.toString() || stageData?.assignedTo || '',
            netMonthlySalary: loanData.net_monthly_salary?.toString() || stageData?.netMonthlySalary || '',
            companyName: loanData.company_name || stageData?.companyName || '',

            incomeSource: loanData.income_source || stageData?.incomeSource || '',
            designation: loanData.designation || stageData?.designation || '',
            currentJobYears: loanData.current_job_years?.toString() || stageData?.currentJobYears || '',
            totalWorkExp: loanData.total_work_exp?.toString() || stageData?.totalWorkExp || '',
            salaryCreditMode: loanData.salary_credit_mode || stageData?.salaryCreditMode || '',
            salarySlipAvailable: loanData.salary_slip_available || stageData?.salarySlipAvailable || '',
            itrAvailable: loanData.itr_available || stageData?.itrAvailable || '',
            annualIncomeItr: loanData.annual_income_itr?.toString() || stageData?.annualIncomeItr || '',
            profile: loanData.profile || stageData?.profile || '',
            businessName: loanData.business_name || stageData?.businessName || '',
            businessType: loanData.business_type || stageData?.businessType || '',
            businessVintage: loanData.business_vintage?.toString() || stageData?.businessVintage || '',
            hasOfficeSetup: loanData.has_office_setup || stageData?.hasOfficeSetup || '',
            agricultureLandOwnership: loanData.agriculture_land_ownership || stageData?.agricultureLandOwnership || '',
            dairyIncome: loanData.dairy_income || stageData?.dairyIncome || '',
            numberOfCattles: loanData.number_of_cattles?.toString() || stageData?.numberOfCattles || '',
            jamabandhiAvailable: loanData.jamabandhi_available || stageData?.jamabandhiAvailable || '',
            professionalSubtype: loanData.professional_subtype || stageData?.professionalSubtype || '',
            practiceExperience: loanData.practice_experience?.toString() || stageData?.practiceExperience || '',
            freelancerSubtype: loanData.freelancer_subtype || stageData?.freelancerSubtype || '',
            otherIncomeType: loanData.other_income_type || stageData?.otherIncomeType || '',
            maritalStatus: loanData.marital_status || stageData?.maritalStatus || '',
            spouseName: loanData.spouse_name || stageData?.spouseName || '',
            motherName: loanData.mother_name || stageData?.motherName || ''
          }));

          if (stageData) {
            if (stageData.selectedLoanId) setSelectedLoanId(stageData.selectedLoanId);
            if (stageData.selectedBankDetails) setSelectedBankDetails(stageData.selectedBankDetails);
            if (stageData.presented_lenders) setPresentedLenders(stageData.presented_lenders);
            else if (stageData.selectedBankDetails?.presented_lenders) setPresentedLenders(stageData.selectedBankDetails.presented_lenders);
            if (stageData.loanStatus) setLoanStatusFilter(stageData.loanStatus);
            if (stageData.rc_data || stageData.rcData) setRcData(stageData.rc_data || stageData.rcData);
            if (stageData.vehicle_age || loanData.vehicle_age) setVehicleAge(stageData.vehicle_age || loanData.vehicle_age);
            if (stageData.finance_status || loanData.finance_status) setFinanceStatus(stageData.finance_status || loanData.finance_status);
            if (stageData.idvData || stageData.idv_data) setIdvData(stageData.idvData || stageData.idv_data);
            if (stageData.autoLoans || stageData.auto_loans) setAutoLoans(stageData.autoLoans || stageData.auto_loans);
            if (stageData.dropdowns) { setDropdowns(stageData.dropdowns); setShowDropdowns(true); }
            if (stageData.fullReport || stageData.full_report) setFullReport(stageData.fullReport || stageData.full_report);
            if (stageData.creditScore || stageData.credit_score || loanData.credit_score || loanData.bureau_score) setCreditScore(stageData.creditScore || stageData.credit_score || loanData.credit_score || loanData.bureau_score);
          } else {
            if (loanData.finance_status) setFinanceStatus(loanData.finance_status);
            if (loanData.vehicle_age) setVehicleAge(loanData.vehicle_age);
          }

          // Normalize email/address so the stored resolved value always displays on reapply
          const storedEmail = stageData?.selectedEmail || loanData.email || '';
          const storedAddress = stageData?.selectedAddress || loanData.current_address || loanData.city || '';
          const storedResidenceType = stageData?.residenceType || loanData.ownership_type || '';
          if (storedResidenceType) setResidenceType(storedResidenceType);
          
          if (storedEmail) {
            setSelectedEmail('other');
            setManualEmail(storedEmail);
          }
          if (storedAddress) {
            setSelectedAddress('other');
            setManualAddress(storedAddress);
          }
          if (stageData?.selectedAddress && !storedAddress) { setSelectedAddress(stageData.selectedAddress); }
          if (stageData?.selectedEmail && !storedEmail) { setSelectedEmail(stageData.selectedEmail); }

          if (!stageData?.selectedLoanId && loanData.financier_name) { setSelectedLoanId(loanData.financier_name); setSelectedBankDetails(loanData as any); }
          setDraftLoaded(true);
        })
        .catch(() => {
          if (!cancelled) {
            toast.error('Failed to load loan details for reapply');
            setIsReapplyLoading(false);
            setDraftLoaded(true);
          }
        });
      return () => { cancelled = true; };
    }

    if (loadId && !hasLoadedLead.current) {
      hasLoadedLead.current = true;
      const openDraftAtStep = (target: number) => {
        setStep(target);
        const url = new URL(window.location.href);
        url.searchParams.set('step', String(target));
        window.history.replaceState({}, '', url.toString());
      };
      fetch(`${API_URL}/documents/lead/${loadId}`, { headers: getAuthHeaders() })
        .then(res => res.json())
        .then(data => { 
          if (Array.isArray(data)) {
            setExistingDocs(data);
            if (isReapplyMode) {
              const docTypeMap: { [key: string]: string } = {
                aadhar_front: 'aadharFront', aadhar_back: 'aadharBack', aadhaar_front: 'aadharFront', aadhaar_back: 'aadharBack',
                aadhar: 'aadharFront', aadhaar: 'aadharFront', pan_card: 'panCard', pan: 'panCard',
                rc_front: 'rcFront', rc_back: 'rcBack', rc: 'rcFront',
                bank_statement: 'bankStatement', loan_statement: 'loanStatement',
                driving_licence: 'drivingLicence', driving_license: 'drivingLicence',
                light_bill: 'lightBill', cheque: 'cheque', income_proof: 'incomeProof',
                rent_agreement: 'rentAgreement', customer_photo: 'customerPhoto',
                disbursement_memo: 'disbursementMemo', insurance: 'insurance', customer_ledger: 'customerLedger',
              vehicle_quotation: 'vehicleQuotation', quotation: 'vehicleQuotation', salary_slip: 'salarySlip', form_16: 'form16', form_26as: 'form26as',
              itr_fy2526: 'itrFy2526', computation_fy2526: 'computationFy2526', itr_fy2425: 'itrFy2425', computation_fy2425: 'computationFy2425',
              };
              data.forEach((doc: any) => {
                const formField = docTypeMap[String(doc.document_type).toLowerCase().trim()];
                if (!formField) return;
                fetch(`${API_URL}/documents/${doc.id}/download`, { headers: getAuthHeaders() })
                  .then(r => { if (!r.ok) throw new Error('doc'); return r.blob(); })
                  .then(blob => {
                    const fileName = doc.file_name || `${doc.document_type}.pdf`;
                    const file = new File([blob], fileName, { type: blob.type });
                    setForm(f => {
                      const key = formField as keyof typeof f;
                      if (Array.isArray(f[key])) {
                        return { ...f, [key]: [...(f[key] as File[]), file] } as typeof f;
                      }
                      if (f[key] instanceof File) return f;
                      return { ...f, [key]: file } as typeof f;
                    });
                  })
                  .catch(() => { });
              });
            }
          } 
        }).catch(() => { });
      fetch(`${API_URL}/leads/${loadId}`, {
        headers: getAuthHeaders()
      })
        .then(res => res.json().catch(() => ({})).then(body => (res.ok ? body : { error: true })))
        .then(data => {
          if (data.error) setDraftLoadFailed(true);
          if (!data.error && openCvLead(data.case_type)) return;
          if (!data.error) {
            let stageData = null;
            if (data.stage_data) {
              try {
                stageData = typeof data.stage_data === 'string' ? JSON.parse(data.stage_data) : data.stage_data;
              } catch (e) {
              }
            }

            if (stageData) {
              // Restore Form
              setForm(f => ({
                ...f,
                ...withoutDocFields(stageData), // saved form fields; files come from the uploaded documents
                customer_name: stageData.customer_name || data.customer_name || '',
                mobile: stageData.mobile || data.phone || data.mobile || '',
                vehicle_number: stageData.vehicle_number || data.vehicle_number || '',
                case_type: reverseCaseType(stageData.case_type || data.case_type || 'used_car_bt_topup'),
                pan_number: stageData.pan_number || data.pan_number || '',
                assignedTo: stageData.assignedTo || data.assigned_to?.toString() || '',
              }));

              // Restore other state variables
              const resolvedDraftAddr = stageData.selectedAddress || stageData.manualAddress || data.current_address || stageData.dropdowns?.addresses?.[0] || stageData.rc_data?.full_rc_data?.present_address || stageData.rc_data?.present_address || '';
              if (resolvedDraftAddr) {
                if (stageData.dropdowns?.addresses?.includes(resolvedDraftAddr)) {
                  setSelectedAddress(resolvedDraftAddr);
                } else {
                  setSelectedAddress('other');
                  setManualAddress(resolvedDraftAddr);
                }
              }
              if (stageData.residenceType) setResidenceType(stageData.residenceType);
              if (stageData.selectedEmail) setSelectedEmail(stageData.selectedEmail);
              if (stageData.selectedLoanId) setSelectedLoanId(stageData.selectedLoanId);
              if (stageData.selectedBankDetails) setSelectedBankDetails(stageData.selectedBankDetails);
              if (stageData.presented_lenders) setPresentedLenders(stageData.presented_lenders);
              else if (stageData.selectedBankDetails?.presented_lenders) setPresentedLenders(stageData.selectedBankDetails.presented_lenders);
              if (stageData.loanStatus) setLoanStatusFilter(stageData.loanStatus);
              if (stageData.rc_data) {
                setRcData(stageData.rc_data);
              }
              if (stageData.vehicle_age) setVehicleAge(stageData.vehicle_age);
              if (stageData.pan_data?.pan_number && stageData.pan_data.pan_number === (stageData.pan_number || data.pan_number)) setPanData(stageData.pan_data);
              if (stageData.kilometers) setKilometers(String(stageData.kilometers));
              if (stageData.finance_status) setFinanceStatus(stageData.finance_status);
              if (stageData.idvData) setIdvData(stageData.idvData);
              if (stageData.autoLoans) setAutoLoans(stageData.autoLoans);
              if (stageData.dropdowns) {
                setDropdowns(stageData.dropdowns);
                setShowDropdowns(true);
              }
              if (stageData.fullReport) setFullReport(stageData.fullReport);
              if (stageData.creditScore) setCreditScore(stageData.creditScore);
              if (stageData.selectedBankDetails) setSelectedBankDetails(stageData.selectedBankDetails);
              if (stageData.saved_by) setLastSavedBy(stageData.saved_by);
              else if (data.created_by_name) setLastSavedBy(data.created_by_name);

              // The saved draft's stage_data snapshot doesn't always capture
              // every field (e.g. a lead saved mid-KYC may only have carried
              // dob/income at that point). Fall back to the lead's own
              // link_loan_data (the CIBIL/credit-report pull result) and a
              // fresh RC lookup so the Find Lender step never evaluates with
              // silently-blank vehicle/credit data just because this
              // particular draft's snapshot happened to be thin.
              if (!stageData.creditScore && data.link_loan_data?.credit_score) {
                setCreditScore(data.link_loan_data.credit_score);
              }
              if (!stageData.autoLoans && data.link_loan_data?.auto_loans) {
                setAutoLoans(data.link_loan_data.auto_loans);
              }
              if (!stageData.fullReport && data.link_loan_data?.full_report) {
                setFullReport(data.link_loan_data.full_report);
              }
              const vehicleNumberForRefetch = stageData.vehicle_number || data.vehicle_number;
              if (!stageData.rc_data && vehicleNumberForRefetch) {
                fetch(`${API_URL}/add-lead/details`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                  body: JSON.stringify({ rc_number: vehicleNumberForRefetch, mobile: stageData.mobile || data.phone || data.mobile || '' })
                })
                  .then(res => res.ok ? res.json() : null)
                  .then(rcResult => {
                    if (!rcResult) return;
                    if (rcResult.rcData) setRcData(rcResult.rcData);
                    if (rcResult.vehicleAge) setVehicleAge(rcResult.vehicleAge);
                    if (rcResult.financeStatus) setFinanceStatus(rcResult.financeStatus);
                    // Only fill autoLoans from the RC lookup if the credit
                    // report above didn't already supply the real tradelines.
                    if (!stageData.autoLoans && !data.link_loan_data?.auto_loans && rcResult.autoLoans?.length > 0) {
                      setAutoLoans(rcResult.autoLoans);
                    }
                  })
                  .catch(() => { });
              }
              // Restore step from saved draft. With no saved step it opens on step 1,
              // not the lenders step the leads list links to, which needs vehicle and address.
              if (!isReapplyMode) {
                const savedStep = Number(stageData.currentStep) > 1 ? Number(stageData.currentStep) : 1;
                openDraftAtStep(savedStep >= 5 && !stageData.selectedLoanId ? 4 : savedStep);
              }
            } else {
              // Fallback for old leads (no saved step): start from step 1
              if (!isReapplyMode) openDraftAtStep(1);
              setForm(f => ({
                ...f,
                customer_name: data.customer_name || '',
                mobile: data.phone || data.mobile || '',
                vehicle_number: data.vehicle_number || '',
                case_type: reverseCaseType(data.case_type || 'used_car_bt_topup'),
                pan_number: data.pan_number || '',
                assignedTo: data.assigned_to?.toString() || '',
                incomeSource: data.income_source || '',
                companyName: data.company_name || '',
                designation: data.designation || '',
                currentJobYears: data.current_job_years?.toString() || '',
                totalWorkExp: data.total_work_exp?.toString() || '',
                netMonthlySalary: data.net_monthly_salary?.toString() || '',
                maritalStatus: data.marital_status || '',
                spouseName: data.spouse_name || '',
                motherName: data.mother_name || ''
              }));
              if (data.city) setSelectedAddress(data.city);

              // Same rationale as the stage_data branch above: an old lead
              // with no stage_data snapshot at all still needs its
              // credit-report and vehicle data hydrated from what's actually
              // on record, not left blank.
              if (data.link_loan_data?.credit_score) setCreditScore(data.link_loan_data.credit_score);
              if (data.link_loan_data?.auto_loans) setAutoLoans(data.link_loan_data.auto_loans);
              if (data.link_loan_data?.full_report) setFullReport(data.link_loan_data.full_report);
              if (data.vehicle_number) {
                fetch(`${API_URL}/add-lead/details`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                  body: JSON.stringify({ rc_number: data.vehicle_number, mobile: data.phone || data.mobile || '' })
                })
                  .then(res => res.ok ? res.json() : null)
                  .then(rcResult => {
                    if (!rcResult) return;
                    if (rcResult.rcData) setRcData(rcResult.rcData);
                    if (rcResult.vehicleAge) setVehicleAge(rcResult.vehicleAge);
                    if (rcResult.financeStatus) setFinanceStatus(rcResult.financeStatus);
                    if (!data.link_loan_data?.auto_loans && rcResult.autoLoans?.length > 0) setAutoLoans(rcResult.autoLoans);
                  })
                  .catch(() => { });
              }
            }
          }
        })
        .catch(() => setDraftLoadFailed(true))
        .finally(() => { setIsReapplyLoading(false); setDraftLoaded(true); });
    }
  }, [loadId, searchParams]);

  const isMutatingRef = React.useRef(false);
  // Remembers the loan already created for this form, so retries never create a duplicate
  const createdLoanIdRef = React.useRef<string | null>(null);
  // Remembers the lead already created for this form, so subsequent Save Draft clicks UPDATE instead of creating new leads
  const createdLeadIdRef = React.useRef<string | null>(null);
  // RC / PAN number currently being looked up (so one value is never looked up twice at once).
  const lookupInFlightRef = React.useRef<{ rc?: string; rcPromise?: Promise<Record<string, unknown> | null>; pan?: string }>({});
  // A draft saved automatically while moving forward (no "Draft saved" toast for those).
  const silentSaveRef = React.useRef(false);
  // Documents already uploaded by a final submit (so a retry does not send them twice).
  const uploadedDocsRef = React.useRef<Set<File>>(new Set());
  // Step 1 Form State
  const [lastSavedBy, setLastSavedBy] = useState<string>('');
  const [form, setForm] = useState<LeadFormData>({
    customer_name: '',
    mobile: '',
    vehicle_number: '',
    // Pre-selected when opened from a product tile (e.g. ?case_type=new_car_purchase).
    case_type: CASE_TYPE_VALUES.includes(searchParams.get('case_type') || '') ? searchParams.get('case_type')! : '',
    pan_number: '',
    assignedTo: '',
    car_make: '',
    car_model: '',
    car_variant: '',
    city: '',
    price: '',
    ex_showroom_price: '',
    car_fuel: '',
    car_rto: '',
    car_insurance: '',
    car_tcs: '',
    car_list_on_road: '',
    employerType: '',
    // Income fields
    incomeSource: '',
    companyName: '', designation: '', currentJobYears: '', totalWorkExp: '',
    netMonthlySalary: '', salaryCreditMode: 'Account Transfer', salarySlipAvailable: '',
    itrAvailable: '', annualIncomeItr: '', jamabandhiAvailable: '',
    profile: '', businessName: '', businessType: '', businessVintage: '', hasOfficeSetup: '',
    professionalSubtype: '', practiceExperience: '', freelancerSubtype: '', otherIncomeType: '',
    agricultureLandOwnership: '', dairyIncome: '', numberOfCattles: '',
    // Document fields
    aadharFront: null as File | null, aadharBack: null as File | null, panCard: null as File | null,
    rcFront: null as File | null, rcBack: null as File | null, 
    customerPhoto: [] as File[], drivingLicence: [] as File[], 
    lightBill: [] as File[], bankStatement: [] as File[],
    cheque: [] as File[], incomeProof: [] as File[], rentAgreement: [] as File[],
    disbursementMemo: [] as File[], insurance: [] as File[], customerLedger: [] as File[],
    loanTrack: [] as File[],
    additionalDocs: [] as File[],
    vehicleQuotation: [] as File[], salarySlip: [] as File[], form16: [] as File[], form26as: [] as File[],
    itrFy2526: [] as File[], computationFy2526: [] as File[], itrFy2425: [] as File[], computationFy2425: [] as File[],
    ...restored?.form,
  });

  const update = (key: string, val: any) => setForm(f => ({ ...f, [key]: val }));
  // Files held in a document field whose key is only known at runtime (NEW_CAR_DOCS).
  const docFiles = (key: string): File[] => {
    const value = form[key as keyof LeadFormData] as File | File[] | null | undefined;
    return Array.isArray(value) ? value : (value ? [value] : []);
  };

  // Helper to update step + URL + auto-save
  // Back / Edit / jumps to an earlier step: the URL keeps the step, so a reload opens the same step.
  const backToStep = (target: number) => {
    setStep(target);
    const url = new URL(window.location.href);
    url.searchParams.set('step', String(target));
    window.history.replaceState({}, '', url.toString());
  };
  const goToStep = (newStep: number, overrideSelectedLoanId?: string, overrideIsServiceable?: boolean) => {
    const activeLender = overrideSelectedLoanId !== undefined ? overrideSelectedLoanId : selectedLender;
    if (newStep >= 5) {
      if (!activeLender) {
        toast.error("Please select a bank to proceed.");
        return;
      }
    }
    if (newStep > step && blockedByVehicle()) return;
    // Saved once the new step has rendered (see the effect after autoSaveDraft), so the draft
    // records the step the partner reached and the data fetched just before moving on.
    if (newStep > step) pendingAutoSaveRef.current = true;
    setStep(newStep);
    const url = new URL(window.location.href);
    url.searchParams.set('step', String(newStep));
    window.history.replaceState({}, '', url.toString());
    const mainEl = document.querySelector('main');
    if (mainEl) mainEl.scrollTop = 0;
    window.scrollTo(0, 0);
  };


  React.useEffect(() => {
    window.history.pushState({ step }, '', window.location.href);

    const handlePopState = (e: PopStateEvent) => {
      if (step > 1) {
        e.preventDefault();
        window.history.pushState({ step }, '', window.location.href);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [step]);


  // Dropdowns state
  const [dropdowns, setDropdownsRaw] = useState<{ emails: string[]; addresses: string[] }>({ emails: [], addresses: [] });
  // The server may leave out the email / address lists (e.g. no credit report);
  // always keep both as arrays so the page never reads `.emails` of nothing.
  const setDropdowns = (d?: { emails?: string[]; addresses?: string[] } | null) =>
    setDropdownsRaw({ emails: Array.isArray(d?.emails) ? d.emails : [], addresses: Array.isArray(d?.addresses) ? d.addresses : [] });
  const [showDropdowns, setShowDropdowns] = useState(false);

  // New or used car is asked first on desktop; on mobile it starts on the used-car journey.
  // "Used car" picked on the product page (?car=used) arrives already chosen.
  const [usedChosen, setUsedChosen] = useState(searchParams.get('car') === 'used');
  // Mobile renders its own controls (plate / PAN inputs, option cards) instead of
  // the desktop fields, so only one of the two is ever in the form.
  // The phone/tablet look uses the laptop steps, so it never takes the older phone screens.
  const phoneWidth = useIsMobile();
  
  // New car keeps the earlier form for now: a new car draft opened here (its link has no case type)
  // goes back through the route with the case type, which opens that form.
  useEffect(() => {
    if (form.case_type === 'new_car_purchase' && !searchParams.has('case_type')) {
      const params = new URLSearchParams(searchParams);
      params.set('case_type', 'new_car_purchase');
      navigate(`/add-lead?${params}`, { replace: true });
    }
  }, [form.case_type, searchParams, navigate]);
  const step1FormRef = useRef<HTMLFormElement>(null);
  const step2Ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mainEl = document.querySelector('main');
    if (mainEl) mainEl.scrollTop = 0;
    window.scrollTo(0, 0);
  }, [step]);

  // Assignment state
  const { data: assignableUsers = [] } = useQuery({
    queryKey: ['assignable-users-add-lead', user?.role],
    queryFn: async () => {
      if (isLoanOps) {
        // Loan Ops: everyone in their team tree, flattened.
        const res = await fetch(`${API_URL}/users/my-team/hierarchy`, {
          headers: getAuthHeaders(),
          credentials: 'include',
        });
        if (!res.ok) return [];
        const tree = await res.json();
        const flat: AssignableUser[] = [];
        const seen = new Set<AssignableUser['id']>();
        const walk = (nodes: (AssignableUser & { team_members?: AssignableUser[] })[]) => {
          (nodes || []).forEach(n => {
            if (!seen.has(n.id)) {
              seen.add(n.id);
              flat.push(n);
            }
            if (Array.isArray(n.team_members) && n.team_members.length > 0) walk(n.team_members);
          });
        };
        walk(Array.isArray(tree) ? tree : []);
        return flat;
      }
      const res = await fetch(`${API_URL}/users/hierarchy`, {
        headers: getAuthHeaders()
      });
      if (!res.ok) return [];
      return res.json();
    }
  });

  // Selected / Manual values
  const [selectedEmail, setSelectedEmail] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [selectedAddress, setSelectedAddress] = useState('');
  const [residenceType, setResidenceType] = useState('');
  const [manualAddress, setManualAddress] = useState('');
  // A typed address also needs a landmark and a 6-digit pincode; all three go out as one address line.
  const [manualLandmark, setManualLandmark] = useState('');
  const [manualPincode, setManualPincode] = useState('');
  const combinedManualAddress = [
    manualAddress.trim(),
    manualLandmark.trim() ? `Landmark: ${manualLandmark.trim()}` : '',
    manualPincode.trim() ? `Pincode: ${manualPincode.trim()}` : '',
  ].filter(Boolean).join(', ');

  // Step 2 State
  const [rcData, setRcData] = useState<any>(restored?.rcData ?? null);
  const [panData, setPanData] = useState<any>(restored?.panData ?? null);
  const [kilometers, setKilometers] = useState('');
  const [vehicleAge, setVehicleAge] = useState(restored?.vehicleAge ?? '');
  const [financeStatus, setFinanceStatus] = useState(restored?.financeStatus ?? '');

  // RC OCR fallback — set when the automated RC lookup (Surepass, via
  // /add-lead/details) came back without data, so the "upload RC front/back"
  // fallback UI can offer to extract the same fields via OCR instead.
  const [rcLookupFailed, setRcLookupFailed] = useState(restored?.rcLookupFailed ?? false);
  // Why the RC on the form cannot be financed (blacklist, RC status, vehicle type such as a bike); null = fine.
  // Only for the number typed now: correcting the number clears it. A new car has no RC.
  const vehicleRejection = form.case_type !== 'new_car_purchase' && isRcForVehicle(rcData, form.vehicle_number)
    ? vehicleRejectionReason(rcData)
    : null;
  const vehicleRejectionKey = vehicleRejection ? `${form.vehicle_number}|${vehicleRejection.message}` : '';
  // The popup opens by itself for each refused vehicle, until OK is pressed.
  const [dismissedRejectionKey, setDismissedRejectionKey] = useState('');
  const blockedByVehicle = (): boolean => {
    if (vehicleRejection) setDismissedRejectionKey('');
    return !!vehicleRejection;
  };
  const [checkingVehicle, setCheckingVehicle] = useState(false);
  const [rcOcrFront, setRcOcrFront] = useState<File | null>(null);
  const [rcOcrBack, setRcOcrBack] = useState<File | null>(null);
  // Kept separate from rcLookupFailed so the upload form can be reopened
  // manually (e.g. to retry with a clearer photo) even after a first
  // extraction already partially succeeded and set rcData.
  const [showRcOcrForm, setShowRcOcrForm] = useState(false);
  // PAN OCR fallback — set when /kyc/verify-pan could not verify the PAN, so
  // the PAN card photo can be read via OCR instead.
  const [panLookupFailed, setPanLookupFailed] = useState(restored?.panLookupFailed ?? false);
  // The customer's answer to the credit report consent, for this mobile and PAN only.
  const [creditConsent, setCreditConsent] = useState<{ key: string; approved: boolean } | null>(restored?.creditConsent ?? null);
  const creditConsentKey = `${form.mobile}|${form.pan_number}`;
  // Whose credit report is loaded (mobile|PAN). Set when the report first shows (fresh or from a
  // draft); if step 1 is submitted again for someone else, the report is pulled again.
  const reportForRef = useRef('');
  // Remember the form until the server has the draft. Files cannot be kept.
  useEffect(() => {
    if (!leadKind || loadId || isReapplyMode || createdLeadIdRef.current) return;
    if (!form.mobile && !form.vehicle_number && !form.pan_number && !form.incomeSource) {
      clearUnsavedLead(leadKind);
      return;
    }
    writeUnsavedLead(leadKind, user?.id, {
      form: Object.fromEntries(Object.entries(form).filter((entry): entry is [string, string] => typeof entry[1] === 'string')),
      panData, rcData, vehicleAge, financeStatus, panLookupFailed, rcLookupFailed, creditConsent,
    });
  }, [leadKind, loadId, isReapplyMode, user?.id, form, panData, rcData, vehicleAge, financeStatus, panLookupFailed, rcLookupFailed, creditConsent]);
  const [detailsConfirmed, setDetailsConfirmed] = useState(false);
  // Phone/tablet look: the consent line opens to its full text.
  const [consentTextOpen, setConsentTextOpen] = useState(false);
  // The "I confirm" box is asked again each time the first page opens.
  useEffect(() => { if (step !== 1) setDetailsConfirmed(false); }, [step]);
  const [panOcrFile, setPanOcrFile] = useState<File | null>(null);
  const [autoLoans, setAutoLoans] = useState<any[]>([]);
  const [loanStatusFilter, setLoanStatusFilter] = useState<'active' | 'closed'>('active');
  const [selectedLoanId, setSelectedLoanId] = useState('');

  // Step 3 State
  const [fullReport, setFullReport] = useState<any>(null);
  const [creditScore, setCreditScore] = useState<number>(0);
  useEffect(() => {
    // Set once, when the report first shows and the form (a draft loads it in) has the mobile;
    // later edits to PAN or mobile must not move it.
    if (showDropdowns && !reportForRef.current && form.mobile) reportForRef.current = creditConsentKey;
  }, [showDropdowns, form.mobile, creditConsentKey]);

  // Bank Details State
  const [selectedBankDetails, setSelectedBankDetails] = useState<any>(null);
  // Laptop documents step: details read from the Aadhaar photos, shown on their cards only.
  // Never put into the form, a draft or the submit. The read route saves nothing.
  type AadhaarRead = { state: 'reading' | 'done' | 'failed'; number?: string; name?: string; dob?: string; address?: string };
  const [aadhaarRead, setAadhaarRead] = useState<AadhaarRead | null>(null);
  const [aadhaarBackRead, setAadhaarBackRead] = useState<AadhaarRead | null>(null);
  const [emiOpen, setEmiOpen] = useState(false);
  useEffect(() => {
    const file = form.aadharFront instanceof File ? form.aadharFront : null;
    if (!file) { setAadhaarRead(null); return; }
    let current = true; // false once a newer photo replaced this one
    setAadhaarRead({ state: 'reading' });
    readAadhaarPhoto(file).then(card => {
      if (!current) return;
      const digits = String(card?.aadhaar_number || '').replace(/\D/g, '');
      if (digits.length < 4) { setAadhaarRead({ state: 'failed' }); return; }
      setAadhaarRead({ state: 'done', number: `XXXX XXXX ${digits.slice(-4)}`, name: card?.full_name || undefined, dob: card?.dob || undefined });
    });
    return () => { current = false; };
  }, [form.aadharFront]);
  useEffect(() => {
    const file = form.aadharBack instanceof File ? form.aadharBack : null;
    if (!file) { setAadhaarBackRead(null); return; }
    let current = true;
    setAadhaarBackRead({ state: 'reading' });
    readAadhaarPhoto(file).then(card => {
      if (!current) return;
      const address = String(card?.address || '').trim();
      setAadhaarBackRead(address ? { state: 'done', address } : { state: 'failed' });
    });
    return () => { current = false; };
  }, [form.aadharBack]);
  const [presentedLenders, setPresentedLenders] = useState<any[]>([]);
  // selectedLoanId also holds the step-2 "Link Loan Account" number, so it
  // alone doesn't prove a lender was picked; an account number is not a lender.
  const isLinkedLoanAccount = (value: string) => !!value && autoLoans.some(l => String(l.account_number) === String(value));
  // DOB: from the PAN check, else from the credit report (the PAN answer is not kept in a draft).
  const customerDob: string | undefined = panData?.dob || fullReport?.personal?.dob || undefined;
  const selectedLender: string = selectedBankDetails?.bank_name
    || selectedBankDetails?.financier_name
    || (selectedLoanId && !isLinkedLoanAccount(selectedLoanId) ? selectedLoanId : '');

  // New Car Dropdowns State from DB Price Cache
  const [carMakes, setCarMakes] = useState<string[]>([]);
  const [carModels, setCarModels] = useState<string[]>([]);
  const [carCities, setCarCities] = useState<string[]>([]);
  const [carVariants, setCarVariants] = useState<any[]>([]);
  const [carImageUrl, setCarImageUrl] = useState<string>('');

  // Fetch Makes
  useEffect(() => {
    if (step === 2 && form.case_type === 'new_car_purchase' && carMakes.length === 0) {
      fetch(`${API_URL}/add-lead/car-makes`, {
        headers: getAuthHeaders()
      })
        .then(res => res.json())
        .then(data => setCarMakes(Array.isArray(data) ? data : []))
        .catch(err => console.error(err));
    }
  }, [step, form.case_type]);

  // Fetch Models when Make changes
  useEffect(() => {
    if (form.car_make) {
      fetch(`${API_URL}/add-lead/car-models?make=${encodeURIComponent(form.car_make)}`, {
        headers: getAuthHeaders()
      })
        .then(res => res.json())
        .then(data => setCarModels(Array.isArray(data) ? data : []))
        .catch(err => console.error(err));
    } else {
      setCarModels([]);
      setCarCities([]);
      setCarVariants([]);
      setCarImageUrl('');
    }
  }, [form.car_make]);

  // Fetch Cities when Model changes
  useEffect(() => {
    if (form.car_make && form.car_model) {
      fetch(`${API_URL}/add-lead/car-cities?make=${encodeURIComponent(form.car_make)}&model=${encodeURIComponent(form.car_model)}`, {
        headers: getAuthHeaders()
      })
        .then(res => res.json())
        .then(data => setCarCities(Array.isArray(data) ? data : []))
        .catch(err => console.error(err));
    } else {
      setCarCities([]);
      setCarVariants([]);
      setCarImageUrl('');
    }
  }, [form.car_model]);

  // Fetch Variants when City changes
  useEffect(() => {
    if (form.car_make && form.car_model && form.city) {
      fetch(`${API_URL}/add-lead/car-variants?make=${encodeURIComponent(form.car_make)}&model=${encodeURIComponent(form.car_model)}&city=${encodeURIComponent(form.city)}`, {
        headers: getAuthHeaders()
      })
        .then(res => res.json())
        .then(data => {
          if (data) {
            if (Array.isArray(data)) {
              setCarVariants(data);
              setCarImageUrl('');
            } else {
              setCarVariants(data.variants || []);
              setCarImageUrl(data.image_url || '');
            }
          }
        })
        .catch(err => console.error(err));
    } else {
      setCarVariants([]);
      setCarImageUrl('');
    }
  }, [form.city]);

  // Step 1 Mutation
  const step1Mutation = useMutation({
    mutationFn: async (data: any) => {
      const endpoint = data.case_type === 'new_car_purchase' ? 'new-car-step1' : 'step1';
      const res = await fetch(`${API_URL}/add-lead/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify(data)
      });
      if (!res.ok) {
        const text = await res.text();
        let errStr = text;
        try { errStr = JSON.parse(text).error || text; } catch (e) { }
        throw new Error(errStr);
      }
      return res.json();
    },
    onSuccess: (data) => {
      setDropdowns(data.dropdowns);
      setAutoLoans(data.autoLoans || []);
      if (data.fullReport) {
        setFullReport(data.fullReport);
      }
      if (data.creditScore) {
        setCreditScore(data.creditScore);
      }
      if (data.dropdowns?.emails && data.dropdowns.emails.length > 0) {
        setSelectedEmail(prev => prev || data.dropdowns.emails[0]);
      } else {
        setSelectedEmail('other');
      }
      if (data.dropdowns?.addresses && data.dropdowns.addresses.length > 0) {
        setSelectedAddress(prev => prev || data.dropdowns.addresses[0]);
      } else {
        setSelectedAddress('other');
        if (data.rcData?.full_rc_data?.present_address || data.rcData?.present_address) {
          setManualAddress(prev => prev || data.rcData.full_rc_data?.present_address || data.rcData.present_address);
        }
      }
      if (data.rcData) {
        setRcData(data.rcData);
        setRcLookupFailed(false);
        setShowRcOcrForm(false);
      } else {
        if (form.case_type !== 'new_car_purchase') setRcLookupFailed(true);
      }
      if (data.vehicleAge) {
        setVehicleAge(data.vehicleAge);
      }
      if (data.financeStatus) {
        setFinanceStatus(data.financeStatus);
      }
      setShowDropdowns(true);
      toast.success(Object.keys(data.fullReport || {}).length > 0 ? 'Lead initialized. CIBIL & vehicle data fetched!' : 'Lead initialized. Vehicle data fetched!');

      // Laptop: step 1 asks nothing more once the report is in, so go on to the vehicle step
      // (the step change saves the draft). Without the RC the form stays here for the RC photos.
      if ((data.rcData || form.case_type === 'new_car_purchase')) {
        advanceAfterStep1Ref.current = true;
        return;
      }
      setTimeout(() => {
        if (form.customer_name && form.mobile && (form.case_type === 'new_car_purchase' || form.vehicle_number) && form.case_type) {
          saveLeadMutation.mutate();
        }
      }, 500);
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to initialize lead');
    }
  });

  // The credit report service is down: nothing in the form is wrong. Any other step 1 error
  // (such as a PAN that does not match the mobile number) must be corrected, not skipped.
  const creditReportDown = step1Mutation.isError && /not available right now/i.test(step1Mutation.error?.message || '');
  const canSkipCreditReport = creditReportDown && !!form.customer_name &&
    step1Mutation.variables?.mobile === form.mobile && step1Mutation.variables?.pan_number === form.pan_number;

  // Same skip as the consent popup, which does not open once the customer has given consent.
  const continueWithoutReport = () => {
    if (step1FormRef.current?.reportValidity()) step1Mutation.mutate({ ...form, skipCibil: true });
  };

  // Fetch Step 2 Details
  const fetchDetails = async () => {
    try {
      const res = await fetch(`${API_URL}/add-lead/details`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ rc_number: form.vehicle_number, mobile: form.mobile })
      });
      // One plain message whatever the reason is (number not found, vehicle service down).
      if (!res.ok) throw new Error('Vehicle details could not be loaded. Check the vehicle number and try again.');
      const data = await res.json();
      setRcData(data.rcData);
      setVehicleAge(data.vehicleAge);
      setFinanceStatus(data.financeStatus);
      if (data.autoLoans && data.autoLoans.length > 0) {
        setAutoLoans(data.autoLoans);
      }
      toast.dismiss('rc-lookup');
      if (vehicleRejectionReason(data.rcData)) return; // the popup says why
      goToStep(2);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Vehicle details could not be loaded. Please try again.', { id: 'rc-lookup' });
    }
  };



  const buildDraftPayload = () => ({
    ...withoutDocFields(form),
    leadId: isReapplyMode ? undefined : (leadId || createdLeadIdRef.current || undefined),
    reapply_from_lead_id: (isReapplyMode && loadId) ? loadId : undefined, // Support cloning from reapply
    reapply_from_loan_id: searchParams.get('reapply_loan') === 'true' ? (reapplyLoanIdRef.current || undefined) : undefined,
    selectedEmail: selectedEmail === 'other' ? manualEmail : selectedEmail,
    selectedAddress: selectedAddress === 'other' ? combinedManualAddress : selectedAddress,
    residenceType,
    selectedLoanId,
    loanStatus: loanStatusFilter,
    rc_data: rcData,
    vehicle_age: vehicleAge,
    finance_status: financeStatus,
    idvData,
    autoLoans,
    dropdowns,
    fullReport,
    creditScore,
    selectedBankDetails,
    presented_lenders: (presentedLenders && presentedLenders.length > 0) ? presentedLenders : (selectedBankDetails?.presented_lenders || null),
    currentStep: step,
    // So a reopened draft does not verify the PAN again. Only a verified answer, and only the
    // fields the page uses; a PAN read from the card photo (OCR) is not saved.
    pan_data: panData && panData.source !== 'ocr_fallback'
      ? { pan_number: panData.pan_number, full_name: panData.full_name, dob: panData.dob || null }
      : null,
    kilometers: kilometers || null,
    saved_by: user?.name || user?.phone || 'Unknown',
    assigned_to: form.assignedTo || null,
    manufacture_date: rcData?.full_rc_data?.manufacturing_date_formatted || rcData?.full_rc_data?.manufacturing_date || rcData?.manufacture_date || rcData?.maker_year || null,
    maker_name: rcData?.maker_name || rcData?.maker_description || rcData?.full_rc_data?.maker_description || '',
    model_variant_name: rcData?.model_name || rcData?.maker_model || rcData?.full_rc_data?.maker_model || '',
  });

  const saveLeadMutation = useMutation({
    mutationFn: async () => {
      if (!form.customer_name || !form.mobile || !form.case_type || (form.case_type !== 'new_car_purchase' && !form.vehicle_number)) {
        throw new Error('Please fill Customer Name, Mobile, Case Type, and Vehicle Number before saving the draft');
      }
      const res = await fetch(`${API_URL}/add-lead/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify(buildDraftPayload())
      });
      if (!res.ok) throw new Error(await serverMessage(res, 'Draft could not be saved. Please try again.'));
      return res.json();
    },
    onSuccess: (data) => {
      if (!silentSaveRef.current) toast.success(`Draft saved by ${user?.name || user?.phone || 'you'}!`);
      setLastSavedBy(user?.name || user?.phone || 'Unknown');
      if (data?.id) {
        createdLeadIdRef.current = String(data.id);
        if (leadKind && !loadId && !isReapplyMode) writeUnsavedLead(leadKind, user?.id, { leadId: String(data.public_id || data.id) });
      }
      // Update URL with leadId so refresh loads the draft (keeping a step the page already moved to)
      if (data?.id && !leadId) {
        const url = new URL(window.location.href);
        // The URL and the saved draft carry the public id: live answers 404 to a bare lead number.
        url.searchParams.set('leadId', String(data.public_id || data.id));
        if (!url.searchParams.get('step')) url.searchParams.set('step', String(step));
        window.history.replaceState({}, '', url.toString());
      }
    },
    onSettled: () => {
      if (!silentSaveRef.current) isMutatingRef.current = false;
      silentSaveRef.current = false;
    }
  });

  // Saves the draft quietly when the partner moves forward, so a refresh reopens
  // it with every detail (the same Save Draft call as the desktop button). Needs
  // the fields the draft API requires; skipped while a save or the final submit runs.
  const autoSaveDraft = () => {
    if (isReapplyMode || saveLeadMutation.isPending || submitLeadMutation.isPending || isMutatingRef.current) return;
    if (!form.customer_name || !form.mobile || !form.case_type || (form.case_type !== 'new_car_purchase' && !form.vehicle_number)) return;
    silentSaveRef.current = true;
    saveLeadMutation.mutate();
  };
  React.useEffect(() => {
    if (!pendingAutoSaveRef.current) return;
    pendingAutoSaveRef.current = false;
    autoSaveDraft();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  React.useEffect(() => {
    if (!advanceAfterStep1Ref.current || !showDropdowns || step !== 1) return;
    advanceAfterStep1Ref.current = false;
    goToStep(2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showDropdowns, rcData, step]);

  // Save the draft as soon as a lender is picked. The choice otherwise lives
  // only in memory, and a mobile page reload (camera, app switch) dropped it
  // while the URL kept the user on a later step.
  const pendingLenderSaveRef = React.useRef(false);
  React.useEffect(() => {
    if (!pendingLenderSaveRef.current || !selectedLender || isReapplyMode) return;
    const draftLeadId = leadId || createdLeadIdRef.current;
    if (!draftLeadId) return;
    pendingLenderSaveRef.current = false;
    fetch(`${API_URL}/add-lead/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify(buildDraftPayload())
    })
      .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); })
      .catch(err => console.error('[add-lead] Could not save the selected lender to the draft:', err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLender, selectedBankDetails, step]);

  // Never sit on step 5+ without a lender (e.g. a reload restored ?step=7 but
  // not the in-memory lender) — send the user back to pick one.
  React.useEffect(() => {
    if (!draftLoaded || draftLoadFailed || step < 5 || selectedLender) return;
    toast.error('Please select a bank to proceed.');
    setStep(4);
    const url = new URL(window.location.href);
    url.searchParams.set('step', '4');
    window.history.replaceState({}, '', url.toString());
  }, [draftLoaded, draftLoadFailed, step, selectedLender]);

  const submitLeadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedLender) {
        throw new Error('Please select a bank (step 4) before submitting.');
      }
      // 1. Map AddLead form to Loan Payload
      const cleanDate = (d: any): string | null => {
        if (typeof d === 'number' && Number.isInteger(d) && d >= 1900 && d <= 2100) {
          return `${d}-01-01`;
        }
        if (!d || typeof d !== 'string') return null;
        const trimmed = d.trim();
        if (!trimmed) return null;
        if (/^\d{4}$/.test(trimmed)) return `${trimmed}-01-01`;
        const ym = trimmed.match(/^(\d{4})[\/-](\d{1,2})$/);
        if (ym) {
          const mm = Number(ym[2]);
          if (mm >= 1 && mm <= 12) return `${ym[1]}-${String(mm).padStart(2, '0')}-01`;
        }
        const my = trimmed.match(/^(\d{1,2})[\/-](\d{4})$/);
        if (my) {
          const mm = Number(my[1]);
          if (mm >= 1 && mm <= 12) return `${my[2]}-${String(mm).padStart(2, '0')}-01`;
        }
        const dmy = trimmed.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
        if (dmy) {
          const dd = Number(dmy[1]);
          const mm = Number(dmy[2]);
          const yyyy = Number(dmy[3]);
          if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
            const dt = new Date(Date.UTC(yyyy, mm - 1, dd));
            if (dt.getUTCFullYear() === yyyy && dt.getUTCMonth() === mm - 1 && dt.getUTCDate() === dd) {
              return `${dmy[3]}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
            }
          }
        }
        return trimmed;
      };

      const rawMfgDate = cleanDate(
        rcData?.full_rc_data?.manufacturing_date_formatted ||
        rcData?.full_rc_data?.manufacturing_date ||
        rcData?.manufacture_date ||
        rcData?.maker_year ||
        null
      );

      const isNewCarPurchase = form.case_type === 'new_car_purchase';
      const payload = {
        // CRITICAL: links the loan back to the draft lead — the one in the URL, or the draft saved during this visit.
        lead_id: isReapplyMode ? undefined : (leadId || createdLeadIdRef.current || undefined),
        reapply_from_lead_id: (isReapplyMode && loadId) ? loadId : undefined,
        reapply_from_loan_id: searchParams.get('reapply_loan') === 'true' ? (reapplyLoanIdRef.current || undefined) : undefined,
        applicant_name: form.customer_name,
        customer_name: form.customer_name,
        mobile: form.mobile,
        pan_number: form.pan_number,
        case_type: form.case_type === 'used_car_purchase' ? 'Used Car-purchase' :
          form.case_type === 'used_car_refinance' ? 'Used Car-Refinance' :
            form.case_type === 'used_car_bt_topup' ? 'Used Car BT/Top-up' : form.case_type,
        vehicle_number: form.case_type === 'new_car_purchase' ? null : form.vehicle_number,
        finance_status: financeStatus,
        vehicle_age: vehicleAge,
        manufacturing_date: rawMfgDate,

        // Address & Email Details
        current_address: selectedAddress === 'other' ? combinedManualAddress : selectedAddress,
        email: selectedEmail === 'other' ? manualEmail : selectedEmail,

        // Vehicle Details from RC API (a new car has no RC: its make / model / variant / fuel are the car picked above)
        engine_number: rcData?.vehicle_engine_number || rcData?.full_rc_data?.vehicle_engine_number || rcData?.full_rc_data?.engine_number || null,
        chassis_number: rcData?.vehicle_chasi_number || rcData?.full_rc_data?.vehicle_chasi_number || rcData?.full_rc_data?.chassis_number || null,
        owner_name: rcData?.owner_name || rcData?.full_rc_data?.owner_name || null,
        maker_name: isNewCarPurchase ? (form.car_make || '') : (rcData?.maker_name || rcData?.maker_description || rcData?.full_rc_data?.maker_description || ''),
        maker_model: isNewCarPurchase ? (form.car_model || '') : (rcData?.model_name || rcData?.maker_model || rcData?.full_rc_data?.maker_model || ''),
        model_variant_name: isNewCarPurchase ? (form.car_variant || '') : (rcData?.model_name || rcData?.maker_model || rcData?.full_rc_data?.maker_model || ''),
        fuel_type: isNewCarPurchase ? (form.car_fuel || null) : (rcData?.fuel_type || rcData?.full_rc_data?.fuel_type || null),
        ownership_type: rcData?.full_rc_data?.owner_number === '1' ? 'First Owner' :
          rcData?.full_rc_data?.owner_number === '2' ? 'Second Owner' :
            rcData?.full_rc_data?.owner_number === '3' ? 'Third Owner' :
              rcData?.full_rc_data?.owner_number === '4' ? 'Fourth Owner' : rcData?.full_rc_data?.owner_number || null,
        financer: rcData?.financer || rcData?.full_rc_data?.financer || null,
        registered_at: rcData?.registered_at || rcData?.full_rc_data?.registered_at || null,
        insurance_company: rcData?.insurance_company || rcData?.full_rc_data?.insurance_company || null,
        insurance_valid_upto: cleanDate(rcData?.insurance_upto || rcData?.insurance_valid_upto || rcData?.full_rc_data?.insurance_upto || rcData?.full_rc_data?.insurance_valid_upto),
        pucc_valid_upto: cleanDate(rcData?.pucc_upto || rcData?.pucc_valid_upto || rcData?.full_rc_data?.pucc_upto || rcData?.full_rc_data?.pucc_valid_upto),

        // Map Bank
        financier_name: selectedLender || null,
        financier_branch_name: selectedBankDetails?.branchName || null,
        financier_executive_name: selectedBankDetails?.salesManagerName || null,
        financier_executive_mobile: selectedBankDetails?.salesManagerMobile || null,
        financier_area_manager_name: selectedBankDetails?.areaManagerName || null,
        financier_area_manager_mobile: selectedBankDetails?.areaManagerMobile || null,

        // Loan & EMI Details from selected lender
        loan_amount: selectedBankDetails?.maxLoanAmountNumeric || selectedBankDetails?.loanAmountNumeric || null,
        loan_amount_required: selectedBankDetails?.maxLoanAmountNumeric || selectedBankDetails?.loanAmountNumeric || null,
        lead_loan_amount: selectedBankDetails?.maxLoanAmountNumeric || selectedBankDetails?.loanAmountNumeric || null,
        min_loan_amount: selectedBankDetails?.minLoanAmountNumeric || null,
        max_loan_amount: selectedBankDetails?.maxLoanAmountNumeric || selectedBankDetails?.loanAmountNumeric || null,
        tentative_value: selectedBankDetails?.tentativeValue || null,
        roi: selectedBankDetails?.roiNumeric || null,
        irr: selectedBankDetails?.roiNumeric || null,
        interest_rate: selectedBankDetails?.roiNumeric || null,
        tenure: selectedBankDetails?.tenureNumeric || null,
        emi: selectedBankDetails?.maxEmiNumeric || selectedBankDetails?.emiNumeric || null,
        emi_amount: selectedBankDetails?.maxEmiNumeric || selectedBankDetails?.emiNumeric || null,
        min_emi: selectedBankDetails?.minEmiNumeric || null,
        max_emi: selectedBankDetails?.maxEmiNumeric || selectedBankDetails?.emiNumeric || null,

        stage_data: {
          selectedBankDetails: selectedBankDetails || null,
          presented_lenders: (presentedLenders && presentedLenders.length > 0) ? presentedLenders : (selectedBankDetails?.presented_lenders || null),
          idvData: idvData || null,
          rcData: rcData || null,
          residenceType,
          hasOfficeSetup: form.hasOfficeSetup || undefined,
          agricultureLandOwnership: form.agricultureLandOwnership || undefined,
          dairyIncome: form.dairyIncome || undefined,
          numberOfCattles: form.numberOfCattles || undefined,
          jamabandhiAvailable: form.jamabandhiAvailable || undefined,
          employerType: form.employerType || undefined,
          car_fuel: form.car_fuel || undefined,
          // The new car picked in Add Lead, shown on the loan file (Vehicle Info).
          new_car: isNewCarPurchase ? {
            make: form.car_make || null,
            model: form.car_model || null,
            variant: form.car_variant || null,
            city: form.city || null,
            ex_showroom_price: Number(form.ex_showroom_price) || null,
            on_road_price: Number(form.price) || null,
            fuel: form.car_fuel || null,
            road_tax: Number(form.car_rto) || null,
            insurance: Number(form.car_insurance) || null,
            tcs: form.car_tcs !== '' && form.car_tcs != null ? Number(form.car_tcs) : null,
            list_on_road_price: Number(form.car_list_on_road) || null,
          } : undefined
        },

        // Income Details
        income_source: form.incomeSource,
        company_name: form.companyName,
        designation: form.designation,
        current_job_years: form.currentJobYears,
        total_work_exp: form.totalWorkExp,
        net_monthly_salary: form.netMonthlySalary,
        salary_credit_mode: form.salaryCreditMode,
        salary_slip_available: form.salarySlipAvailable,
        itr_available: form.itrAvailable,
        annual_income_itr: form.annualIncomeItr,
        profile: form.profile,
        business_name: form.businessName,
        business_type: form.businessType,
        business_vintage: form.businessVintage,
        has_office_setup: form.hasOfficeSetup,
        professional_subtype: form.professionalSubtype,
        practice_experience: form.practiceExperience,
        freelancer_subtype: form.freelancerSubtype,
        other_income_type: form.otherIncomeType,

        // Personal Details
        marital_status: form.maritalStatus,
        spouse_name: form.spouseName,
        mother_name: form.motherName,

        // Set explicitly as submitted status
        application_stage: 'SUBMITTED',
        status: 'submitted',
        assigned_to: form.assignedTo || null,
        sourcing_person_name: form.assignedTo && assignableUsers.length ? (assignableUsers.find((u:any) => String(u.id) === String(form.assignedTo))?.full_name || null) : null
      };

      // 2. Create the Loan (only once — reuse it on retry so we never create duplicates)
      let loanId = createdLoanIdRef.current;
      let loanData;
      if (!loanId) {
        const res = await fetch(`${API_URL}/loans`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
          body: JSON.stringify(payload)
        });
        if (!res.ok) {
          const text = await res.text();
          let msg = text;
          try { msg = JSON.parse(text).error || text; } catch (e) { }
          throw new Error(msg);
        }
        loanData = await res.json();
        loanId = loanData.id;
        createdLoanIdRef.current = loanId;
      }

      // 3. Upload Documents
      const docFieldMap: { [key: string]: string } = {
        aadharFront: 'aadhar_front', aadharBack: 'aadhar_back', panCard: 'pan_card',
        rcFront: 'rc_front', rcBack: 'rc_back', customerPhoto: 'customer_photo',
        drivingLicence: 'driving_licence', lightBill: 'light_bill', bankStatement: 'bank_statement',
        cheque: 'cheque', incomeProof: 'income_proof', rentAgreement: 'rent_agreement',
        disbursementMemo: 'disbursement_memo', insurance: 'insurance', customerLedger: 'customer_ledger',
        loanTrack: 'loan_track',
        vehicleQuotation: 'vehicle_quotation', salarySlip: 'salary_slip', form16: 'form_16', form26as: 'form_26as',
        itrFy2526: 'itr_fy2526', computationFy2526: 'computation_fy2526', itrFy2425: 'itr_fy2425', computationFy2425: 'computation_fy2425'
      };

      // One file at a time (many large files at once over a phone's WiFi can drop a
      // connection, which the browser reports only as "Failed to fetch"). Each file
      // gets one retry; files that already went up are remembered, so pressing
      // Submit again after a failure sends only what is left.
      const uploads: { file: File; docType: string }[] = Object.entries(docFieldMap).flatMap(([field, docType]) => {
        const val = (form as any)[field];
        if (!val) return [];
        return (Array.isArray(val) ? val : [val])
          .filter((file: unknown): file is File => file instanceof File)
          .map((file: File) => ({ file, docType }));
      });
      for (const { file, docType } of uploads) {
        if (uploadedDocsRef.current.has(file)) continue;
        let lastError: unknown = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const formData = new FormData();
            formData.append('document', file);
            formData.append('document_type', docType);
            formData.append('loan_id', String(loanId));
            const resp = await fetch(`${API_URL}/documents`, {
              method: 'POST',
              headers: getAuthHeaders(),
              body: formData,
            });
            if (!resp.ok) {
              const errText = await resp.text().catch(() => 'Upload failed');
              throw new Error(`${docType}: ${resp.status} ${errText}`);
            }
            uploadedDocsRef.current.add(file);
            lastError = null;
            break;
          } catch (err) {
            lastError = err;
            if (attempt === 0) await new Promise(r => setTimeout(r, 1500));
          }
        }
        if (lastError) {
          const label = docType.replace(/_/g, ' ');
          // The server's reply stays out of the message; only a dropped connection is worth naming.
          const reason = lastError instanceof TypeError ? ' (the connection dropped)' : '';
          throw new Error(`The loan is created, but "${label}" could not be uploaded${reason}. Press Submit again to send the remaining documents.`);
        }
      }
      return { id: loanId, public_id: loanData?.public_id, loan_number: loanData?.loan_number };
    },
    onSuccess: (result: { id?: string | number; public_id?: string; loan_number?: string }) => {
      toast.success('Lead converted to Loan successfully!');
      if (leadKind) clearUnsavedLead(leadKind);
      // Confirm with the Loan ID and next steps.
      setSubmittedLoan({ id: result?.id, public_id: result?.public_id, loan_number: result?.loan_number });
      window.scrollTo(0, 0);
    },
    onError: (error: any) => {
      try {
        const parsed = JSON.parse(error.message);
        toast.error(parsed.error || parsed.message || 'Failed to convert lead to loan');
      } catch (e) {
        toast.error(error.message || 'Failed to convert lead to loan');
      }
    },
    onSettled: () => {
      isMutatingRef.current = false;
    }
  });


  // Pre-fetched IDV State
  const [idvData, setIdvData] = useState<any>(null);
  const [idvLoading, setIdvLoading] = useState<boolean>(false);
  // The last car value lookup failed (or found nothing): the value box says so and a tap tries again.
  const [idvFailed, setIdvFailed] = useState<boolean>(false);

  // On Step 2, if RC details are missing (e.g. draft/reapply loaded directly to step 2),
  // fetch them from /add-lead/details so the vehicle section is never blank.
  React.useEffect(() => {
    if (step === 2 && !rcData && form.vehicle_number) {
      fetch(`${API_URL}/add-lead/details`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ rc_number: form.vehicle_number, mobile: form.mobile })
      })
        .then(async res => {
          if (!res.ok) return null;
          return res.json();
        })
        .then(data => {
          if (data?.rcData) {
            setRcData(data.rcData);
            setRcLookupFailed(false);
            if (data.vehicleAge) setVehicleAge(data.vehicleAge);
            if (data.financeStatus) setFinanceStatus(data.financeStatus);
          } else if (form.case_type !== 'new_car_purchase') {
            setRcLookupFailed(true);
          }
        })
        .catch(err => {
          console.error("Auto RC Fetch Error:", err);
          if (form.case_type !== 'new_car_purchase') setRcLookupFailed(true);
        });
    }
  }, [step, rcData]);

  // RC OCR fallback — only reachable once the automated lookup above has
  // actually failed (rcLookupFailed). Extracts the same fields from
  // uploaded RC front/back photos and persists them server-side (rc_cache),
  // overriding any stale/failed cache entry for this vehicle number, so the
  // rest of the app (vehicle age, BRE, loan conversion) sees it exactly as
  // if the automated lookup had succeeded.
  const extractRcOcrMutation = useMutation({
    mutationFn: async () => {
      if (!rcOcrFront && !rcOcrBack) throw new Error('Upload at least one RC image (front and/or back).');
      const formData = new FormData();
      if (rcOcrFront) formData.append('documents', rcOcrFront);
      if (rcOcrBack) formData.append('documents', rcOcrBack);
      formData.append('rc_number', form.vehicle_number);
      const res = await fetch(`${API_URL}/link-loan/rc-extract-ocr`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to extract RC details');
      return data;
    },
    onSuccess: (data) => {
      setRcData(data.rcData);
      setRcLookupFailed(false);
      if (data.vehicleAge) setVehicleAge(data.vehicleAge);
      if (data.financeStatus) setFinanceStatus(data.financeStatus);
      // If the registration number OCR actually read off the document
      // differs from what was typed, that's a real correction (wrong photo,
      // typo, etc.) — propagate it into form.vehicle_number here so it's
      // the single source of truth everywhere downstream (draft save, lead
      // creation, convert-to-loan) instead of leaving the typed number and
      // the document's real number inconsistent across the app.
      const correctedVehicleNumber = data.rcData?.vehicle_number_mismatch
        ? data.rcData?.extracted_registration_number
        : null;
      // Same File objects also flow into the existing mandatory-document
      // upload step (Convert to Loan already uploads form.rcFront/rcBack as
      // rc_front/rc_back) — so the loan officer doesn't have to upload the
      // same RC photos a second time for the document checklist.
      setForm(f => ({ ...f, vehicle_number: correctedVehicleNumber || f.vehicle_number, rcFront: rcOcrFront || f.rcFront, rcBack: rcOcrBack || f.rcBack }));
      const missingModel = !String(data.rcData?.model_name || data.rcData?.full_rc_data?.maker_model || '').trim();
      setShowRcOcrForm(missingModel);
      if (correctedVehicleNumber) {
        toast.success(`Vehicle number corrected to ${correctedVehicleNumber} (matches the uploaded RC) — everything else has been updated to match.`, { duration: 6000 });
      }
      if (missingModel) {
        toast.warning('RC extracted, but vehicle model was missing. Please upload the RC back/clear photo so model details are captured.', { duration: 7000 });
      } else if (!correctedVehicleNumber) {
        toast.success(data.rcData?.needsReview ? 'RC details extracted — please double-check (low confidence).' : 'RC details extracted successfully!');
      }
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to extract RC details from the uploaded image(s).');
    },
  });

  // Auto-run OCR extraction shortly after an RC image is chosen, instead of
  // requiring the "Extract & Fill" button. Debounced so picking front then
  // back a moment later triggers one extraction (with both images) rather
  // than two separate OCR calls.
  React.useEffect(() => {
    if (!rcOcrFront && !rcOcrBack) return;
    if (extractRcOcrMutation.isPending) return;
    const t = setTimeout(() => {
      extractRcOcrMutation.mutate();
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rcOcrFront, rcOcrBack]);

  // PAN OCR fallback — only shown once /kyc/verify-pan has failed. The backend
  // reads the PAN card photo and saves it in pan_cache exactly like a verified
  // PAN, so a later verify-pan for the same number finds it.
  const extractPanOcrMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('document', file);
      formData.append('pan_number', form.pan_number);
      const res = await fetch(`${API_URL}/kyc/pan-extract-ocr`, {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to read the PAN card');
      return { data, file };
    },
    onSuccess: ({ data, file }) => {
      const payload = data.data;
      setPanData(payload);
      setPanLookupFailed(false);
      // The PAN printed on the card wins over a mistyped one. The same photo
      // also fills the PAN Card document slot so it isn't uploaded twice.
      setForm(f => ({
        ...f,
        pan_number: payload.pan_number || f.pan_number,
        customer_name: f.customer_name || payload.full_name,
        panCard: file,
      }));
      if (data.pan_mismatch) {
        toast.success(`PAN corrected to ${payload.pan_number} (as printed on the uploaded card).`, { duration: 6000 });
      } else {
        toast.success(payload.needs_review ? 'PAN details read from the card — please double-check.' : 'PAN details read from the card!');
      }
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to read the PAN card.');
    },
  });

  React.useEffect(() => {
    if (!panOcrFile || extractPanOcrMutation.isPending) return;
    extractPanOcrMutation.mutate(panOcrFile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panOcrFile]);

  React.useEffect(() => {
    // Waits for a draft to finish loading: before that the vehicle number is still empty, and the
    // lookup used to run once with nothing to send and never again. A failed lookup is not repeated
    // on its own (the value box offers a retry).
    if (step === 2 && draftLoaded && !idvData && !idvLoading && !idvFailed && (form.vehicle_number || rcData?.rc_number)) {
      setIdvLoading(true);
      const rcNumber = form.vehicle_number || rcData?.rc_number || rcData?.full_rc_data?.rc_number;
      // The very first automatic IDV calculation never sent any kilometers
      // at all (undefined), so n8n valued the car with no mileage input and
      // the Kilometers box was left blank with nothing to show. Seed a
      // standard-assumption estimate (~12,000 km/year, matching Indian
      // used-car industry convention) from the vehicle's age, so the first
      // calculation already factors in a reasonable mileage and the input
      // isn't empty — the user can still override it and hit Send for a
      // precise, odometer-based value.
      const ageMatch = vehicleAge.match(/(\d+)\s*yr\s*(\d+)\s*m/i);
      const estimatedKm = ageMatch
        ? Math.round((Number(ageMatch[1]) + Number(ageMatch[2]) / 12) * 12000 / 1000) * 1000
        : null;
      if (estimatedKm && !kilometers) setKilometers(String(estimatedKm));
      fetch(`${API_URL}/find-lender/idv`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ id_number: rcNumber, kilometers: estimatedKm ? String(estimatedKm) : undefined })
      })
        .then(res => res.json())
        .then(rawData => {
          let data = rawData;
          if (Array.isArray(data) && data.length > 0) {
            const first = data[0];
            data = first?.json || first?.output || first?.data || first;
          }
          const val = data?.data?.fair_market_retail_value || data?.fair_market_retail_value || data?.data?.book_value || data?.book_value || data?.data?.dealer_purchase_price || data?.dealer_purchase_price || data?.data?.idv_value || data?.idv_value || data?.idv || data?.vehicle_value;
          if (val && Number(val) > 0) {
            setIdvData(data);
          } else if (data?.error === 'IDV not found in both systems' || data?.error?.includes('not found')) {
            setIdvData({ not_found_allowed: true });
          } else {
            setIdvFailed(true);
          }
        })
        .catch(() => setIdvFailed(true))
        .finally(() => setIdvLoading(false));
    }
    // Also runs when the draft finishes loading or the vehicle number arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, draftLoaded, form.vehicle_number, rcData?.rc_number]);

  // km: kilometers just saved (the state update is not read until the next render).
  const refreshIdv = (km: string = kilometers) => {
    if (!form.vehicle_number && !rcData?.rc_number) {
      toast.error("Vehicle number not found");
      return;
    }
    setIdvLoading(true);
    setIdvFailed(false);
    fetch(`${API_URL}/find-lender/idv`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ id_number: form.vehicle_number || rcData?.rc_number, kilometers: km })
    })
      .then(res => res.json())
      .then(rawData => {
        // n8n wraps the real payload in an array — [{ json: {...} }] — the
        // initial auto-fetch on step load already unwraps this; this manual
        // refresh (the Kilometers "Send" button) was missing the same step,
        // so a kilometers-adjusted IDV response never matched any of the
        // value lookups below and silently fell through to "not available".
        let data = rawData;
        if (Array.isArray(data) && data.length > 0) {
          const first = data[0];
          data = first?.json || first?.output || first?.data || first;
        }
        const val = data?.data?.fair_market_retail_value || data?.fair_market_retail_value || data?.data?.book_value || data?.book_value || data?.data?.dealer_purchase_price || data?.dealer_purchase_price || data?.data?.idv_value || data?.idv_value || data?.data?.idv || data?.idv || data?.vehicle_value;
        if (val && Number(val) > 0) {
          setIdvData(data);
          toast.success("Tentative IDV fetched successfully!");
        } else if (data?.error === 'IDV not found in both systems' || data?.error?.includes('not found')) {
          setIdvData({ not_found_allowed: true });
          toast.success("Car value not found. You may proceed without it.");
        } else {
          setIdvFailed(true);
          toast.error("Could not get the car value right now. Please try again.");
        }
      })
      .catch(() => {
        setIdvFailed(true);
        toast.error("Could not get the car value right now. Please try again.");
      })
      .finally(() => setIdvLoading(false));
  };

  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkingVehicle || blockedByVehicle()) return;
    if (isLoanOps && !loadId && !form.assignedTo) {
      toast.error('Please select the sourcing member for this lead.');
      return;
    }


    // The customer name comes from the PAN check or the PAN card photo; the server rejects a lead without it.
    if (!form.customer_name) {
      setPanLookupFailed(true);
      toast.error('Please upload a clear photo of the PAN card.');
      return;
    }

    // PAN or mobile changed after the report came in: drop the old person's report and pull it again.
    const customerChanged = showDropdowns && !!reportForRef.current && reportForRef.current !== creditConsentKey;
    if (customerChanged) {
      reportForRef.current = '';
      setShowDropdowns(false);
      setCreditScore(0);
      setFullReport(null);
      setDropdowns({ emails: [], addresses: [] });
      setAutoLoans([]);
      setSelectedLoanId('');
      setSelectedEmail('');
      setManualEmail('');
      setSelectedAddress('');
      setManualAddress('');
    }

    if (!showDropdowns || customerChanged) {
      // The RC must be in before the credit report is pulled: no report for a vehicle we do not finance.
      setCheckingVehicle(true);
      // A lookup that already failed is not repeated here; step 1 on the server tries it again.
      const lookedUpRc = rcLookupFailed && !lookupInFlightRef.current.rc ? null : await lookupVehicle(form.vehicle_number);
      setCheckingVehicle(false);
      if (vehicleRejectionReason(lookedUpRc)) return; // the popup says why

      // Check if report is already cached to bypass OTP
      try {
        const cacheCheckRes = await fetch(`${API_URL}/link-loan/credit-report`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
          body: JSON.stringify({
            name: form.customer_name,
            mobile: form.mobile,
            pan: form.pan_number,
            check_cache_only: true
          }),
        });
        if (cacheCheckRes.ok) {
          const cacheCheckData = await cacheCheckRes.json();
          if (!cacheCheckData.cache_miss || cacheCheckData.consent_already_approved) {
            if (cacheCheckData.consent_already_approved) setCreditConsent({ key: creditConsentKey, approved: true });
            toast.success(
              !cacheCheckData.cache_miss
                ? 'Found cached credit report! Bypassing OTP.'
                : 'Verified customer consent found! Fetching report.'
            );
            step1Mutation.mutate(form);
            return;
          }
        }
      } catch (err) {
        console.error('Failed to check cache', err);
      }

      setShowConsentModal(true);
    } else {
      // Transition to step 2
      if (form.case_type === 'new_car_purchase' || rcData) {
        goToStep(2);
      } else {
        toast.info('Fetching vehicle details...', { id: 'rc-lookup' });
        fetchDetails();
      }
    }
  };

  // Mobile "Continue / Continue to vehicle": validates option cards and form fields, then submits step 1.
  const handleMobileStep1Next = () => {
    
    if (step1FormRef.current && !step1FormRef.current.checkValidity()) {
      step1FormRef.current.reportValidity();
      return;
    }
    step1FormRef.current?.requestSubmit();
  };

  // RC lookup when the vehicle number field is left (same call as before; shared by the desktop and mobile inputs).
  // Resolves with the RC found by this lookup, or null (nothing to look up, or not found).
  const lookupVehicle = async (vehicleNumber: string): Promise<Record<string, unknown> | null> => {
    const normalized = vehicleNumber.trim().toUpperCase();
    const existingRc = (rcData?.rc_number || rcData?.full_rc_data?.rc_number || '').toString().trim().toUpperCase();
    if (normalized && normalized.length >= 6 && form.case_type !== 'new_car_purchase' && (!rcData || existingRc !== normalized)) {
      // The keyboard-close path and the field's blur can both ask; look each number up once.
      if (lookupInFlightRef.current.rc === normalized) return lookupInFlightRef.current.rcPromise ?? null;
      lookupInFlightRef.current.rc = normalized;
      toast.info('Fetching vehicle details...', { id: 'rc-lookup' });
      const lookup = fetch(`${API_URL}/add-lead/details`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify({ rc_number: normalized, mobile: form.mobile })
      })
      .then(res => res.json())
      .then(data => {
        if (data?.rcData) {
          const found = { ...data.rcData, rc_number: data.rcData.rc_number || normalized };
          setRcData(found);
          setRcLookupFailed(false);
          setShowRcOcrForm(false);
          if (data.vehicleAge) setVehicleAge(data.vehicleAge);
          if (data.financeStatus) setFinanceStatus(data.financeStatus);
          // A vehicle we do not finance gets the popup instead of the "fetched" plate.
          if (vehicleRejectionReason(found)) toast.dismiss('rc-lookup');
          else toast.success('Vehicle details fetched successfully!', { id: 'rc-lookup' });
          return found as Record<string, unknown>;
        }
        setRcLookupFailed(true);
        toast.error('Vehicle details not found. Please upload RC.', { id: 'rc-lookup' });
        return null;
      })
      .catch(err => {
        console.error("Auto RC Fetch Error:", err);
        setRcLookupFailed(true);
        toast.error('Vehicle details not found. Please upload RC.', { id: 'rc-lookup' });
        return null;
      })
      .finally(() => {
        if (lookupInFlightRef.current.rc === normalized) lookupInFlightRef.current.rc = undefined;
      });
      lookupInFlightRef.current.rcPromise = lookup;
      return lookup;
    }
    return null;
  };
  const handleVehicleBlur = () => lookupVehicle(form.vehicle_number);


  // PAN lookup when the PAN field is left (same call as before; shared by the desktop and mobile inputs).
  // The name belongs to one PAN: another PAN must not keep it, and typing the first one again brings it back.
  const nameByPanRef = useRef<Record<string, string>>({});
  const currentPanRef = useRef(form.pan_number);
  currentPanRef.current = form.pan_number;
  const changePan = (panNumber: string) => {
    if (panNumber === form.pan_number) return;
    if (form.pan_number && form.customer_name) nameByPanRef.current[form.pan_number] = form.customer_name;
    setForm(f => ({ ...f, pan_number: panNumber, customer_name: nameByPanRef.current[panNumber] || '' }));
    setPanLookupFailed(false);
    setPanOcrFile(null);
    if (/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(panNumber)) lookupPan(panNumber);
  };
  const lookupPan = (panNumber: string) => {
    if (panNumber && panNumber.length === 10 && (!panData || panData.pan_number !== panNumber)) {
      if (lookupInFlightRef.current.pan === panNumber) return;
      lookupInFlightRef.current.pan = panNumber;
      toast.info('Fetching PAN details...', { id: 'pan-lookup' });
      fetch(`${API_URL}/kyc/verify-pan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify({ pan_number: panNumber })
      })
      .then(res => res.json())
      .then(data => {
        // Assuming response might be structured like data.data or direct data.
        // Update accordingly if data structure differs.
        const payload = data.data || data;
        // A late answer for a PAN that is no longer in the field must not touch the new one.
        if (currentPanRef.current !== panNumber) {
          if (payload?.full_name) nameByPanRef.current[panNumber] = payload.full_name;
          return;
        }
        if (payload && payload.full_name) {
          setPanData(payload);
          setPanLookupFailed(false);
          setForm(f => (f.customer_name ? f : { ...f, customer_name: payload.full_name }));
          toast.success('PAN details verified!', { id: 'pan-lookup' });
        } else {
          toast.error('PAN could not be verified. Check the number, or upload the PAN card.', { id: 'pan-lookup' });
          setPanData(null);
          setPanLookupFailed(true);
        }
      })
      .catch(err => {
        console.error("PAN Fetch Error:", err?.message || 'Verification failed');
        if (currentPanRef.current !== panNumber) return;
        toast.error('PAN could not be verified. Check the number, or upload the PAN card.', { id: 'pan-lookup' });
        setPanData(null);
        setPanLookupFailed(true);
      })
      .finally(() => {
        if (lookupInFlightRef.current.pan === panNumber) lookupInFlightRef.current.pan = undefined;
      });
    }
  };
  const handlePanBlur = () => { if (!panLookupFailed) lookupPan(form.pan_number); };

  // Mobile step 2: the RC facts as the app's vehicle snapshot (display only).
  const rcFull = rcData?.full_rc_data || {};

  // Documents step: each PAN / RC photo is read when added and checked against the lead (PAN number;
  // vehicle number, chassis and engine from the RC lookup). A card of another person or vehicle is
  // taken off its card again. A card that could not be read stays, marked as not checked. What is read
  // only shows on the card: it never goes into the form, a draft or the submit.
  type CardKey = 'panCard' | 'rcFront' | 'rcBack';
  type CardCheck = { state: 'reading' | 'match' | 'unchecked' | 'rejected'; card?: CardRead | null; message?: string };
  const [cardChecks, setCardChecks] = useState<Partial<Record<CardKey, CardCheck>>>({});
  const leadForCardsRef = useRef<Record<string, string | undefined>>({});
  leadForCardsRef.current = {
    pan_number: form.pan_number || undefined,
    vehicle_number: rcData?.rc_number || rcFull.rc_number || form.vehicle_number || undefined,
    chassis_number: rcData?.vehicle_chasi_number || rcFull.vehicle_chasi_number || rcFull.chassis_number || undefined,
    engine_number: rcData?.vehicle_engine_number || rcFull.vehicle_engine_number || rcFull.engine_number || undefined,
  };
  const checkCard = (key: CardKey, value: unknown) => {
    const file = value instanceof File ? value : null;
    if (!file) {
      // Keep the reason a wrong card was taken off until another file is added.
      setCardChecks(c => (c[key]?.state === 'rejected' ? c : { ...c, [key]: undefined }));
      return undefined;
    }
    let current = true; // false once a newer file replaced this one
    setCardChecks(c => ({ ...c, [key]: { state: 'reading' } }));
    const lead = key === 'panCard'
      ? { pan_number: leadForCardsRef.current.pan_number }
      : { vehicle_number: leadForCardsRef.current.vehicle_number, chassis_number: leadForCardsRef.current.chassis_number, engine_number: leadForCardsRef.current.engine_number };
    readCardPhoto(key === 'panCard' ? 'pan' : 'rc', file, lead).then(answer => {
      if (!current) return;
      if (answer?.match.status === 'mismatch') {
        const message = answer.match.message || 'This card does not match the lead. Upload the right one.';
        setCardChecks(c => ({ ...c, [key]: { state: 'rejected', card: answer.card, message } }));
        setForm(f => (f[key] === file ? { ...f, [key]: null } : f));
        toast.error(message, { duration: 7000 });
        return;
      }
      setCardChecks(c => ({
        ...c,
        [key]: answer?.match.status === 'match'
          ? { state: 'match', card: answer.card }
          : { state: 'unchecked', card: answer?.card ?? null, message: answer?.card ? 'Could not check this card against the lead.' : 'Could not read this card. Check it by hand.' },
      }));
    });
    return () => { current = false; };
  };
  useEffect(() => checkCard('panCard', form.panCard), [form.panCard]);
  useEffect(() => checkCard('rcFront', form.rcFront), [form.rcFront]);
  useEffect(() => checkCard('rcBack', form.rcBack), [form.rcBack]);
  const cardsChecking = Object.values(cardChecks).some(c => c?.state === 'reading');
  // What a PAN / RC card face shows: the details read from the photo, and a line for its check.
  const cardNote = (check?: CardCheck) => (check?.state === 'reading' ? 'Reading the card…' : check?.state === 'rejected' || check?.state === 'unchecked' ? check.message : undefined);
  const cardTone = (check?: CardCheck) => (check?.state === 'rejected' ? 'error' as const : check?.state === 'unchecked' ? 'warn' as const : 'muted' as const);
  const fmtDate = (d: string | undefined, opts: Intl.DateTimeFormatOptions) => (d ? new Date(d).toLocaleDateString('en-GB', opts) : 'N/A');
  const ownerNo = Number(rcData?.owner_number || rcFull.owner_number) || 1;
  const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
  const challan = formatPendingChallan(rcData?.challan_info);
  const idvValue = extractIdvValue(idvData);
  const mfgDate = rcData?.manufacturing_date_formatted || rcFull.manufacturing_date_formatted;
  const vehicleSnapshot = {
    plate: rcData?.rc_number || rcFull.rc_number || form.vehicle_number,
    title: [
      [rcData?.maker_name || rcFull.maker_description || rcFull.maker_name, rcData?.model_name || rcFull.maker_model || rcFull.model_name].filter(Boolean).join(' '),
      mfgDate ? new Date(mfgDate).getFullYear() : null,
    ].filter(Boolean).join(' · ') || 'Vehicle',
    badges: rcData && rcData.source !== 'ocr_fallback' ? ['RC verified'] : [],
    tiles: [
      { label: 'Resale value', value: idvLoading ? 'Calculating…' : idvValue ? `₹${idvValue.toLocaleString('en-IN')}` : '—' },
      { label: 'Owners', value: `${ordinal(ownerNo)} owner` },
      { label: 'Challans', value: challan ? (challan.pending ? challan.text : 'None') : '—', tone: challan?.pending ? 'bad' as const : 'warn' as const },
    ],
    rows: [
      { label: 'Owner name', value: rcData?.owner_name || 'N/A' },
      { label: 'Vehicle age', value: vehicleAge || 'Unknown' },
      { label: 'Fuel', value: rcData?.fuel_type || rcFull.fuel_type || 'Unknown' },
      { label: 'Existing loan on the car', value: financeStatus !== 'Not Financed' ? 'Yes' : 'No', tone: financeStatus !== 'Not Financed' ? 'bad' as const : 'good' as const },
      { label: 'Financer', value: rcData?.financer || rcFull.financer || 'N/A' },
      { label: 'Insurance valid till', value: fmtDate(rcData?.insurance_upto || rcFull.insurance_upto, { day: 'numeric', month: 'short', year: 'numeric' }) },
      { label: 'PUCC valid till', value: fmtDate(rcData?.pucc_upto || rcFull.pucc_upto, { day: 'numeric', month: 'short', year: 'numeric' }) },
      { label: 'Manufactured', value: fmtDate(mfgDate, { month: 'short', year: 'numeric' }) },
    ],
  };

  // Desktop step 2: the same RC facts in the Figma "Vehicle verification" order.
  const vehicleFields: VehicleField[] = [
    // No "Registered at", and no "Vehicle" (the name is already at the top of the card).
    { label: 'Model year', value: fmtDate(mfgDate, { year: 'numeric' }) },
    { label: 'Fuel', value: rcData?.fuel_type || rcFull.fuel_type || 'Unknown' },
    { label: 'Owner count', value: rcData?.owner_number || rcFull.owner_number ? String(ownerNo) : 'N/A' },
    { label: 'Existing finance', value: financeStatus === 'Not Financed' ? 'None' : rcData?.financer || rcFull.financer || 'Yes', tone: financeStatus === 'Not Financed' ? 'good' : 'bad' },
    { label: 'Owner name', value: rcData?.owner_name || 'N/A' },
    { label: 'Vehicle age', value: vehicleAge || 'Unknown' },
    { label: 'Insurance valid till', value: fmtDate(rcData?.insurance_upto || rcFull.insurance_upto, { day: 'numeric', month: 'short', year: 'numeric' }) },
    { label: 'PUCC valid till', value: fmtDate(rcData?.pucc_upto || rcFull.pucc_upto, { day: 'numeric', month: 'short', year: 'numeric' }) },
    { label: 'Manufactured', value: fmtDate(mfgDate, { month: 'short', year: 'numeric' }) },
    { label: 'Pending challan', value: challan ? challan.text : '-', tone: challan?.pending ? 'bad' : 'good' },
    // A blacklisted or scrapped RC is stopped before the credit report (lib/vehicleEligibility), so here it is always clear.
    { label: 'Blacklisted', value: 'No', tone: 'good' },
  ];

  // New / used car, and the used-car loan plans the rules allow (see lib/caseTypeRules).
  const carKind: '' | 'new' | 'used' = form.case_type === 'new_car_purchase' ? 'new' : form.case_type || usedChosen ? 'used' : '';
  // Picked on the product page, so the form does not ask again. Drafts and re-applies still show the field.
  const carFromProductPage = !leadId && !isReapplyMode && carKind !== '' &&
    (searchParams.get('car') === 'used' || CASE_TYPE_VALUES.includes(searchParams.get('case_type') || ''));
  const usedPlans = usedCarCaseOptions(panData?.full_name || form.customer_name || '', rcData, financeStatus);
  // Every used-car plan can be chosen; the ones the PAN/RC rules suggest come first.
  const usedPlanChoices: UsedCarCaseType[] = usedPlans.fromData
    ? [...usedPlans.options, ...ALL_USED_CAR_CASE_TYPES.filter(v => !usedPlans.options.includes(v))]
    : ALL_USED_CAR_CASE_TYPES;
  const chooseCarKind = (kind: string) => {
    if (kind === 'new') {
      setUsedChosen(false);
      setForm(f => ({ ...f, case_type: 'new_car_purchase' }));
    } else if (kind === 'used') {
      setUsedChosen(true);
      setForm(f => ({ ...f, case_type: f.case_type && f.case_type !== 'new_car_purchase' ? f.case_type : '' }));
    } else {
      setUsedChosen(false);
      setForm(f => ({ ...f, case_type: '' }));
    }
  };


  const usedPlanHint = usedPlans.fromData
    ? `PAN name ${usedPlans.nameSame ? 'matches' : 'differs from'} the RC owner · ${usedPlans.financed ? 'Car is financed' : 'Car is not financed'} · ${usedPlans.taxi ? 'Taxi / commercial' : 'Private car'}. You can choose another plan.`
    : 'PAN or RC details not found yet, so every plan is open. Choose the right one.';

  // Once both names and the RC are known, the first suggested plan is picked for the agent, unless the agent already
  // chose a plan by hand: that choice stays, even when it is not one the rules suggest.
  const [planPickedByUser, setPlanPickedByUser] = useState(false);
  // Phone/tablet look: the chosen loan plan shows alone with a Change link; Change opens all plans.
  const [planPickerOpen, setPlanPickerOpen] = useState(false);
  // Phone look, step 2: RC details stop after the owner-count row until "Show more" is tapped.
  const [rcDetailsOpen, setRcDetailsOpen] = useState(false);
  const pickUsedPlan = (value: string) => {
    setPlanPickedByUser(true);
    setForm(f => ({ ...f, case_type: value }));
  };
  const usedPlanKey = usedPlans.options.join(',');
  useEffect(() => {
    if (carKind === 'used' && usedPlans.fromData && !planPickedByUser && !usedPlans.options.includes(form.case_type as UsedCarCaseType)) {
      setForm(f => ({ ...f, case_type: usedPlans.options[0] }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carKind, usedPlans.fromData, usedPlanKey, form.case_type, planPickedByUser]);

  // Desktop, first page: a new lead goes back to the product page; a draft or re-apply goes back where it came from.
  const backFromFirstPage = () => {
    if ((loadId && !isResumed) || isReapplyMode) navigate(-1);
    else navigate('/add-lead', { state: routeState });
  };

  // Mobile back: walks back through website steps, then leaves the page.
  const handleMobileBack = () => {
    if (step > 1) {
      backToStep(step - 1);
    } else {
      navigate(-1);
    }
  };

  // Step 5 "Next" rule, unchanged from the website's button, split into its income and personal parts.
  const step5IncomeIncomplete =
    !form.incomeSource ||
    (form.incomeSource === 'Salaried' && !(form.companyName && form.designation && form.netMonthlySalary && form.salarySlipAvailable && form.currentJobYears && form.totalWorkExp && form.salaryCreditMode)) ||
    (form.incomeSource === 'Self Employed' && !(form.profile && (form.profile === 'Farmer' || form.hasOfficeSetup) && ((form.profile === 'Business' && areBusinessFieldsValid(form)) || (form.profile === 'Professional' && form.professionalSubtype && form.practiceExperience) || (form.profile === 'Freelancer/Agent' && form.freelancerSubtype) || (form.profile === 'Other Income' && form.otherIncomeType) || (form.profile === 'Farmer' && form.agricultureLandOwnership && form.dairyIncome && (form.dairyIncome !== 'Yes' || form.numberOfCattles) && form.jamabandhiAvailable))));
  const step5PersonalIncomplete = !form.maritalStatus || (form.maritalStatus === 'Married' && !form.spouseName);
  // The same rule, as names: what the partner still has to fill (mobile shows it instead of a silent dead button).
  const step5Missing: string[] = [];
  if (!form.incomeSource) step5Missing.push('Income source');
  if (form.incomeSource === 'Salaried') {
    if (!form.companyName) step5Missing.push('Company name');
    else if (!form.designation) step5Missing.push('Designation');
    else {
      if (!form.salarySlipAvailable) step5Missing.push('Salary slip available');
      if (!form.currentJobYears) step5Missing.push('Current job (in yrs)');
      if (!form.totalWorkExp) step5Missing.push('Total work exp. (in yrs)');
    }
    if (!form.netMonthlySalary) step5Missing.push('Net monthly salary');
    if (!form.salaryCreditMode) step5Missing.push('Salary credit mode');
  }
  if (form.incomeSource === 'Self Employed') {
    if (!form.profile) step5Missing.push('Profile');
    else {
      if (form.profile !== 'Farmer' && !form.hasOfficeSetup) step5Missing.push('Office setup');
      if (form.profile === 'Business') {
        if (validateBusinessName(form.businessName)) step5Missing.push('Business name');
        if (validateBusinessType(form.businessType)) step5Missing.push('Business type');
        if (validateBusinessVintage(form.businessVintage)) step5Missing.push('Business vintage');
      }
      if (form.profile === 'Professional') {
        if (!form.professionalSubtype) step5Missing.push('Profession type');
        if (!form.practiceExperience) step5Missing.push('Practice experience');
      }
      if (form.profile === 'Freelancer/Agent' && !form.freelancerSubtype) step5Missing.push('Freelancer type');
      if (form.profile === 'Other Income' && !form.otherIncomeType) step5Missing.push('Other income type');
      if (form.profile === 'Farmer') {
        if (!form.agricultureLandOwnership) step5Missing.push('Land ownership');
        if (!form.dairyIncome) step5Missing.push('Dairy income');
        else if (form.dairyIncome === 'Yes' && !form.numberOfCattles) step5Missing.push('Number of cattle');
        if (!form.jamabandhiAvailable) step5Missing.push('Jamabandhi available');
      }
    }
  }
  if (!form.maritalStatus) step5Missing.push('Marital status');
  else if (form.maritalStatus === 'Married' && !form.spouseName) step5Missing.push('Spouse name');
  const [step5Tried, setStep5Tried] = useState(false);
  const [docsTried, setDocsTried] = useState(false);
  const [submittedLoan, setSubmittedLoan] = useState<{ id?: string | number; public_id?: string; loan_number?: string } | null>(null);

  // Step 2 "Next" rule, unchanged from the website's button, plus the Communication details that
  // moved to step 2 on laptop (phones still fill them in step 1, so the rule is laptop only).
  const commEmailValue = selectedEmail === 'other' ? manualEmail.trim() : selectedEmail.trim();
  const commAddressValue = selectedAddress === 'other' ? manualAddress.trim() : selectedAddress.trim();
  const manualAddressDetailsIncomplete =
    selectedAddress === 'other' && (!manualLandmark.trim() || !/^\d{6}$/.test(manualPincode.trim()));
  const step2CommIncomplete = !commEmailValue || !commAddressValue || !residenceType || manualAddressDetailsIncomplete;
  // Link loan (sir's rule): only when the RC is financed. The loan to link is the credit report's
  // auto loan from the RC's financer, opened on or after the vehicle's registration date; the one
  // closest to that date comes first and is picked on its own. The partner can still change it.
  const rcFinancer = rcData?.financer || rcFull.financer || '';
  const rcRegistrationDate = readDate(rcFull.registration_date || rcData?.registration_date || rcFull.reg_date || rcFull.date_of_registration);
  const isFinanced = !!rcData && financeStatus !== 'Not Financed';
  const linkLoanMatches = isFinanced && rcFinancer
    ? (autoLoans as LinkLoan[])
        .filter((loan: LinkLoan) => sameBank(loan.subscriber_name, rcFinancer))
        .filter((loan: LinkLoan) => {
          const opened = readDate(loan.open_date);
          return !rcRegistrationDate || !opened || opened >= rcRegistrationDate;
        })
        .sort((a: LinkLoan, b: LinkLoan) => (readDate(a.open_date)?.getTime() || 0) - (readDate(b.open_date)?.getTime() || 0))
    : [];
  const linkLoanCase = form.case_type !== 'used_car_purchase' && form.case_type !== 'new_car_purchase';
  const isAutoLoanAccount = (id: string) => autoLoans.some((loan: LinkLoan) => String(loan.account_number) === String(id));
  useEffect(() => {
    if (!draftLoaded || !rcData) return;
    // Not financed: nothing to link (a pick left over from before is dropped).
    if (!isFinanced) {
      if (selectedLoanId && isAutoLoanAccount(selectedLoanId)) setSelectedLoanId('');
      return;
    }
    if (linkLoanCase && !selectedLoanId && linkLoanMatches.length > 0) setSelectedLoanId(String(linkLoanMatches[0].account_number));
    // Re-checked when the RC, the finance status, the loans or the case change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftLoaded, rcData, financeStatus, autoLoans, form.case_type, selectedLoanId]);

  const step2NextBlocked =
    idvLoading ||
    (step2CommIncomplete) ||
    (form.case_type === 'new_car_purchase' && (!form.car_make || !form.car_model || !form.car_variant || !form.city || !form.price || !form.ex_showroom_price)) ||
    (form.case_type !== 'used_car_purchase' && form.case_type !== 'new_car_purchase' && financeStatus !== 'Not Financed' && !selectedLoanId && autoLoans.length > 0);

  const filteredLoans = autoLoans.filter(l =>
    loanStatusFilter === 'active'
      ? (l.account_status?.toLowerCase().includes('active') || !l.close_date)
      : (l.account_status?.toLowerCase().includes('closed') || l.close_date)
  );

  // Laptop step 2: Communication details (email and address from the credit report, or typed;
  // a typed address also needs a landmark and pincode), and the residence type.
  const communicationDetails = (
    <FormSection title="Communication details" icon={Info} partner>
      <div className={selectedEmail === 'other' ? '' : 'md:col-span-2'}>
        <label className={partnerLabel}>Email Address *</label>
        <div className="relative">
          <select required className={partnerSelect} value={selectedEmail} onChange={e => setSelectedEmail(e.target.value)}>
            <option value="">Select email</option>
            {dropdowns.emails.map((e: string, i) => <option key={i} value={e}>{e}</option>)}
            <option value="other">Other (Manual Entry)</option>
          </select>
          <ChevronDown className="w-4 h-4 text-[#64748B] pointer-events-none absolute right-4 top-1/2 -translate-y-1/2" />
        </div>
      </div>
      {selectedEmail === 'other' && (
        <div>
          <label className={partnerLabel}>Enter Email *</label>
          <input required type="email" className={partnerInput} value={manualEmail} onChange={e => setManualEmail(e.target.value)} placeholder="Enter email address" />
        </div>
      )}

      <div className="md:col-span-2">
        <label className={partnerLabel}>Current Address *</label>
        <div className="relative">
          <select required className={partnerSelect} value={selectedAddress} onChange={e => setSelectedAddress(e.target.value)}>
            <option value="">Select address</option>
            {dropdowns.addresses.map((a: string, i) => <option key={i} value={a}>{a}</option>)}
            <option value="other">Other (Manual Entry)</option>
          </select>
          <ChevronDown className="w-4 h-4 text-[#64748B] pointer-events-none absolute right-4 top-1/2 -translate-y-1/2" />
        </div>
      </div>
      {selectedAddress === 'other' && (
        <>
          <div className="md:col-span-2">
            <label className={partnerLabel}>Enter Address manually *</label>
            <textarea required className={partnerInput} rows={2} value={manualAddress} onChange={e => setManualAddress(e.target.value)} placeholder="Enter address" />
          </div>
          <div>
            <label className={partnerLabel}>Landmark *</label>
            <input required type="text" className={partnerInput} value={manualLandmark} onChange={e => setManualLandmark(e.target.value)} placeholder="Enter nearby landmark" maxLength={100} />
          </div>
          <div>
            <label className={partnerLabel}>Pincode *</label>
            <input
              required
              type="text"
              inputMode="numeric"
              className={`${partnerInput}${manualPincode.length > 0 && manualPincode.length !== 6 ? ' border-red-400 focus:border-red-500 focus:ring-red-200' : ''}`}
              value={manualPincode}
              onChange={e => setManualPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="6-digit pincode"
              maxLength={6}
              aria-invalid={manualPincode.length > 0 && manualPincode.length !== 6}
            />
            {manualPincode.length > 0 && manualPincode.length !== 6 && (
              <p className="mt-1 text-xs text-red-600">Enter a valid 6-digit pincode</p>
            )}
          </div>
        </>
      )}

      <div className="md:col-span-2">
        <label className={partnerLabel}>Residence Type *</label>
        <div className="relative">
          <select required className={partnerSelect} value={residenceType} onChange={e => setResidenceType(e.target.value)}>
            <option value="">Select residence type</option>
            <option value="Owned">Owned</option>
            <option value="Rented">Rented</option>
          </select>
          <ChevronDown className="w-4 h-4 text-[#64748B] pointer-events-none absolute right-4 top-1/2 -translate-y-1/2" />
        </div>
      </div>
    </FormSection>
  );

  // Phone/tablet look: the same communication fields as notched boxes (email and address stay dropdowns, residence type is two pills).
  const compactCommunication = (
    <div className="space-y-5">
      <p className="text-xs font-semibold text-[#475569]">Communication details</p>
      <FloatingSelect label="Email *" required asDropdown value={selectedEmail} onChange={e => setSelectedEmail(e.target.value)}>
        <option value=""></option>
        {dropdowns.emails.map((e: string, i) => <option key={i} value={e}>{e}</option>)}
        <option value="other">Other (Manual Entry)</option>
      </FloatingSelect>
      {selectedEmail === 'other' && (
        <FloatingInput label="Enter email *" required type="email" value={manualEmail} onChange={e => setManualEmail(e.target.value)} placeholder="name@mail.com" />
      )}
      <FloatingSelect label="Current address *" required asDropdown value={selectedAddress} onChange={e => setSelectedAddress(e.target.value)}>
        <option value=""></option>
        {dropdowns.addresses.map((a: string, i) => <option key={i} value={a}>{a}</option>)}
        <option value="other">Other (Manual Entry)</option>
      </FloatingSelect>
      {selectedAddress === 'other' && (
        <>
          <FloatingInput label="Address *" required value={manualAddress} onChange={e => setManualAddress(e.target.value)} placeholder="House no, street, area" />
          <div className="grid grid-cols-2 gap-3">
            <FloatingInput label="Landmark *" required value={manualLandmark} onChange={e => setManualLandmark(e.target.value)} maxLength={100} placeholder="Near…" />
            <div>
              <FloatingInput
                label="Pincode *"
                required
                inputMode="numeric"
                value={manualPincode}
                onChange={e => setManualPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                maxLength={6}
                placeholder="6 digits"
                error={manualPincode.length > 0 && manualPincode.length !== 6}
                aria-invalid={manualPincode.length > 0 && manualPincode.length !== 6}
              />
              {manualPincode.length > 0 && manualPincode.length !== 6 && <p className="mt-1 text-[11px] text-red-600">Enter a valid 6-digit pincode</p>}
            </div>
          </div>
        </>
      )}
      <FloatingSelect label="Residence type *" required value={residenceType} onChange={e => setResidenceType(e.target.value)}>
        <option value=""></option>
        <option value="Owned">Owned</option>
        <option value="Rented">Rented</option>
      </FloatingSelect>
    </div>
  );

  // Phone/tablet look: the step buttons (Auto Partner app): one wide teal Next, with Back and Save draft under it.
  const compactStepFooter = ({ label, onNext, onBack, disabled = false, busy = false, busyLabel }: {
    label: string; onNext: () => void; onBack: () => void; disabled?: boolean; busy?: boolean; busyLabel?: string;
  }) => (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={onNext}
        disabled={disabled}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#2CC0D8] text-[15px] font-extrabold text-[#0B1E36] disabled:opacity-60"
      >
        {busy ? <><Loader2 size={16} className="animate-spin" />{busyLabel || 'Please wait...'}</> : (
          <>{label}<span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0B1E36]/10">&rarr;</span></>
        )}
      </button>
      <div className="flex items-center justify-between">
        <button type="button" onClick={onBack} className="h-10 px-2 text-sm font-semibold text-[#475569]">&larr; Back</button>
        <button type="button" onClick={saveDraftNow} disabled={saveLeadMutation.isPending} className="flex h-10 items-center gap-1.5 px-2 text-sm font-semibold text-[#0E7490] disabled:opacity-50">
          {saveLeadMutation.isPending && <Loader2 size={14} className="animate-spin" />}
          {saveLeadMutation.isPending ? 'Saving...' : 'Save draft'}
        </button>
      </div>
    </div>
  );

  // Save draft for the floating step footers (PartnerFooter).
  const saveDraftNow = () => {
    if (isMutatingRef.current) return;
    isMutatingRef.current = true;
    saveLeadMutation.mutate();
  };
  const saveDraftCtx = { onSave: saveDraftNow, saving: saveLeadMutation.isPending };

  // Tablet and desktop: in the header row, far right, when an unfinished form was put back.
  const resumedNote = () => isResumed && (
    <div className="flex items-center gap-3 rounded-full bg-[#DFF6FA] py-1.5 pl-4 pr-1.5">
      <p className="text-sm text-[#126878]">This is the lead you were filling earlier.</p>
      <button type="button" onClick={onStartNew} disabled={saveLeadMutation.isPending || submitLeadMutation.isPending} className="h-8 shrink-0 rounded-full bg-white px-4 text-sm font-medium text-[#0F2338] hover:bg-gray-50 disabled:opacity-50">Start new lead</button>
    </div>
  );
  // Tablet and desktop: Figma page header (title only; Back and Save draft are in the floating step footer).
  const partnerHeader = (title: string, action?: React.ReactNode) => (
    <PartnerPageHeader title={title}>{resumedNote()}{action}</PartnerPageHeader>
  );
  const isNewCarCase = form.case_type === 'new_car_purchase';

  // First page, left card: what has really been checked so far.
  const panStatus = (): Omit<VerificationRow, 'label'> => {
    if (panData && panData.pan_number === form.pan_number) {
      if (panData.source !== 'ocr_fallback') return { status: 'Verified', tone: 'done' };
      return panData.needs_review ? { status: 'Please check', tone: 'attention' } : { status: 'Read from card', tone: 'done' };
    }
    if (form.pan_number && form.customer_name) return { status: 'On file', tone: 'done' };
    return panLookupFailed && form.pan_number.length === 10 ? { status: 'Not found', tone: 'attention' } : { status: 'Pending', tone: 'pending' };
  };
  const rcStatus = (): Omit<VerificationRow, 'label'> => {
    const vehicleNumber = (form.vehicle_number || '').trim().toUpperCase();
    const rcNumber = (rcData?.rc_number || rcData?.full_rc_data?.rc_number || '').toString().trim().toUpperCase();
    if (vehicleNumber && rcNumber === vehicleNumber) {
      return { status: rcData.source === 'ocr_fallback' ? 'Read from RC' : 'Verified', tone: 'done' };
    }
    return rcLookupFailed && vehicleNumber ? { status: 'Not found', tone: 'attention' } : { status: 'Pending', tone: 'pending' };
  };
  const creditConsentStatus = (): Omit<VerificationRow, 'label'> => {
    if (creditConsent?.key === creditConsentKey) {
      return creditConsent.approved ? { status: 'Approved', tone: 'done' } : { status: 'Not given', tone: 'attention' };
    }
    return { status: 'Pending', tone: 'pending' };
  };
  const verificationRows: VerificationRow[] = [
    { label: 'PAN verification', ...panStatus() },
    // A new car has no registration yet.
    ...(isNewCarCase ? [] : [{ label: 'Vehicle (RC) check', ...rcStatus() }]),
    { label: 'Details confirmed', ...(detailsConfirmed ? { status: 'Confirmed', tone: 'done' as const } : { status: 'Pending', tone: 'pending' as const }) },
    { label: 'Credit report consent', ...creditConsentStatus() },
  ];
  const caseLabel = form.case_type in USED_PLAN_INFO ? USED_PLAN_INFO[form.case_type as UsedCarCaseType].title : isNewCarCase ? 'New Car - Purchase' : '';
  const vehicleTitle = isNewCarCase ? [form.car_make, form.car_model].filter(Boolean).join(' ') : vehicleSnapshot.title;
  const pickedLenderCard = selectedLender ? {
    name: selectedLender,
    logoUrl: selectedBankDetails?.logoUrl,
    loanAmount: selectedBankDetails?.maxLoanAmount,
    roi: selectedBankDetails?.roi,
    tenure: selectedBankDetails?.maxTenure ? (/^\d+$/.test(String(selectedBankDetails.maxTenure)) ? `${selectedBankDetails.maxTenure} months` : String(selectedBankDetails.maxTenure)) : undefined,
    emi: selectedBankDetails?.loanEmi,
  } : undefined;
  const summaryAside = (
    <LeadSummaryAside
      caseLabel={caseLabel}
      name={form.customer_name}
      vehicle={vehicleTitle}
      plate={isNewCarCase ? '' : String(vehicleSnapshot.plate || '')}
      imageUrl={isNewCarCase ? carImageUrl : undefined}
      maxLoanAmount={selectedBankDetails?.maxLoanAmount}
      tenure={selectedBankDetails?.maxTenure}
      lender={selectedLender}
      onEdit={() => backToStep(1)}
    />
  );

  if (isReapplyLoading) {
    return (
      <div className="w-full max-w-7xl mx-auto pb-4 lg:pb-20 flex items-center justify-center min-h-[50vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-gray-200 border-t-gray-800 rounded-full animate-spin"></div>
          <p className="text-gray-500 font-medium">Loading previous details...</p>
        </div>
      </div>
    );
  }

  if (draftLoadFailed) {
    return (
      <div className="flex min-h-[50vh] w-full items-center justify-center px-4">
        <div className="flex w-full max-w-[420px] flex-col items-center gap-3 rounded-[24px] bg-white p-8 text-center shadow-[0_8px_30px_rgba(16,24,40,0.06)]">
          <AlertTriangle className="h-8 w-8 text-[#F59E0B]" aria-hidden />
          <h2 className="text-lg font-semibold text-[#191816]">Could not open this draft</h2>
          <p className="text-sm text-[#6B7280]">Please check your connection and try again.</p>
          <div className="mt-3 flex gap-3">
            <button type="button" onClick={() => navigate('/leads-list')} className="flex h-12 items-center justify-center rounded-full bg-[#F7F7F5] px-7 text-sm font-medium text-[#191816] hover:bg-[#EDEDEA]">
              Back to leads
            </button>
            <button type="button" onClick={() => window.location.reload()} className="flex h-12 items-center justify-center gap-2 rounded-full bg-[#161514] px-7 text-sm font-medium text-white hover:bg-[#2B2A28]">
              <RefreshCw className="h-4 w-4" aria-hidden /> Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  // A saved lead opens on the step in the URL; until its data arrives that step would show empty
  // (for example "Customer address is missing" on the lenders step), so wait for it here.
  if (loadId && !draftLoaded && !draftLoadFailed) {
    return (
      <div className="w-full max-w-7xl mx-auto pb-4 lg:pb-20 flex items-center justify-center min-h-[50vh]">
        <div className="flex flex-col items-center gap-3" role="status">
          <div className="w-8 h-8 border-4 border-gray-200 border-t-gray-800 rounded-full animate-spin"></div>
          <p className="text-gray-500 font-medium">Loading lead...</p>
        </div>
      </div>
    );
  }

  if (submittedLoan) {
    return (
      <LeadSubmittedReceipt
        reference={submittedLoan.loan_number}
        caseLabel={caseLabel}
        applicant={form.customer_name || panData?.full_name || ''}
        vehicle={isNewCarCase ? vehicleTitle : `${vehicleTitle} · ${vehicleSnapshot.plate}`}
        lender={selectedLender}
        loanPath={(submittedLoan.public_id || submittedLoan.id) ? `/loans/${submittedLoan.public_id || submittedLoan.id}` : '/loans'}
        onAddAnother={() => window.location.assign('/add-lead')}
      />
    );
  }

  

  return (<PartnerSaveDraftContext.Provider value={saveDraftCtx}>
    <CompactLookContext.Provider value={compactLook}>
    <div data-add-lead-step={step} className={compactLook ? 'relative min-h-screen w-full bg-[#F4F7FB] pb-6 sm:-mx-6 sm:-mt-6 sm:w-[calc(100%+3rem)]' : `-mx-4 -mt-4 sm:-mx-6 sm:-mt-6 md:mx-auto md:mt-0 w-[calc(100%+2rem)] sm:w-[calc(100%+3rem)] md:w-full max-sm:mx-0 max-sm:mt-0 max-sm:w-full max-w-7xl pb-4 lg:pb-4 bg-gradient-to-br from-[#F5E6E3] via-[#E4ECFF] to-[#D3E1FF] max-md:bg-none max-md:bg-[#F4F7FB] md:bg-none md:bg-[#F4F8FD] md:[&_.blur-3xl]:hidden md:max-w-none min-h-screen lg:min-h-0 relative overflow-hidden supports-[overflow:clip]:overflow-clip`}>
      {/* Ambient Blurred Orbs */}
      {!compactLook && <>
      <div className="max-md:hidden absolute -top-20 -left-20 w-80 h-80 bg-[#829CF8]/20 rounded-full blur-3xl pointer-events-none" />
      <div className="max-md:hidden absolute top-1/3 -right-20 w-80 h-80 bg-[#A5B7F9]/20 rounded-full blur-3xl pointer-events-none" />
      </>}

      <VehicleRejectionDialog
        rejection={vehicleRejection}
        open={vehicleRejectionKey !== dismissedRejectionKey}
        onClose={() => setDismissedRejectionKey(vehicleRejectionKey)}
      />

      <ConsentModal
        isOpen={showConsentModal}
        onClose={() => setShowConsentModal(false)}
        mobile={form.mobile}
        pan={form.pan_number}
        customerName={form.customer_name}
        associateName={user?.name || user?.phone || 'Our Associate'}
        onSuccess={(skipped) => {
          setShowConsentModal(false);
          setCreditConsent({ key: creditConsentKey, approved: !skipped });
          step1Mutation.mutate({ ...form, skipCibil: skipped });

          if (form.vehicle_number && !idvLoading && !idvData) {
            setIdvLoading(true);
            fetch(`${API_URL}/find-lender/idv`, {
              method: "POST",
              headers: { "Content-Type": "application/json", ...getAuthHeaders() },
              body: JSON.stringify({ id_number: form.vehicle_number })
            })
              .then(res => res.json())
              .then(data => {
                const val = data?.data?.fair_market_retail_value || data?.fair_market_retail_value || data?.data?.book_value || data?.book_value || data?.data?.dealer_purchase_price || data?.dealer_purchase_price || data?.data?.idv_value || data?.idv_value || data?.idv || data?.vehicle_value;
                if (val && Number(val) > 0) {
                  setIdvData(data);
                }
              })
              .catch(err => console.error("Background IDV Fetch Error:", err))
              .finally(() => setIdvLoading(false));
          }
        }}
      />

      {/* Glassmorphic Form Container Card */}
      <div className={compactLook ? 'relative' : `relative overflow-hidden supports-[overflow:clip]:overflow-clip mx-3.5 sm:mx-4 mt-3.5 md:mt-0 bg-white/75 backdrop-blur-2xl rounded-[32px] md:rounded-none border border-white/80 shadow-[0_8px_32px_rgba(147,171,255,0.18)] md:bg-transparent md:backdrop-blur-none md:border-0 md:shadow-none md:mx-0 max-md:mx-0 max-md:mt-0 max-md:rounded-none max-md:border-0 max-md:shadow-none max-md:bg-transparent max-md:backdrop-blur-none`}>
        {/* Ambient Gradient Blur Orbs */}
        <div className="max-md:hidden absolute -top-20 -left-20 w-72 h-72 bg-[#829CF8]/25 rounded-full blur-3xl pointer-events-none" />
        <div className="max-md:hidden absolute top-1/3 -right-20 w-72 h-72 bg-[#A5B7F9]/25 rounded-full blur-3xl pointer-events-none" />
        <div className="max-md:hidden absolute bottom-10 left-10 w-80 h-80 bg-[#C4D3FF]/20 rounded-full blur-3xl pointer-events-none" />

        <div className={compactLook ? 'relative z-10' : 'relative z-10 px-4 pt-4 pb-6 md:px-0 md:pt-0'}>
            {/* Only when someone else saved this draft; your own save already shows a "Draft saved" message. */}
            {lastSavedBy && lastSavedBy !== (user?.name || user?.phone || 'Unknown') && (
              <div className="mb-5 px-3 py-2 bg-green-50 border border-green-200 rounded-md flex items-center gap-2 max-md:hidden">
                <CheckCircle size={14} className="text-green-600 shrink-0" />
                <span className="text-xs text-green-700">
                  Draft last saved by <span className="font-semibold">{lastSavedBy}</span>
                </span>
              </div>
            )}

            {step === 1 && (<>
              {compactLook && (
                <CompactHeader title="Add lead" step={1} onBack={handleMobileBack} />
              )}
              {/* Desktop: Figma "Customer verification" header */}
              {!compactLook && (
              <div className="max-md:hidden mb-3 flex items-end justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3 text-sm text-[#5B6B7C]">
                    <span>Add lead</span>
                  </div>
                  <h1 className="mt-1 text-[28px] font-semibold tracking-tight text-[#0F2338]">Customer verification</h1>
                </div>
                {resumedNote()}
              </div>
              )}
              {compactLook && isResumed && <div className="px-4 pt-4 md:px-6">{resumedNote()}</div>}
              <div className={compactLook ? 'px-4 pt-4 md:px-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:items-start md:gap-4 md:[&>form]:order-2' : 'md:max-lg:space-y-[14px] lg:grid lg:grid-cols-[454fr_920fr] lg:gap-[14px]'}>
              {!compactLook && (
              <CustomerVerificationAside
                name={form.customer_name}
                mobile={form.mobile}
                rows={verificationRows}
                caseLabel={form.case_type && form.case_type in USED_PLAN_INFO ? USED_PLAN_INFO[form.case_type as UsedCarCaseType].title : form.case_type === 'new_car_purchase' ? 'New Car - Purchase' : ''}
              />
              )}
              <form ref={step1FormRef} onSubmit={handleStep1Submit} className={compactLook ? 'space-y-3 md:space-y-4 rounded-[20px] bg-white border border-[#E2E8F0] p-4 md:p-5' : 'space-y-4 md:space-y-3 md:rounded-[28px] md:bg-white md:border md:border-[#DFE7EF] md:px-8 md:py-5'}>

                {/* Desktop: only the step bar (the page title names the step; the left card shows "Draft"). */}
                {!compactLook && <StepProgress current={1} className="max-md:hidden" />}

                {/* Mobile: the app's header band (back, title, road) */}
                {!compactLook && (
                <JourneyHeader
                  eyebrow="START LINE"
                  title="Customer & car"
                  progress={journeyProgress(1, 0, 1)}
                  onBack={handleMobileBack}
                />
                )}

                <FormSection stretched={true} pairs>

                  <div className="contents">
                  {(
                  <FloatingInput
                    label={compactLook ? 'Customer mobile *' : 'Mobile Number *'}
                    placeholder={compactLook ? '98XXX XXXXX' : 'Enter 10-digit Mobile'}
                    required
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={form.mobile}
                    onChange={e => setForm({ ...form, mobile: e.target.value })}
                  />
                  )}
                  </div>
                  {/* A new car has no registration yet — no vehicle number / RC is asked. */}
                  {form.case_type !== 'new_car_purchase' && (<div className="contents">
                  <div className="flex flex-col gap-1">
                    {(
                    <FloatingInput
                      label="Vehicle Number *"
                      tag="IND"
                      placeholder={compactLook ? 'RJ14AB1234' : 'Enter Vehicle Number (e.g. MH12AB1234)'}
                      required
                      value={form.vehicle_number}
                      className={(showRcOcrForm || (rcLookupFailed && (!rcData || rcData.source === 'ocr_fallback'))) && form.case_type !== 'new_car_purchase' ? 'max-md:!rounded-b-none max-md:!border-b-0' : ''}
                      onChange={e => setForm({ ...form, vehicle_number: e.target.value.toUpperCase() })}
                      onBlur={handleVehicleBlur}
                    />
                    )}

                    {vehicleRejection && (
                      <div className="flex items-start gap-2 text-xs font-medium text-red-600 mt-1 px-1" role="alert">
                        <Info size={14} className="shrink-0 mt-px" />
                        {vehicleRejection.message}
                      </div>
                    )}

                    {!vehicleRejection && rcData && form.vehicle_number && (rcData.rc_number || rcData.full_rc_data?.rc_number || '').toString().trim().toUpperCase() === form.vehicle_number.trim().toUpperCase() && rcData.source !== 'ocr_fallback' && (
                      <div className="flex items-center gap-2 text-xs font-medium text-[#18744B] mt-1 px-1">
                        <CheckCircle size={14} className="shrink-0" />
                        {[rcData.owner_name, rcData.model_name].filter(Boolean).join(', ')}
                      </div>
                    )}

                    {(showRcOcrForm || (rcLookupFailed && (!rcData || rcData.source === 'ocr_fallback'))) && form.case_type !== 'new_car_purchase' && (
                      <div className="rounded-b-[16px] border border-t-0 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 space-y-1 -mt-1 mb-3 md:rounded-[12px] md:border-0 md:bg-[#FFF6EE] md:p-4 md:space-y-2.5 md:mt-1 md:mb-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 text-amber-700 text-[10px] font-bold md:text-xs md:font-medium">
                            <AlertTriangle size={11} className="shrink-0" />
                            {rcData ? 'Re-extract RC' : 'Details not found. Please upload a photo of the RC.'}
                          </div>
                          {extractRcOcrMutation.isPending && (
                            <span className="flex items-center gap-1 text-[9px] md:text-xs font-semibold text-amber-700">
                              <Loader2 size={10} className="animate-spin" /> Extracting...
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-start gap-x-6 gap-y-1.5">
                          <div>
                            <label className="block text-[8px] font-bold text-[#8E9BAE] uppercase tracking-wide md:mb-1 md:text-xs md:font-normal md:normal-case md:tracking-normal md:text-[#5B6B7C]">RC Front</label>
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              className={`text-[9px] file:mr-1 file:py-0.5 file:px-1 file:rounded file:border-0 file:text-[9px] file:font-semibold file:bg-[#E2E8F0] file:text-[#0F172A] hover:file:bg-[#CBD5E1] ${partnerFileInput}`}
                              onChange={e => setRcOcrFront(pickValidatedFile(e))}
                            />
                          </div>
                          <div>
                            <label className="block text-[8px] font-bold text-[#8E9BAE] uppercase tracking-wide md:mb-1 md:text-xs md:font-normal md:normal-case md:tracking-normal md:text-[#5B6B7C]">RC Back</label>
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              className={`text-[9px] file:mr-1 file:py-0.5 file:px-1 file:rounded file:border-0 file:text-[9px] file:font-semibold file:bg-[#E2E8F0] file:text-[#0F172A] hover:file:bg-[#CBD5E1] ${partnerFileInput}`}
                              onChange={e => setRcOcrBack(pickValidatedFile(e))}
                            />
                          </div>
                        </div>
                        {!extractRcOcrMutation.isPending && (rcOcrFront || rcOcrBack) && (
                          <button
                            type="button"
                            onClick={() => extractRcOcrMutation.mutate()}
                            className="text-[9px] md:text-xs font-semibold text-amber-700 underline hover:text-amber-900"
                          >
                            Re-run extraction
                          </button>
                        )}
                      </div>
                    )}

                    {rcData?.source === 'ocr_fallback' && !showRcOcrForm && (
                      <div className={`rounded-[16px] border p-3.5 text-xs flex items-center justify-between gap-2 shadow-2xs mt-2 mb-4 ${rcData?.needsReview ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-green-200 bg-green-50 text-green-700'}`}>
                        <span className="flex items-center gap-2 leading-relaxed">
                          <CheckCircle size={16} className="shrink-0" />
                          RC details extracted from the uploaded image{rcData?.needsReview ? ' — low confidence, please verify against the document' : ''}.
                        </span>
                        <button type="button" onClick={() => setShowRcOcrForm(true)} className="underline font-semibold shrink-0 hover:text-opacity-80">
                          Re-extract
                        </button>
                      </div>
                    )}
                  </div>
                  </div>)}
                  <div className="contents">
                  <div className="flex flex-col gap-1">
                    {(
                    <FloatingInput
                      label="PAN Number *"
                      tag="PAN"
                      placeholder={compactLook ? 'ABCDE1234F' : 'Enter 10-digit PAN'}
                      required
                      error={step1Mutation.isError && !creditReportDown}
                      value={form.pan_number}
                      className={panLookupFailed ? 'max-md:!rounded-b-none max-md:!border-b-0' : ''}
                      onChange={e => changePan(e.target.value.toUpperCase())}
                      onBlur={handlePanBlur}
                    />
                    )}
                    
                    {panLookupFailed && (
                      <div className="rounded-b-[16px] border border-t-0 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 space-y-1 -mt-1 mb-3 md:rounded-[12px] md:border-0 md:bg-[#FFF6EE] md:p-4 md:space-y-2.5 md:mt-1 md:mb-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 text-amber-700 text-[10px] font-bold md:text-xs md:font-medium">
                            <AlertTriangle size={11} className="shrink-0" />
                            PAN could not be verified. Check the number, or upload a photo of the PAN card.
                          </div>
                          {extractPanOcrMutation.isPending && (
                            <span className="flex items-center gap-1 text-[9px] md:text-xs font-semibold text-amber-700">
                              <Loader2 size={10} className="animate-spin" /> Extracting...
                            </span>
                          )}
                        </div>
                        <div>
                          <label className="block text-[8px] font-bold text-[#8E9BAE] uppercase tracking-wide md:mb-1 md:text-xs md:font-normal md:normal-case md:tracking-normal md:text-[#5B6B7C]">PAN Card</label>
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            className={`text-[9px] file:mr-1 file:py-0.5 file:px-1 file:rounded file:border-0 file:text-[9px] file:font-semibold file:bg-[#E2E8F0] file:text-[#0F172A] hover:file:bg-[#CBD5E1] ${partnerFileInput}`}
                            onChange={e => setPanOcrFile(e.target.files?.[0] || null)}
                          />
                        </div>
                        {!extractPanOcrMutation.isPending && panOcrFile && (
                          <button
                            type="button"
                            onClick={() => extractPanOcrMutation.mutate(panOcrFile)}
                            className="text-[9px] md:text-xs font-semibold text-amber-700 underline hover:text-amber-900"
                          >
                            Re-run extraction
                          </button>
                        )}
                      </div>
                    )}

                    {panData && panData.pan_number === form.pan_number && (
                      <div className={`flex items-center gap-2 text-xs font-medium mt-1 px-1 ${panData.source === 'ocr_fallback' && panData.needs_review ? 'text-amber-700' : 'text-[#18744B]'}`}>
                        <CheckCircle size={14} className="shrink-0" />
                        {panData.full_name} • DOB: {panData.dob || 'N/A'}
                        {panData.source === 'ocr_fallback' && <span className="normal-case font-semibold">(from PAN card{panData.needs_review ? ' — please verify' : ''})</span>}
                      </div>
                    )}
                    {step1Mutation.isError && !creditReportDown && (
                      <div className="text-red-600 text-[11px] font-medium flex items-center gap-1 mt-1">
                        <Info size={12} />
                        {step1Mutation.error?.message}
                      </div>
                    )}
                  </div>
                  </div>

                  <div className="contents">
                  {/* Phone/tablet look: opened from the Used Car page, so the car is already known (drafts too). */}
                  {!carFromProductPage && !(compactLook && carKind === 'used') && (
                  <FloatingSelect
                    label="Car *"
                    required
                    value={carKind}
                    onChange={e => chooseCarKind(e.target.value)}
                  >
                    <option value=""></option>
                    <option value="new">New Car - Purchase</option>
                    <option value="used">Used Car</option>
                  </FloatingSelect>
                  )}
                  </div>

                  {carKind === 'used' && (<div className="contents">
                    {(
                      // Phone/tablet look: the hint gets its own full row below the pair.
                      <div className={compactLook ? 'contents' : 'flex flex-col gap-1'}>
                        {compactLook && form.case_type && !planPickerOpen ? (
                          <div className="self-start md:col-span-2">
                            <span className="mb-1.5 block text-xs font-semibold text-[#475569]">Loan plan *</span>
                            <div className="flex items-center gap-3">
                              <span className="flex h-9 items-center rounded-full bg-[#0B1E36] px-4 text-[13px] font-semibold text-white">
                                {(USED_PLAN_INFO[form.case_type as UsedCarCaseType]?.title || form.case_type).replace(/^Used Car\s*-?\s*/i, '') || form.case_type}
                              </span>
                              <button type="button" onClick={() => setPlanPickerOpen(true)} className="text-sm font-semibold text-[#0E7490] underline-offset-2 hover:underline">
                                Change
                              </button>
                            </div>
                          </div>
                        ) : (
                        <FloatingSelect
                          label={compactLook ? 'Loan plan *' : 'Loan plan (case type) *'}
                          name="case_type"
                          required
                          value={form.case_type}
                          onChange={e => { pickUsedPlan(e.target.value); setPlanPickerOpen(false); }}
                        >
                          <option value=""></option>
                          {usedPlanChoices.map(v => (
                            <option key={v} value={v}>{USED_PLAN_INFO[v].title}</option>
                          ))}
                        </FloatingSelect>
                        )}
                        {/* Phone/tablet look: no hint line (Sharad); the laptop keeps it. */}
                        {!compactLook && (
                          <span className="px-1 text-[11px] font-medium text-[#64748B]">{usedPlanHint}</span>
                        )}
                      </div>
                    )}
                    </div>)}

                  <div className="contents">

                  <div className="contents">
                  {(
                  <FloatingSelect
                    label="Income Type *"
                    required
                    value={form.incomeSource || ''}
                    onChange={e => setForm({ ...form, incomeSource: e.target.value })}
                  >
                    <option value=""></option>
                    <option value="Salaried">Salaried</option>
                    <option value="Self Employed">Self Employed</option>
                  </FloatingSelect>
                  )}
                  </div>

                  {form.incomeSource === 'Salaried' && (<>
                      <div className="contents">
                      <FloatingInput
                        label="Net Monthly Salary *"
                        type="number"
                        required
                        value={form.netMonthlySalary}
                        onChange={e => update('netMonthlySalary', e.target.value)}
                        placeholder="Enter net monthly salary"
                        max="99999"
                      />
                      </div>
                      <div className="contents">
                      {(
                      <FloatingSelect
                        label="Salary Credit Mode *"
                        required
                        value={form.salaryCreditMode}
                        onChange={e => update('salaryCreditMode', e.target.value)}
                      >
                        <option value=""></option>
                        <option value="Account Transfer">Account Transfer</option>
                        <option value="Cash">Cash</option>
                      </FloatingSelect>
                      )}
                      </div>
                      {form.case_type === 'new_car_purchase' && (
                        <div className="contents">
                          <FloatingSelect
                            label="Employer Type"
                            value={form.employerType || ''}
                            onChange={e => update('employerType', e.target.value)}
                          >
                            <option value=""></option>
                            <option value="Private">Private</option>
                            <option value="Government">Government</option>
                            <option value="PSU">PSU</option>
                            <option value="Defence">Defence</option>
                          </FloatingSelect>
                        </div>
                      )}
                    </>)}

                  {form.incomeSource === 'Self Employed' && (
                    <>
                      <div className="contents">
                      <div className="flex flex-col gap-1">
                        <FloatingSelect
                          label="Profile *"
                          required
                          value={PROFILE_SUBTYPES.find(p =>
                            p.professionalSubtype ? (form.profile === p.profile && form.professionalSubtype === p.professionalSubtype)
                            : p.freelancerSubtype ? (form.profile === p.profile && form.freelancerSubtype === p.freelancerSubtype)
                            : form.profile === p.profile
                          )?.label || ''}
                          onChange={e => {
                            const picked = PROFILE_SUBTYPES.find(p => p.label === e.target.value);
                            setForm({
                              ...form,
                              profile: picked?.profile || '',
                              professionalSubtype: picked?.professionalSubtype || '',
                              freelancerSubtype: picked?.freelancerSubtype || '',
                            });
                          }}
                        >
                          <option value=""></option>
                          {PROFILE_SUBTYPES.map(p => (
                            <option key={p.label} value={p.label}>{p.label}</option>
                          ))}
                        </FloatingSelect>
                        {form.profile && (
                          <div className="flex items-center gap-1 text-[11px] font-bold text-green-700 px-1">
                            <CheckCircle size={12} className="shrink-0" /> Category: {form.profile}
                          </div>
                        )}
                      </div>
                      </div>

                      <div className="contents">

                      {form.profile && form.profile !== 'Farmer' && (
                        <FloatingSelect label="Office Setup *" required value={form.hasOfficeSetup || ''} onChange={e => update('hasOfficeSetup', e.target.value)}>
                          <option value=""></option>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </FloatingSelect>
                      )}

                      {form.profile === 'Professional' && (
                        <FloatingInput label="Practice Experience (In Yrs) *" required type="number" value={form.practiceExperience} onChange={e => update('practiceExperience', e.target.value)} placeholder="Enter years" max="99" />
                      )}

                      {form.profile === 'Other Income' && (
                        <FloatingInput label="Profession *" required value={form.otherIncomeType} onChange={e => update('otherIncomeType', e.target.value)} placeholder="Enter profession" />
                      )}

                      {form.profile === 'Farmer' && (
                        <>
                          <FloatingInput label="Agriculture Land Ownership (Self) *" required value={form.agricultureLandOwnership || ''} onChange={e => update('agricultureLandOwnership', e.target.value)} placeholder="Enter ownership details" />
                          <FloatingSelect label="Dairy Income *" required value={form.dairyIncome || ''} onChange={e => update('dairyIncome', e.target.value)}>
                            <option value=""></option>
                            <option value="Yes">Yes</option>
                            <option value="No">No</option>
                          </FloatingSelect>
                          {form.dairyIncome === 'Yes' && (
                            <FloatingInput label="Number of Cattles *" required type="number" value={form.numberOfCattles || ''} onChange={e => update('numberOfCattles', e.target.value)} placeholder="Enter number" />
                          )}
                          <FloatingSelect label="Jamabandhi Available *" required value={form.jamabandhiAvailable || ''} onChange={e => update('jamabandhiAvailable', e.target.value)}>
                            <option value=""></option>
                            <option value="Yes">Yes</option>
                            <option value="No">No</option>
                          </FloatingSelect>
                        </>
                      )}

                      {form.profile && form.profile !== 'Farmer' && (
                        <FloatingSelect label="ITR Available *" required value={form.itrAvailable} onChange={e => update('itrAvailable', e.target.value)}>
                          <option value=""></option>
                          <option value="Yes">Yes</option>
                          <option value="No">No</option>
                        </FloatingSelect>
                      )}
                      {form.itrAvailable === 'Yes' && form.profile !== 'Farmer' && (
                        <FloatingInput label="Annual Income (ITR) *" required type="number" value={form.annualIncomeItr} onChange={e => update('annualIncomeItr', e.target.value)} placeholder="Enter annual income" />
                      )}
                      </div>
                    </>
                  )}
                  </div>
                </FormSection>

                  {/* OCR block moved up under Vehicle Number */}

              {/* Laptop asks the Communication details on step 2 and does not show the auto loans here. */}
              

              {/* Assigning the lead is optional, so it stays folded above the consent tick.
                  Loan Ops must pick the sourcing member of a new lead. */}
              {(assignableUsers.length > 0 || (isLoanOps && !loadId)) && (
                <AssignPicker
                  users={assignableUsers}
                  value={form.assignedTo || ''}
                  onChange={id => update('assignedTo', id)}
                  required={isLoanOps && !loadId}
                />
              )}

              <div className={`flex gap-3 py-2 ${compactLook && !consentTextOpen ? 'items-center' : 'items-start'}`}>
                <input
                  type="checkbox"
                  required
                  id="consent-check"
                  checked={detailsConfirmed}
                  onChange={e => setDetailsConfirmed(e.target.checked)}
                  className="w-5 h-5 rounded-[4px] border-[#94A3B8] text-[#3B82F6] accent-[#3B82F6] md:accent-[#01BED9] shrink-0 mt-0.5 cursor-pointer"
                />
                <label htmlFor="consent-check" className={`text-xs text-[#64748B] font-medium leading-relaxed cursor-pointer select-none ${compactLook && !consentTextOpen ? 'min-w-0 flex-1 truncate' : ''}`}>
                  I confirm that all the information provided is accurate and I authorize the platform to process this application.
                </label>
                {compactLook && (
                  <button type="button" onClick={() => setConsentTextOpen(open => !open)} aria-expanded={consentTextOpen} className="shrink-0 text-xs font-semibold text-[#0E7490]">
                    {consentTextOpen ? 'Show less' : 'Read more'}
                  </button>
                )}
              </div>

              {creditReportDown && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-4 rounded-[18px] bg-[#FFF1E6] p-4">
                  <div className="flex min-w-0 flex-1 gap-3">
                    <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[#C2570C]" />
                    <div>
                      <p className="text-[15px] font-medium text-[#191816]">Credit report not available right now</p>
                      <p className="mt-0.5 text-[13px] text-[#696A67]">{canSkipCreditReport ? 'Your details are fine. Without the report there is no credit score, so lender offers may change.' : 'Please submit the lead again.'}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button type="submit" className="h-11 rounded-full border border-[#161514] px-5 text-sm font-medium text-[#161514] hover:bg-white">Try again</button>
                    {canSkipCreditReport && (
                      <button type="button" onClick={continueWithoutReport} className="h-11 rounded-full bg-[#161514] px-5 text-sm font-medium text-white hover:bg-[#2B2A28]">Continue without report</button>
                    )}
                  </div>
                </div>
              )}

              {compactLook && (
                <div className="space-y-3 md:pt-2">
                  {step1Mutation.isError && (
                    <div role="alert" className="text-red-600 text-xs font-medium flex items-center gap-1.5">
                      <Info size={14} className="shrink-0" />
                      {step1Mutation.error?.message}
                    </div>
                  )}
                  {/* Auto Partner app: one wide teal button, with Back and Save draft under it. Phones: Save draft
                      beside the button and no Back here (the header has one), so step 1 needs no scroll. */}
                  <div className="flex items-center gap-2 md:flex-col md:items-stretch">
                    <button
                      type="submit"
                      disabled={step1Mutation.isPending || checkingVehicle || !!vehicleRejection}
                      className="flex h-12 min-w-0 flex-1 md:w-full md:flex-none items-center justify-center gap-2 rounded-full bg-[#2CC0D8] text-[15px] font-extrabold text-[#0B1E36] disabled:opacity-60"
                    >
                      {step1Mutation.isPending || checkingVehicle ? <><Loader2 size={16} className="animate-spin" />Processing...</> : (
                        <>Continue<span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0B1E36]/10">&rarr;</span></>
                      )}
                    </button>
                    <div className="flex shrink-0 items-center justify-between">
                      <button type="button" onClick={handleMobileBack} className="h-10 px-2 text-sm font-semibold text-[#475569] max-md:hidden">&larr; Back</button>
                      <button
                        type="button"
                        onClick={saveDraftNow}
                        disabled={saveLeadMutation.isPending}
                        className="flex h-10 items-center gap-1.5 px-2 text-sm font-semibold text-[#0E7490] disabled:opacity-50"
                      >
                        {saveLeadMutation.isPending && <Loader2 size={14} className="animate-spin" />}
                        {saveLeadMutation.isPending ? 'Saving...' : 'Save draft'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {!compactLook && (
              <div className={partnerFloatBar}>
                <button type="button" onClick={backFromFirstPage} className="h-12 px-7 rounded-full bg-white text-sm font-semibold text-[#0F2338] hover:bg-[#F4F8FD] transition-colors">Back</button>
                <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={saveDraftNow}
                  disabled={saveLeadMutation.isPending}
                  className="h-12 px-7 rounded-full bg-white text-sm font-semibold text-[#0F2338] hover:bg-[#F4F8FD] disabled:opacity-50 flex items-center gap-2 transition-colors"
                >
                  {saveLeadMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : null}
                  {saveLeadMutation.isPending ? 'Saving...' : 'Save draft'}
                </button>
                <button
                  type="submit"
                  disabled={step1Mutation.isPending || checkingVehicle || !!vehicleRejection}
                  className="h-12 px-8 rounded-full bg-[#0F0F0F] hover:bg-[#262626] text-white text-sm font-semibold transition-all active:scale-[0.99] flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {step1Mutation.isPending || checkingVehicle ? (
                    <>
                      <Loader2 size={16} className="animate-spin text-white" />
                      <span>Processing...</span>
                    </>
                  ) : (
                    <span>Continue &rarr;</span>
                  )}
                </button>
                </div>
              </div>
              )}

              {/* Mobile: single website step-1 submit */}
              {!compactLook && (
              <div className="md:hidden pt-2 space-y-3">
                {step1Mutation.isError && (
                  <div role="alert" className="text-red-600 text-xs font-medium flex items-center gap-1.5">
                    <Info size={14} className="shrink-0" />
                    {step1Mutation.error?.message}
                  </div>
                )}
                <DriveButton
                  label={showDropdowns ? 'Continue to vehicle' : 'Continue'}
                  busyLabel="Processing..."
                  busy={step1Mutation.isPending}
                  onClick={handleMobileStep1Next}
                />
              </div>
              )}
            </form>
              {compactLook && (
                <CompactVerificationSide
                  name={form.customer_name}
                  mobile={form.mobile}
                  caseLabel={caseLabel}
                  rows={verificationRows.filter(row => row.label === 'PAN verification' || row.label === 'Vehicle (RC) check')}
                />
              )}
              </div>
              </>)}

          {step === 2 && (<div ref={step2Ref} className="space-y-6 md:space-y-0">
              {compactLook ? (
                <CompactHeader title="Add lead" step={2} onBack={handleMobileBack} />
              ) : (
              <>
              {/* Mobile: the app's header band (back, title, road) */}
              <JourneyHeader
                eyebrow={form.case_type === 'new_car_purchase' ? 'NEW CAR' : 'RC CHECK'}
                title={form.case_type === 'new_car_purchase' ? 'New car details' : 'Vehicle & loan details'}
                progress={journeyProgress(2, 0, 1)}
                onBack={handleMobileBack}
              />
              {partnerHeader(isNewCarCase ? 'New car details' : 'Vehicle details')}
              </>
              )}
              {form.case_type === 'new_car_purchase' ? (<div className="space-y-6 text-left md:space-y-0 md:max-lg:space-y-[14px] lg:grid lg:grid-cols-[454fr_920fr] lg:gap-[14px] lg:items-start">
                  {/* Vehicle Header */}
                  <div className="flex flex-row items-center gap-4 p-4 rounded-md border border-gray-200 bg-gray-50 md:flex-col md:items-stretch md:gap-5 md:rounded-[28px] md:border-[#DFE7EF] md:bg-white md:p-6">
                    <div className="w-20 h-14 bg-white rounded-md border border-gray-200 flex items-center justify-center shrink-0 overflow-hidden text-gray-300 md:order-2 md:h-[200px] md:w-full md:border-0 md:[&_img]:object-contain">
                      {carImageUrl ? (
                        <img src={carImageUrl} alt="car preview" className="w-full h-full object-cover" />
                      ) : (
                        <Car size={28} />
                      )}
                    </div>
                    <div className="flex-1 flex flex-col space-y-1 text-left">
                      <p className="max-md:hidden text-sm text-[#696A67]">Asset profile</p>
                      <h2 className="text-sm font-semibold text-gray-900 leading-tight md:text-[26px] md:font-normal md:tracking-[-0.5px] md:text-[#191816]">
                        {form.car_make || 'Vehicle Maker'}
                      </h2>
                      <div className="flex flex-col sm:flex-row items-center gap-1.5 md:pt-2">
                        <span className="inline-block px-2.5 py-0.5 bg-amber-50 text-amber-700 text-xs font-semibold rounded uppercase tracking-wide md:rounded-full md:bg-[#F7F7F5] md:px-3 md:py-1 md:normal-case md:text-[#191816]">
                          {form.car_model || 'Model'}
                        </span>
                        <span className="inline-block px-2.5 py-0.5 bg-blue-600 text-white text-xs font-semibold rounded uppercase tracking-wide md:rounded-full md:bg-[#DFF6FA] md:px-3 md:py-1 md:text-[#126878]">
                          NEW CAR
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Key Information Box */}
                  <div className={`rounded-md border border-gray-200 p-5 bg-white space-y-4 ${partnerSection}`}>
                    <PartnerCardHeading chip={step2NextBlocked ? 'Details pending' : 'Details ready'} chipDone={!step2NextBlocked} step={2} />
                    <h3 className="text-xs font-semibold text-gray-500 mb-4 uppercase tracking-wider md:pt-2 md:text-lg md:font-medium md:normal-case md:tracking-normal md:text-[#191816]">Key Information</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="contents">
                      <div>
                        <label className={stepLabel}>Car Make *</label>
                        <select
                          required
                          className={stepInput}
                          value={form.car_make || ''}
                          onChange={e => {
                            const make = e.target.value;
                            setForm({ ...form, car_make: make, car_model: '', city: '', car_variant: '', price: '', car_rto: '', car_insurance: '', car_tcs: '', car_list_on_road: '' });
                          }}
                        >
                          <option value="">Select Make</option>
                          {carMakes.map(make => (
                            <option key={make} value={make}>{make}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className={stepLabel}>Car Model *</label>
                        <select
                          required
                          disabled={!form.car_make}
                          className={stepInput}
                          value={form.car_model || ''}
                          onChange={e => {
                            const model = e.target.value;
                            setForm({ ...form, car_model: model, city: '', car_variant: '', price: '', car_rto: '', car_insurance: '', car_tcs: '', car_list_on_road: '' });
                          }}
                        >
                          <option value="">Select Model</option>
                          {carModels.map(model => (
                            <option key={model} value={model}>{model}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className={stepLabel}>City *</label>
                        <select
                          required
                          disabled={!form.car_model}
                          className={stepInput}
                          value={form.city || ''}
                          onChange={e => {
                            const city = e.target.value;
                            setForm({ ...form, city: city, car_variant: '', price: '', car_rto: '', car_insurance: '', car_tcs: '', car_list_on_road: '' });
                          }}
                        >
                          <option value="">Select City</option>
                          {carCities.map(city => (
                            <option key={city} value={city}>{city}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className={stepLabel}>Car Variant *</label>
                        <select
                          required
                          disabled={!form.city}
                          className={stepInput}
                          value={form.car_variant || ''}
                          onChange={e => {
                            const variantName = e.target.value;
                            const variantObj = carVariants.find(v => (v.variant || v.name) === variantName);
                            const exShowroom = variantObj ? String(variantObj.ex_showroom || variantObj.price || '') : '';
                            const finalPrice = variantObj ? String(variantObj.on_road || variantObj.price || '') : '';
                            setForm({
                              ...form,
                              car_variant: variantName,
                              ex_showroom_price: exShowroom,
                              price: finalPrice,
                              car_fuel: variantObj ? String(variantObj.fuel || variantObj.fuel_type || '') : '',
                              car_rto: variantObj && Number(variantObj.rto) > 0 ? String(variantObj.rto) : '',
                              car_insurance: variantObj && Number(variantObj.insurance) > 0 ? String(variantObj.insurance) : '',
                              car_tcs: variantObj && variantObj.others != null ? String(Number(variantObj.others) || 0) : '',
                              car_list_on_road: variantObj && Number(variantObj.on_road) > 0 ? String(variantObj.on_road) : '',
                            });
                          }}
                        >
                          <option value="">Select Variant</option>
                          {carVariants.map((v, index) => {
                            const vName = v.variant || v.name || `Variant ${index}`;
                            return <option key={index} value={vName}>{vName} (₹{(v.price || v.ex_showroom || 0).toLocaleString('en-IN')})</option>;
                          })}
                        </select>
                      </div>
                      </div>

                      <div className="contents">
                      <div>
                        <label className={stepLabel}>Ex-showroom Price *</label>
                        <input
                          required
                          type="number"
                          className={stepInput}
                          value={form.ex_showroom_price || ''}
                          onChange={e => setForm({ ...form, ex_showroom_price: e.target.value, car_rto: '', car_insurance: '', car_tcs: '', car_list_on_road: '' })}
                          placeholder="Ex-showroom price"
                        />
                      </div>

                      <div>
                        <label className={stepLabel}>Final Price *</label>
                        <input
                          required
                          type="number"
                          className={stepInput}
                          value={form.price || ''}
                          onChange={e => setForm({ ...form, price: e.target.value })}
                          placeholder="Enter final price"
                        />
                      </div>
                      </div>
                    </div>
                    <div className="mt-6">{communicationDetails}</div>
                    <PartnerFooter onBack={() => backToStep(1)} onNext={() => goToStep(3)} nextDisabled={step2NextBlocked} nextLabel={<>{idvLoading && <Loader2 size={15} className="animate-spin" />}View credit report &rarr;</>} />
                  </div>
                </div>) : ((() => {
                  // RC OCR upload fallback lives on step 1 (Customer Details), right where the
                  // automated lookup result is known: see the `rcLookupFailed` block there.
                  const financeBoxes = (<>
                  {/* Finance Status Box. Laptop shows the finance in the RC details on the left, so here it keeps only the loan-status choice. */}
                  {((['used_car_bt_topup', 'used_car_refinance'].includes(form.case_type) && financeStatus !== 'Not Financed')) && (<div className="p-5 rounded-md border border-gray-200 md:rounded-[18px] md:border-[#DFE7EF] space-y-4">
                    

                    {/* Status Of Loan On Car? */}
                    {['used_car_bt_topup', 'used_car_refinance'].includes(form.case_type) && financeStatus !== 'Not Financed' && (<div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${''}`}>
                        <p className="text-sm text-gray-700">Status Of Loan On Car?</p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setLoanStatusFilter('active')}
                            className={`px-4 py-1.5 rounded-md md:rounded-full md:px-5 md:py-2 text-xs font-medium transition-colors ${loanStatusFilter === 'active' ? 'bg-blue-600 text-white md:bg-[#161514]' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                          >
                            Active
                          </button>
                          <button
                            type="button"
                            onClick={() => setLoanStatusFilter('closed')}
                            className={`px-4 py-1.5 rounded-md md:rounded-full md:px-5 md:py-2 text-xs font-medium transition-colors ${loanStatusFilter === 'closed' ? 'bg-blue-600 text-white md:bg-[#161514]' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                          >
                            Closed
                          </button>
                        </div>
                      </div>)}
                  </div>)}

                  {/* Loan Selection Dropdown Box — hide for purchase case type */}
                  {autoLoans.length > 0 && form.case_type !== 'used_car_purchase' && isFinanced && (<div className="p-5 rounded-md border border-gray-200 md:rounded-[18px] md:border-[#DFE7EF]">
                      <h4 className="text-sm font-medium text-gray-900 mb-4">Link Loan Account</h4>
                      <div className="mb-2">
                        <label className={partnerLabel}>Loan Account</label>
                        <select className={partnerInput} value={selectedLoanId} onChange={e => setSelectedLoanId(e.target.value)}>
                          <option value="">Select an account</option>
                          {[...linkLoanMatches, ...autoLoans.filter((loan: LinkLoan) => !linkLoanMatches.includes(loan))].map((loan: any) => (
                            <option key={loan.account_number} value={loan.account_number}>
                              {loan.subscriber_name} - ₹{loan.sanctioned_amount?.toLocaleString()} ({maskAccountNumber(loan.account_number)}) [{loan.account_status?.toLowerCase().includes('closed') || loan.close_date ? 'Closed' : 'Active'}]
                            </option>
                          ))}
                        </select>
                      </div>
                      {selectedLoanId && (() => {
                        const selectedLoanObj = autoLoans.find((l: any) => l.account_number === selectedLoanId);
                        if (!selectedLoanObj) return null;

                        const lenderName = (selectedLoanObj.subscriber_name || '').toLowerCase();
                        const sameLenderLoans = autoLoans.filter((l: any) =>
                          l.account_number !== selectedLoanObj.account_number &&
                          (l.subscriber_name || '').toLowerCase() === lenderName &&
                          (l.account_status || '').toLowerCase() === 'active'
                        );

                        return (
                          <div className="mt-5 space-y-4 pt-5 border-t border-gray-200">
                            <h5 className="text-xs font-semibold text-gray-900 flex items-center gap-2">
                              <LinkIcon size={13} className="text-gray-400" /> Link Loan Analysis
                            </h5>

                            {sameLenderLoans.length === 0 ? (
                              <div className="flex items-center gap-2 p-3 rounded-md md:rounded-[14px] bg-green-50 border border-green-200 text-green-700 text-xs font-medium">
                                <CheckCircle size={14} />
                                No other active loans found from <strong className="mx-1">{selectedLoanObj.subscriber_name}</strong>.
                              </div>
                            ) : (
                              <div className="space-y-3">
                                <div className="flex items-start gap-2 p-3 rounded-md md:rounded-[14px] bg-red-50 border border-red-200">
                                  <AlertTriangle size={16} className="text-red-600 shrink-0 mt-0.5" />
                                  <div>
                                    <p className="font-semibold text-red-700 text-[11px]">Multiple Active Loans Found from Same Lender</p>
                                    <p className="text-[11px] text-red-600 mt-1 leading-snug">
                                      {sameLenderLoans.length} additional active loan{sameLenderLoans.length > 1 ? 's' : ''} found from{' '}
                                      <strong>{selectedLoanObj.subscriber_name}</strong>.
                                    </p>
                                  </div>
                                </div>

                                {sameLenderLoans.map((loan: any, i: number) => (
                                  <div key={i} className="p-3 rounded-md md:rounded-[14px] border border-red-200 bg-red-50/50">
                                    <div className="flex items-center justify-between mb-2">
                                      <span className="font-semibold text-[11px] text-gray-900">{loan.subscriber_name}</span>
                                      <span className="text-[9px] px-2 py-0.5 rounded border border-red-200 bg-red-100 text-red-700 font-semibold uppercase">LINK LOAN</span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                                      <div><span className="text-gray-400 block mb-0.5 uppercase text-[9px]">Sanctioned</span> <span className="font-semibold text-gray-900">₹{loan.sanctioned_amount?.toLocaleString()}</span></div>
                                      <div><span className="text-gray-400 block mb-0.5 uppercase text-[9px]">Account No</span> <span className="font-semibold text-gray-900">{maskAccountNumber(loan.account_number)}</span></div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            <div className="flex justify-end mt-2">
                              <button
                                type="button"
                                onClick={() => window.open(`/link-loan-finder?rc=${encodeURIComponent(rcData?.rc_number || rcData?.full_rc_data?.rc_number || form.vehicle_number || '')}`, '_blank', 'noopener,noreferrer')}
                                className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-600 md:text-[#126878] hover:underline px-2 py-1"
                              >
                                Open Link Loan Finder Tool <ArrowLeft size={12} className="rotate-135" />
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>)}
                </>);
                  return compactLook ? (
                    // Phone/tablet look: what the RC lookup found as plain text (left on tablets), what the partner fills on the right.
                    <div className="px-4 pt-4 pb-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:items-start md:gap-4 md:px-6">
                      <section className="rounded-[18px] border border-[#E2E8F0] bg-white p-4">
                        {/* The car photo when the lookup has one; no empty picture box otherwise. */}
                        {carImageUrl && (
                          <div className="mb-3 flex h-28 items-center justify-center overflow-hidden rounded-[14px] bg-gradient-to-br from-[#E2ECF8] to-[#CFE3F7]">
                            <img src={carImageUrl} alt="" className="h-full w-full object-contain" />
                          </div>
                        )}
                        {/* Plate first, the name beside it in up to two lines (as on the lenders step). */}
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 shrink-0 overflow-hidden rounded-[6px] border-2 border-[#0B1E36]">
                            <span className="flex items-center bg-[#1B4A9C] px-1.5 text-[10px] font-extrabold text-white">IND</span>
                            <span className="flex items-center px-2 text-[13px] font-extrabold tracking-[0.1em] text-[#0B1E36]">{vehicleSnapshot.plate || '—'}</span>
                          </span>
                          <h2 title={vehicleSnapshot.title} className="line-clamp-2 min-w-0 text-[13px] font-bold leading-snug text-[#0B1E36]">{vehicleSnapshot.title}</h2>
                        </div>
                        <p className="mt-4 text-xs font-semibold text-[#475569]">RC details</p>
                        <dl className="mt-2 grid grid-cols-3 gap-x-2.5 gap-y-2.5">
                          {vehicleFields.map((field, i) => (
                            <div key={field.label} className={`min-w-0 ${i >= 6 && !rcDetailsOpen ? 'max-md:hidden' : ''}`}>
                              <dt className="text-[11px] text-[#64748B]">{field.label}</dt>
                              <dd title={field.value} className={`truncate text-[13px] font-semibold ${field.tone === 'bad' ? 'text-[#C0392B]' : field.tone === 'good' ? 'text-[#15803D]' : 'text-[#0B1E36]'}`}>{field.value}</dd>
                            </div>
                          ))}
                        </dl>
                        {vehicleFields.length > 6 && (
                          <button
                            type="button"
                            onClick={() => setRcDetailsOpen(o => !o)}
                            aria-expanded={rcDetailsOpen}
                            className="mt-3 flex w-full items-center gap-2 text-xs font-semibold text-[#0E7490] md:hidden"
                          >
                            <span className="h-px flex-1 bg-[#E2E8F0]" />
                            {rcDetailsOpen ? 'Show less' : 'Show more'}
                            <ChevronDown size={14} className={`transition-transform ${rcDetailsOpen ? 'rotate-180' : ''}`} />
                            <span className="h-px flex-1 bg-[#E2E8F0]" />
                          </button>
                        )}
                      </section>

                      <section className="mt-4 space-y-5 rounded-[18px] border border-[#E2E8F0] bg-white p-4 md:mt-0">
                        <div>
                          <p className="text-[11px] text-[#64748B]">Odometer</p>
                          <OdometerEdit compact kilometers={kilometers} busy={idvLoading} onSave={km => { setKilometers(km); refreshIdv(km); }} className="mt-1.5" />
                        </div>
                        <button type="button" onClick={() => refreshIdv()} disabled={idvLoading} className="flex w-full items-center justify-between rounded-[12px] bg-[#F4F7FB] px-3 py-2.5 text-left">
                          <span>
                            <span className="block text-[11px] text-[#64748B]">Car value (IDV)</span>
                            <span className={`block text-[15px] font-extrabold ${idvValue && !idvLoading ? 'text-[#15803D]' : 'text-[#64748B]'}`}>{idvLoading ? 'Calculating…' : idvValue ? `₹${idvValue.toLocaleString('en-IN')}` : idvFailed ? 'Couldn\u2019t fetch · Tap to retry' : 'Not available'}</span>
                          </span>
                          <RefreshCw size={15} className={idvLoading ? 'animate-spin text-[#2CC0D8]' : 'text-[#64748B]'} />
                        </button>
                        {financeBoxes}
                        {compactCommunication}
                        <div className="flex flex-col gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => goToStep(3)}
                            disabled={step2NextBlocked}
                            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#2CC0D8] text-[15px] font-extrabold text-[#0B1E36] disabled:opacity-60"
                          >
                            {idvLoading ? <><Loader2 size={16} className="animate-spin" />Calculating car value...</> : (
                              <>Next: Credit report<span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0B1E36]/10">&rarr;</span></>
                            )}
                          </button>
                          <div className="flex items-center justify-between">
                            <button type="button" onClick={() => backToStep(1)} className="h-10 px-2 text-sm font-semibold text-[#475569]">&larr; Back</button>
                            <button type="button" onClick={saveDraftNow} disabled={saveLeadMutation.isPending} className="flex h-10 items-center gap-1.5 px-2 text-sm font-semibold text-[#0E7490] disabled:opacity-50">
                              {saveLeadMutation.isPending && <Loader2 size={14} className="animate-spin" />}
                              {saveLeadMutation.isPending ? 'Saving...' : 'Save draft'}
                            </button>
                          </div>
                        </div>
                      </section>
                    </div>
                  ) : (
                    <>
                    <VehicleVerificationCard
                      vehicle={[rcData?.maker_name || rcFull.maker_description || rcFull.maker_name, rcData?.model_name || rcFull.maker_model || rcFull.model_name].filter(Boolean).join(' ') || 'Vehicle'}
                      plate={vehicleSnapshot.plate}
                      fields={vehicleFields}
                      kilometers={kilometers}
                      onSaveKilometers={km => { setKilometers(km); refreshIdv(km); }}
                      valuation={idvValue ? `₹${idvValue.toLocaleString('en-IN')}` : idvFailed ? 'Couldn\u2019t fetch · Tap to retry' : 'Not available'}
                      valuationLoading={idvLoading}
                      onCheckValuation={() => refreshIdv()}
                    >
                      {financeBoxes}
                      {communicationDetails}
                    </VehicleVerificationCard>
                    <PartnerFooter onBack={() => backToStep(1)} onNext={() => goToStep(3)} nextDisabled={step2NextBlocked} nextLabel={<>{idvLoading && <Loader2 size={15} className="animate-spin" />}View credit report &rarr;</>} />
                    </>
                  );
                })())}

              {!compactLook && (
              <div className="md:hidden pt-2">
                <DriveButton
                  label="Next: View Credit Report"
                  busyLabel="Calculating car value..."
                  busy={idvLoading}
                  disabled={step2NextBlocked}
                  onClick={() => goToStep(3)}
                />
              </div>
              )}
            </div>)}

          {step === 3 && (compactLook ? <CompactHeader title="Add lead" step={3} onBack={handleMobileBack} /> : partnerHeader('Credit report'))}
          {step === 3 && (
            <PartnerCreditReport
              compact={compactLook}
              footer={compactStepFooter({ label: 'Next: Lenders', onNext: () => goToStep(4), onBack: () => backToStep(2) })}
              name={form.customer_name}
              monthlyIncome={form.incomeSource === 'Salaried' && Number(form.netMonthlySalary) > 0 ? Number(form.netMonthlySalary) : undefined}
              fullReport={fullReport}
              creditScore={creditScore}
              selectedLoanId={selectedLoanId}
              onBack={() => backToStep(2)}
              onNext={() => goToStep(4)}
            />
          )}
          

          {step === 4 && (
            <LinkLoanFinderStep
              partnerHeader={action => partnerHeader('Eligible lenders', action)}
              compactLook={compactLook && phoneWidth}
              compactTop={compactLook ? <CompactHeader title="Add lead" step={4} onBack={handleMobileBack} /> : undefined}
              compactFooter={!compactLook ? undefined : onNext => compactStepFooter({ label: isReapplyMode ? 'Next: Review' : 'Next: Profile', onNext, onBack: () => goToStep(3) })}
              vehicleTitle={vehicleTitle}
              caseLabel={caseLabel}
              mobileTop={
                <JourneyHeader
                  eyebrow="STARTING GRID"
                  title="Lender line-up"
                  progress={journeyProgress(4, 0, 1)}
                  onBack={handleMobileBack}
                />
              }
              mobileAction={
                // Same rule as the step's own Next: a lender must be picked first.
                <DriveButton
                  label={isReapplyMode ? 'Next: Review' : 'Next: Income'}
                  onClick={() => {
                    if (!selectedLoanId) {
                      toast.error('Please select a bank to proceed.');
                      return;
                    }
                    goToStep(isReapplyMode ? 7 : 5);
                  }}
                />
              }
              onBack={() => goToStep(3)}
              onNext={() => goToStep(isReapplyMode ? 7 : 5)}
              onSnapshotUpdate={setPresentedLenders}
              onSubmit={() => {
                if (isMutatingRef.current) return;
                isMutatingRef.current = true;
                saveLeadMutation.mutate();
              }}
              onApply={(bankId, details, autoNavigate = true) => {
                setSelectedLoanId(bankId);
                setSelectedBankDetails({ ...details, bank_name: bankId });
                pendingLenderSaveRef.current = true;
                if (autoNavigate) {
                  goToStep(isReapplyMode ? 7 : 5, bankId, details?.is_serviceable); 
                }
              }}
              isSubmitting={saveLeadMutation.isPending}
              selectedLoanId={selectedLoanId}
              autoLoans={autoLoans}
              creditScore={creditScore}
              rcData={rcData}
              caseType={form.case_type}
              address={
                (selectedAddress === 'other' ? combinedManualAddress : selectedAddress) ||
                dropdowns.addresses?.[0] ||
                rcData?.full_rc_data?.present_address ||
                rcData?.present_address ||
                (form as any).current_address ||
                form.city ||
                ''
              }
              rcNumber={rcData?.rc_number || rcData?.full_rc_data?.rc_number || form.vehicle_number}
              prefetchedIdvData={idvData}
              prefetchedIdvLoading={idvLoading}
              incomeSource={form.incomeSource}
              monthlyIncome={form.incomeSource === 'Salaried' ? form.netMonthlySalary : undefined}
              profile={form.profile}
              dob={customerDob}
              panData={panData}
              annualIncomeItr={form.annualIncomeItr}
              incomeProof={form.incomeSource === 'Salaried' ? (form.salarySlipAvailable ? form.salarySlipAvailable === 'Yes' : undefined) : (form.itrAvailable ? form.itrAvailable === 'Yes' : undefined)}
              businessVintageYears={form.businessVintage}
              salaryPaymentMode={form.salaryCreditMode}
              existingAccounts={fullReport?.accounts}
              onRoadPrice={form.case_type === 'new_car_purchase' && Number(form.price) > 0 ? Number(form.price) : undefined}
              newCarFuel={form.case_type === 'new_car_purchase' ? form.car_fuel : undefined}
              employerType={form.incomeSource === 'Salaried' ? form.employerType : undefined}
            />
          )}

          {/* Phone/tablet look of the Used Car flow: the same fields and checks as the laptop page below, in floating boxes. */}
          {step === 5 && compactLook && phoneWidth && (() => {
            const card = 'space-y-4 rounded-[18px] border border-[#E2E8F0] bg-white p-4';
            const heading = 'text-[15px] font-extrabold text-[#0B1E36]';
            // Answers already given in step 1: shown as green text, as on the laptop page they are read-only.
            const fromStep1 = (rows: [string, string][]) => (
              <p className="px-1 text-xs font-medium leading-relaxed text-[#18744B]">
                {rows.map(([label, value], i) => (
                  <React.Fragment key={label}>{i > 0 && ' · '}{label} <b className="font-bold text-[#0B1E36]">{value || 'Not entered in step 1'}</b></React.Fragment>
                ))}
              </p>
            );
            const fieldError = (text: string | null) => text ? <p className="-mt-2 px-1 text-xs text-red-600">{text}</p> : null;
            const nameErr = form.businessName ? validateBusinessName(form.businessName) : null;
            const typeErr = form.businessType ? validateBusinessType(form.businessType) : null;
            const vintageErr = form.businessVintage ? validateBusinessVintage(form.businessVintage) : null;
            const selfRows: [string, string][] = [
              ['Profile', `${form.profile || ''}${form.professionalSubtype ? ` – ${form.professionalSubtype}` : ''}${form.freelancerSubtype ? ` – ${form.freelancerSubtype}` : ''}`],
              ...(form.profile !== 'Farmer' ? [['Office setup', form.hasOfficeSetup] as [string, string]] : []),
              ...(form.profile === 'Professional' ? [['Practice experience (yrs)', form.practiceExperience] as [string, string]] : []),
              ...(form.profile === 'Other Income' ? [['Profession', form.otherIncomeType] as [string, string]] : []),
              ...(form.profile === 'Farmer' ? [
                ['Agriculture land (self)', form.agricultureLandOwnership] as [string, string],
                ['Dairy income', form.dairyIncome] as [string, string],
                ...(form.dairyIncome === 'Yes' ? [['Cattle', form.numberOfCattles] as [string, string]] : []),
                ['Jamabandhi', form.jamabandhiAvailable] as [string, string],
              ] : []),
              ...(form.profile !== 'Farmer' ? [['ITR', form.itrAvailable] as [string, string]] : []),
              ...(form.itrAvailable === 'Yes' && form.profile !== 'Farmer' ? [['Annual income', form.annualIncomeItr ? `₹${form.annualIncomeItr}` : ''] as [string, string]] : []),
            ];
            return (
              <div>
                <CompactHeader title="Add lead" step={5} onBack={handleMobileBack} />
                <div className="space-y-4 px-4 pt-4 pb-6 md:grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:items-start md:gap-4 md:space-y-0 md:px-6">
                  <section className={card}>
                    <h2 className={heading}>Income</h2>
                    <FloatingSelect label="Income source *" required value={form.incomeSource} onChange={e => update('incomeSource', e.target.value)}>
                      <option value=""></option>
                      <option value="Salaried">Salaried</option>
                      <option value="Self Employed">Self Employed</option>
                    </FloatingSelect>
                    {form.incomeSource === 'Salaried' && (
                      <>
                        {fromStep1([['Net monthly salary', form.netMonthlySalary ? `₹${form.netMonthlySalary}` : ''], ['Salary credit mode', form.salaryCreditMode]])}
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          <FloatingInput label="Company name *" required value={form.companyName} onChange={e => update('companyName', e.target.value)} placeholder="Enter company name" />
                          {form.companyName && <FloatingInput label="Designation *" required value={form.designation} onChange={e => update('designation', e.target.value)} placeholder="Enter designation" />}
                        </div>
                        {form.designation && (
                          <FloatingSelect label="Salary slip available *" required value={form.salarySlipAvailable} onChange={e => update('salarySlipAvailable', e.target.value)}>
                            <option value=""></option>
                            <option value="Yes">Yes</option>
                            <option value="No">No</option>
                          </FloatingSelect>
                        )}
                        {form.salarySlipAvailable && (
                          <div className="grid grid-cols-2 gap-3">
                            <FloatingInput label="Current job (yrs) *" required type="number" value={form.currentJobYears} onChange={e => update('currentJobYears', e.target.value)} placeholder="Enter years" max="99" />
                            {form.currentJobYears && <FloatingInput label="Total exp. (yrs) *" required type="number" value={form.totalWorkExp} onChange={e => update('totalWorkExp', e.target.value)} placeholder="Enter years" max="99" />}
                          </div>
                        )}
                      </>
                    )}
                    {form.incomeSource === 'Self Employed' && (
                      <>
                        {fromStep1(selfRows)}
                        {form.profile === 'Business' && (
                          <>
                            <FloatingInput label="Business name *" required value={form.businessName} maxLength={100} error={!!nameErr} onChange={e => update('businessName', e.target.value)} placeholder="Enter business name" aria-invalid={!!nameErr} />
                            {fieldError(nameErr)}
                            <FloatingInput label="Business type *" required value={form.businessType} maxLength={80} error={!!typeErr} onChange={e => update('businessType', e.target.value)} placeholder="Enter business type" aria-invalid={!!typeErr} />
                            {fieldError(typeErr)}
                            <FloatingInput label="Business vintage (yrs) *" required inputMode="numeric" value={form.businessVintage} maxLength={2} error={!!vintageErr} onChange={e => update('businessVintage', sanitizeBusinessVintageInput(e.target.value))} placeholder="0 - 99" aria-invalid={!!vintageErr} />
                            {fieldError(vintageErr)}
                          </>
                        )}
                      </>
                    )}
                  </section>
                  <section className={card}>
                    <h2 className={heading}>Personal</h2>
                    <FloatingSelect label="Marital status *" required value={form.maritalStatus || ''} onChange={e => update('maritalStatus', e.target.value)}>
                      <option value=""></option>
                      <option value="Single">Single</option>
                      <option value="Married">Married</option>
                      <option value="Divorced">Divorced</option>
                      <option value="Widow">Widow</option>
                    </FloatingSelect>
                    {form.maritalStatus === 'Married' && <FloatingInput label="Spouse name *" required value={form.spouseName || ''} onChange={e => update('spouseName', e.target.value)} placeholder="Enter spouse name" />}
                    <FloatingInput label="Mother's name" value={form.motherName || ''} onChange={e => update('motherName', e.target.value)} placeholder="Enter mother's name" />
                  </section>
                  <div className="space-y-3 md:col-span-2">
                    <StillNeeded items={step5Missing} attention={step5Tried} />
                    {compactStepFooter({
                      label: 'Next: KYC Upload',
                      onNext: () => {
                        if (step5IncomeIncomplete || step5PersonalIncomplete) {
                          setStep5Tried(true);
                          return;
                        }
                        goToStep(6);
                      },
                      onBack: () => backToStep(4),
                    })}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Laptop, and the tablet look of the Used Car flow (Sharad asked for the laptop page here on tablet). */}
          {step === 5 && (!compactLook || !phoneWidth) && (<div className="space-y-6 md:space-y-0">
              {/* Mobile: the app's header band (back, title, road) */}
              {compactLook ? <CompactHeader title="Add lead" step={5} onBack={handleMobileBack} /> : (
              <JourneyHeader
                eyebrow="GEARBOX"
                title="Income & personal details"
                progress={journeyProgress(5, 0, 1)}
                onBack={handleMobileBack}
              />
              )}

              {!compactLook && partnerHeader('Customer profile')}

              <div className={compactLook
                ? 'grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] items-start gap-4 px-6 pt-4 pb-6'
                : 'lg:grid lg:grid-cols-[454fr_920fr] lg:items-start lg:gap-[14px] md:max-lg:space-y-[14px]'}>
              <div className={`space-y-6 lg:order-2 ${compactLook ? 'order-2' : ''} ${partnerSection}`}>
              <PartnerCardHeading chip={step5Missing.length ? 'Details pending' : 'Details ready'} chipDone={!step5Missing.length} step={5} />
              <div>
              <FormSection title="Income Source Details" icon={CreditCard} partner cols3>
                <div className="col-span-1 md:col-span-2 lg:col-span-1">
                  {(
                    <>
                      <label className={stepLabel}>Income Source *</label>
                      <select className={stepInput} value={form.incomeSource} onChange={e => update('incomeSource', e.target.value)}>
                        <option value="">Select Income Source</option>
                        <option value="Salaried">Salaried</option>
                        <option value="Self Employed">Self Employed</option>
                      </select>
                    </>
                  )}
                </div>

                {form.incomeSource === 'Salaried' && (<div className="col-span-1 md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4 mt-2 lg:contents">
                    {/* Net Monthly Salary + Salary Credit Mode are already asked in step 1
                        (Customer Details) — shown here read-only rather than re-asked. */}
                    <div>
                      <label className={stepLabel}>Net Monthly Salary</label>
                      <div className={stepReadOnly}>
                        {form.netMonthlySalary ? `₹${form.netMonthlySalary}` : 'Not entered in step 1'}
                      </div>
                    </div>
                    <div>
                      <label className={stepLabel}>Salary Credit Mode</label>
                      <div className={stepReadOnly}>
                        {form.salaryCreditMode || 'Not entered in step 1'}
                      </div>
                    </div>

                    <div>
                      <label className={stepLabel}>Company Name *</label>
                      <input className={stepInput} value={form.companyName} onChange={e => update('companyName', e.target.value)} placeholder="Enter company name" />
                    </div>
                    {form.companyName && (
                      <div>
                        <label className={stepLabel}>Designation *</label>
                        <input className={stepInput} value={form.designation} onChange={e => update('designation', e.target.value)} placeholder="Enter designation" />
                      </div>
                    )}
                    {form.designation && (<div>
                        {(
                          <>
                            <label className={stepLabel}>Salary Slip Available</label>
                            <select className={stepInput} value={form.salarySlipAvailable} onChange={e => update('salarySlipAvailable', e.target.value)}>
                              <option value="">Select</option>
                              <option value="Yes">Yes</option>
                              <option value="No">No</option>
                            </select>
                          </>
                        )}
                      </div>)}
                    {form.salarySlipAvailable && (
                      <div>
                        <label className={stepLabel}>Current Job (In Yrs) *</label>
                        <input type="number" className={stepInput} value={form.currentJobYears} onChange={e => update('currentJobYears', e.target.value)} placeholder="Enter years" max="99" />
                      </div>
                    )}
                    {form.currentJobYears && (
                      <div>
                        <label className={stepLabel}>Total Work Exp. (In Yrs) *</label>
                        <input type="number" className={stepInput} value={form.totalWorkExp} onChange={e => update('totalWorkExp', e.target.value)} placeholder="Enter years" max="99" />
                      </div>
                    )}
                  </div>)}

                {form.incomeSource === 'Self Employed' && (() => {
                  const readOnly = (label: string, value: string) => (
                    <div>
                      <label className={stepLabel}>{label}</label>
                      <div className={stepReadOnly}>
                        {value || 'Not entered in step 1'}
                      </div>
                    </div>
                  );
                  return (
                    <div className="col-span-1 md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4 mt-2 lg:contents">
                      {/* Self Employed fields from step 1 (Customer Details) are shown read-only;
                          the business details are asked here. */}
                      {readOnly('Profile', `${form.profile || ''}${form.professionalSubtype ? ` – ${form.professionalSubtype}` : ''}${form.freelancerSubtype ? ` – ${form.freelancerSubtype}` : ''}`)}
                      {form.profile !== 'Farmer' && readOnly('Office Setup', form.hasOfficeSetup)}
                      {/* Business name, type and vintage are asked here (no longer in step 1), with checks. */}
                      {form.profile === 'Business' && (() => {
                        const nameErr = form.businessName ? validateBusinessName(form.businessName) : null;
                        const typeErr = form.businessType ? validateBusinessType(form.businessType) : null;
                        const vintageErr = form.businessVintage ? validateBusinessVintage(form.businessVintage) : null;
                        const errCls = ' border-red-400 focus:border-red-500 focus:ring-red-200';
                        return (
                          <>
                            <div>
                              <label className={stepLabel}>Business Name *</label>
                              <input className={`${stepInput}${nameErr ? errCls : ''}`} value={form.businessName} maxLength={100} onChange={e => update('businessName', e.target.value)} placeholder="Enter business name" aria-invalid={!!nameErr} />
                              {nameErr && <p className="mt-1 text-xs text-red-600">{nameErr}</p>}
                            </div>
                            <div>
                              <label className={stepLabel}>Business Type *</label>
                              <input className={`${stepInput}${typeErr ? errCls : ''}`} value={form.businessType} maxLength={80} onChange={e => update('businessType', e.target.value)} placeholder="Enter business type" aria-invalid={!!typeErr} />
                              {typeErr && <p className="mt-1 text-xs text-red-600">{typeErr}</p>}
                            </div>
                            <div>
                              <label className={stepLabel}>Business Vintage (Years) *</label>
                              <input type="text" inputMode="numeric" className={`${stepInput}${vintageErr ? errCls : ''}`} value={form.businessVintage} maxLength={2} onChange={e => update('businessVintage', sanitizeBusinessVintageInput(e.target.value))} placeholder="0 - 99" aria-invalid={!!vintageErr} />
                              {vintageErr && <p className="mt-1 text-xs text-red-600">{vintageErr}</p>}
                            </div>
                          </>
                        );
                      })()}
                      {form.profile === 'Professional' && readOnly('Practice Experience (In Yrs)', form.practiceExperience)}
                      {form.profile === 'Other Income' && readOnly('Profession', form.otherIncomeType)}
                      {form.profile === 'Farmer' && (
                        <>
                          {readOnly('Agriculture Land Ownership (Self)', form.agricultureLandOwnership)}
                          {readOnly('Dairy Income', form.dairyIncome)}
                          {form.dairyIncome === 'Yes' && readOnly('Number of Cattles', form.numberOfCattles)}
                          {readOnly('Jamabandhi Available', form.jamabandhiAvailable)}
                        </>
                      )}
                      {form.profile !== 'Farmer' && readOnly('ITR Available', form.itrAvailable)}
                      {form.itrAvailable === 'Yes' && form.profile !== 'Farmer' && readOnly('Annual Income (ITR)', form.annualIncomeItr ? `₹${form.annualIncomeItr}` : '')}
                    </div>
                  );
                })()}
              </FormSection>
              </div>

              <div>
              <FormSection title="Other Personal Details" icon={User} partner cols3>
                <div>
                  {(
                    <>
                      <label className={stepLabel}>Marital Status *</label>
                      <select className={stepInput} value={form.maritalStatus || ''} onChange={e => update('maritalStatus', e.target.value)}>
                        <option value="">Select Status</option>
                        <option value="Single">Single</option>
                        <option value="Married">Married</option>
                        <option value="Divorced">Divorced</option>
                        <option value="Widow">Widow</option>
                      </select>
                    </>
                  )}
                </div>
                {form.maritalStatus === 'Married' && (
                  <div>
                    <label className={stepLabel}>Spouse Name *</label>
                    <input className={stepInput} value={form.spouseName || ''} onChange={e => update('spouseName', e.target.value)} placeholder="Enter spouse name" />
                  </div>
                )}
                <div>
                  <label className={stepLabel}>Mother's Name</label>
                  <input className={stepInput} value={form.motherName || ''} onChange={e => update('motherName', e.target.value)} placeholder="Enter mother's name" />
                </div>
              </FormSection>
              </div>

              {compactLook ? (
                <div className="space-y-3">
                  <StillNeeded items={step5Missing} attention={step5Tried} />
                  {compactStepFooter({
                    label: 'Next: KYC Upload',
                    onNext: () => {
                      if (step5IncomeIncomplete || step5PersonalIncomplete) {
                        setStep5Tried(true);
                        return;
                      }
                      goToStep(6);
                    },
                    onBack: () => backToStep(4),
                  })}
                </div>
              ) : (
              <PartnerFooter onBack={() => backToStep(4)} onNext={() => goToStep(6)} nextDisabled={step5IncomeIncomplete || step5PersonalIncomplete} nextLabel="Next: KYC Upload &rarr;" />
              )}

              <div className="md:hidden pt-2">
                <DriveButton
                  label="Next: KYC Upload"
                  onClick={() => {
                    if (step5IncomeIncomplete || step5PersonalIncomplete) {
                      setStep5Tried(true);
                      return;
                    }
                    goToStep(6);
                  }}
                />
                <StillNeeded items={step5Missing} attention={step5Tried} />
              </div>
              </div>
              <div className={compactLook ? 'order-1 lg:order-1' : 'lg:order-1'}>
                <CustomerLenderAside
                  lender={pickedLenderCard}
                  onViewReport={() => backToStep(3)}
                  onViewVehicle={() => backToStep(2)}
                  onChangeLender={() => backToStep(4)}
                />
              </div>
              </div>
            </div>)}

          {step === 6 && (() => {
            const hasDoc = (stateName: string, dbName: string) => !!((form as any)[stateName] || existingDocs.find((d: any) => d.document_type === dbName));
            const isNewCar = form.case_type === 'new_car_purchase';
            const newCarDocs = newCarDocumentChecklist({ incomeSource: form.incomeSource, itrAvailable: form.itrAvailable });
            const hasNewCarDoc = (type: string) => {
              const aliases = NEW_CAR_DOC_ALIASES[type] || [type];
              return docFiles(NEW_CAR_DOCS[type].formKey).length > 0 || existingDocs.some(d => aliases.includes(d.document_type));
            };
            const missingNewCarDocs = newCarDocs.required.filter(type => !hasNewCarDoc(type));
            const existingCountOf = (type: string) => existingDocs.filter(d => d.document_type === type).length;
            const salarySlipRequired = form.incomeSource === 'Salaried' && form.salarySlipAvailable === 'Yes';
            const hasSalarySlip = ((form.incomeProof as File[])?.length || 0) > 0 || existingCountOf('income_proof') > 0;
            const isKycComplete = isNewCar
              ? missingNewCarDocs.length === 0
              : hasDoc('aadharFront', 'aadhar_front') &&
                hasDoc('aadharBack', 'aadhar_back') &&
                hasDoc('panCard', 'pan_card') &&
                hasDoc('rcFront', 'rc_front') &&
                hasDoc('rcBack', 'rc_back') &&
                !cardsChecking &&
                (!salarySlipRequired || hasSalarySlip);
            
            const requiredDocs = isNewCar ? newCarDocs.required.length : KYC_DOCS.length + (salarySlipRequired ? 1 : 0);
            const readyDocs = isNewCar
              ? requiredDocs - missingNewCarDocs.length
              : KYC_DOCS.filter(d => hasDoc(d.key, d.type)).length + (salarySlipRequired && hasSalarySlip ? 1 : 0);
            // Used car / refinance: a salary slip marked "Yes" is mandatory, so it sits with the KYC uploads and not in the optional list.
            const salarySlipInKyc = !isNewCar && salarySlipRequired;
            const pendingDocs = isNewCar
              ? missingNewCarDocs.map(type => NEW_CAR_DOCS[type].label)
              : [
                  { label: 'Aadhar Card Front', done: hasDoc('aadharFront', 'aadhar_front') },
                  { label: 'Aadhar Card Back', done: hasDoc('aadharBack', 'aadhar_back') },
                  { label: 'Pan Card', done: hasDoc('panCard', 'pan_card') },
                  { label: 'RC (Front)', done: hasDoc('rcFront', 'rc_front') },
                  { label: 'RC (Back)', done: hasDoc('rcBack', 'rc_back') },
                  { label: 'Salary Slip / Income Proof', done: !salarySlipRequired || hasSalarySlip },
                ].filter(doc => !doc.done).map(doc => doc.label);
            const renderExtraDoc = (doc: typeof EXTRA_DOCS[number]) => {
              const files = (form as any)[doc.key] as File[] || [];
              const existingCount = existingDocs.filter(d => d.document_type === doc.type).length;
              return (
                <div key={doc.key} className="col-span-1">
                  <label className={stepLabel}>
                    {doc.key === 'incomeProof' && salarySlipRequired ? 'Salary Slip / Income Proof *' : doc.label}
                  </label>
                  <input
                    type="file"
                    multiple
                    className={stepFileInput}
                    onChange={e => {
                      if (e.target.files && e.target.files.length > 0) {
                        const validFiles = pickValidatedFiles(e); if (validFiles.length > 0) update(doc.key, [...files, ...validFiles]);
                      }
                      e.target.value = ''; // Reset so same file can be selected again
                    }}
                    accept="image/*,.pdf"
                  />

                  {files.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {files.map((file, i) => (
                        <div key={i} className="flex-1 min-w-[150px] max-w-[200px]">
                          <DocumentPreview file={file} onRemove={() => update(doc.key, files.filter((_, idx) => idx !== i))} />
                        </div>
                      ))}
                    </div>
                  )}

                  {files.length === 0 && existingCount > 0 && (
                    <div className="text-xs text-green-600 font-medium mt-1 flex items-center gap-1">
                      <CheckCircle size={12} /> {existingCount} Existing document{existingCount > 1 ? 's' : ''} attached
                    </div>
                  )}
                </div>
              );
            };
            const renderNewCarDoc = (type: string, required: boolean) => {
              const doc = NEW_CAR_DOCS[type];
              const multiple = Array.isArray(form[doc.formKey as keyof LeadFormData]);
              const files = docFiles(doc.formKey);
              const aliases = NEW_CAR_DOC_ALIASES[type] || [type];
              const existingCount = existingDocs.filter(d => aliases.includes(d.document_type)).length;
              return (
                <div key={type} className="col-span-1">
                  <label className={stepLabel}>{doc.label}{required ? ' *' : ' (Optional)'}</label>
                  {(multiple || files.length === 0) && (
                    <input
                      type="file"
                      multiple={multiple}
                      className={stepFileInput}
                      accept="image/*,.pdf"
                      onChange={e => {
                        const picked = Array.from(e.target.files || []);
                        if (picked.length > 0) update(doc.formKey, multiple ? [...files, ...picked] : picked[0]);
                        e.target.value = '';
                      }}
                    />
                  )}
                  {files.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {files.map((file, i) => (
                        <div key={i} className="flex-1 min-w-[150px] max-w-[200px]">
                          <DocumentPreview file={file} onRemove={() => update(doc.formKey, multiple ? files.filter((_, idx) => idx !== i) : null)} />
                        </div>
                      ))}
                    </div>
                  )}
                  {files.length === 0 && existingCount > 0 && (
                    <div className="text-xs text-green-600 font-medium mt-1 flex items-center gap-1"><CheckCircle size={12} /> Existing document attached</div>
                  )}
                </div>
              );
            };
            // Laptop document cards: each upload box is a form field; files saved earlier count as done.
            const DOC_EMOJI: Record<string, string> = { aadharFront: '🪪', aadharBack: '🪪', panCard: '💳', rcFront: '🚗', rcBack: '🚗', incomeProof: '💰' };
            const DOC_CHIP: Record<string, string> = { aadharFront: 'Aadhaar front', aadharBack: 'Aadhaar back', panCard: 'PAN', rcFront: 'RC front', rcBack: 'RC back' };
            const slotFor = (key: string, label: string, existingType: string | string[]): DocSlot => {
              const multiple = Array.isArray(form[key as keyof LeadFormData]);
              const files = docFiles(key);
              const types = Array.isArray(existingType) ? existingType : [existingType];
              return {
                key, label, files, multiple,
                existingCount: existingDocs.filter((d: any) => types.includes(d.document_type)).length,
                onAdd: picked => update(key, multiple ? [...files, ...picked] : picked[0]),
                onRemove: i => update(key, multiple ? files.filter((_, idx) => idx !== i) : null),
              };
            };
            const extraDocs = EXTRA_DOCS.filter(doc => isNewCar ? doc.key !== 'customerPhoto' && doc.key !== 'bankStatement' : !(salarySlipInKyc && doc.key === 'incomeProof'));
            const docOptions: DocOption[] = isNewCar
              ? [
                  ...[...newCarDocs.required, ...newCarDocs.optional].map(type => ({ key: NEW_CAR_DOCS[type].formKey, label: NEW_CAR_DOCS[type].label, emoji: '📄', multiple: Array.isArray(form[NEW_CAR_DOCS[type].formKey as keyof LeadFormData]), chip: newCarDocs.required.includes(type) ? NEW_CAR_DOCS[type].label : undefined })),
                  ...extraDocs.filter(d => !newCarDocs.required.concat(newCarDocs.optional).some(t => NEW_CAR_DOCS[t].formKey === d.key)).map(d => ({ key: d.key, label: d.label, emoji: '📄', multiple: true })),
                ]
              : [
                  ...KYC_DOCS.map(d => ({ key: d.key, label: d.label, emoji: DOC_EMOJI[d.key] ?? '📄', multiple: false, chip: DOC_CHIP[d.key], done: hasDoc(d.key, d.type) })),
                  ...(salarySlipInKyc ? [{ key: 'incomeProof', label: 'Salary Slip / Income Proof', emoji: '💰', multiple: true, chip: 'Salary slip' }] : []),
                  ...extraDocs.map(d => ({ key: d.key, label: d.label, emoji: DOC_EMOJI[d.key] ?? '📄', multiple: true })),
                ];
            // Several files may go to one field, so they are added in one state update.
            // Identified kind -> card. A side the reader did not give goes to whichever side is still
            // empty (front first); a card already given a file in this drop is not given a second.
            const identifyDropped = async (files: File[]) => {
              const kinds = await identifyDocumentFiles(files);
              const taken = new Set(KYC_DOCS.filter(d => hasDoc(d.key, d.type)).map(d => d.key as string));
              const pickFree = (front: string, back: string, side: 'front' | 'back' | null) => {
                const order = side === 'back' ? [back] : side === 'front' ? [front] : [front, back];
                return order.find(k => !taken.has(k)) || '';
              };
              return kinds.map(kind => {
                if (!kind) return '';
                const key = kind.type === 'pan' ? (taken.has('panCard') ? '' : 'panCard')
                  : kind.type === 'aadhaar' ? pickFree('aadharFront', 'aadharBack', kind.side)
                  : pickFree('rcFront', 'rcBack', kind.side);
                if (key) taken.add(key);
                return key;
              });
            };
            const assignDropped = (items: { key: string; file: File }[]) => setForm(f => {
              const next: Record<string, unknown> = { ...f };
              for (const { key, file } of items) {
                const current = next[key];
                next[key] = Array.isArray(current) ? [...current, file] : file;
              }
              return next as typeof f;
            });
            const aadhaarPhoto = form.aadharFront instanceof File && form.aadharFront.type.startsWith('image/') ? form.aadharFront : undefined;
            const panPhoto = form.panCard instanceof File && form.panCard.type.startsWith('image/') ? form.panCard : undefined;
            // One card per side. Numbers and names show on a card only once its file is added.
            const hasAadhaarFront = hasDoc('aadharFront', 'aadhar_front');
            const hasPan = hasDoc('panCard', 'pan_card');
            const hasRcFront = hasDoc('rcFront', 'rc_front');
            const hasRcBack = hasDoc('rcBack', 'rc_back');
            const kycCards = isNewCar ? [] : [
              {
                title: 'Aadhaar Front', icon: 'aadhaar' as const, required: true,
                slot: slotFor('aadharFront', 'Aadhaar front', ['aadhar_front', 'aadhaar_front']),
                face: {
                  kind: 'aadhaar' as const,
                  photo: aadhaarPhoto,
                  ...(hasAadhaarFront && aadhaarRead?.state === 'done' ? { number: aadhaarRead.number, name: aadhaarRead.name, dob: aadhaarRead.dob } : {}),
                  note: aadhaarRead?.state === 'reading' ? 'Reading the card…' : aadhaarRead?.state === 'failed' ? 'Could not read this photo' : undefined,
                },
              },
              { title: 'Aadhaar Back', icon: 'aadhaar' as const, required: true, slot: slotFor('aadharBack', 'Aadhaar back', ['aadhar_back', 'aadhaar_back']),
                face: {
                  kind: 'aadhaarBack' as const,
                  ...(hasDoc('aadharBack', 'aadhar_back') && aadhaarBackRead?.state === 'done' ? { address: aadhaarBackRead.address } : {}),
                  note: aadhaarBackRead?.state === 'reading' ? 'Reading the card…' : aadhaarBackRead?.state === 'failed' ? 'Could not read the address' : undefined,
                } },
              {
                title: 'PAN Front', icon: 'pan' as const, required: true,
                slot: slotFor('panCard', 'PAN', 'pan_card'),
                face: {
                  kind: 'pan' as const,
                  photo: panPhoto,
                  // Read off the PAN photo itself, not the lead's details.
                  ...(hasPan && cardChecks.panCard?.card ? {
                    number: cardChecks.panCard.card.pan_number || undefined,
                    name: cardChecks.panCard.card.full_name || undefined,
                    dob: isoToDmy(cardChecks.panCard.card.dob),
                  } : {}),
                  note: cardNote(cardChecks.panCard), tone: cardTone(cardChecks.panCard),
                },
              },
              {
                title: 'RC Front', icon: 'rc' as const, required: true,
                slot: slotFor('rcFront', 'RC front', 'rc_front'),
                face: {
                  kind: 'rc' as const,
                  // Read off the RC photo itself, not the RC lookup.
                  ...(hasRcFront && cardChecks.rcFront?.card ? {
                    number: cardChecks.rcFront.card.registration_number || undefined,
                    vehicle: cardChecks.rcFront.card.model || cardChecks.rcFront.card.maker || undefined,
                    fuel: cardChecks.rcFront.card.fuel_type || undefined,
                    owner: cardChecks.rcFront.card.owner_name || undefined,
                  } : {}),
                  note: cardNote(cardChecks.rcFront), tone: cardTone(cardChecks.rcFront),
                },
              },
              {
                title: 'RC Back', icon: 'rc' as const, required: true,
                slot: slotFor('rcBack', 'RC back', 'rc_back'),
                face: {
                  kind: 'rcBack' as const,
                  ...(hasRcBack && cardChecks.rcBack?.card ? {
                    chassis: cardChecks.rcBack.card.chassis_number || undefined,
                    engine: cardChecks.rcBack.card.engine_number || undefined,
                    financer: cardChecks.rcBack.card.financer || undefined,
                  } : {}),
                  note: cardNote(cardChecks.rcBack), tone: cardTone(cardChecks.rcBack),
                },
              },
              ...(salarySlipInKyc ? [{ title: 'Salary Slip', icon: 'file' as const, required: true, slot: slotFor('incomeProof', 'Salary slips', 'income_proof') }] : []),
            ];
            const newCarCards = isNewCar ? newCarDocs.required.map(type => ({
              title: NEW_CAR_DOCS[type].label, icon: 'file' as const, required: true,
              slot: slotFor(NEW_CAR_DOCS[type].formKey, NEW_CAR_DOCS[type].label, NEW_CAR_DOC_ALIASES[type] || [type]),
            })) : [];
            return (
              <div>
                {/* Phone/tablet look of the Used Car flow: the laptop page with the flow's header and buttons. Phone drops the lender card and keeps the drop box in the files card. */}
                {compactLook ? <CompactHeader title="Add lead" step={6} onBack={handleMobileBack} /> : partnerHeader('Loan documents')}
                <div className={compactLook
                  ? 'space-y-4 px-4 pt-4 pb-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)] md:items-start md:gap-[14px] md:space-y-0 md:px-6'
                  : 'space-y-[14px] lg:grid lg:grid-cols-[454fr_920fr] lg:items-start lg:gap-[14px] lg:space-y-0'}>
                {!(compactLook && phoneWidth) && <DocumentsAside
                  drop={<BulkDocDrop options={docOptions} onAssign={assignDropped} identify={isNewCar ? undefined : identifyDropped} />}
                  lender={pickedLenderCard}
                  onEmi={() => setEmiOpen(true)}
                  onChangeLender={() => backToStep(4)}
                />}
                <EmiCalculatorDialog
                  open={emiOpen}
                  onOpenChange={setEmiOpen}
                  amount={Number(selectedBankDetails?.maxLoanAmountNumeric || selectedBankDetails?.loanAmountNumeric) || undefined}
                  rate={Number(selectedBankDetails?.roiNumeric) || undefined}
                  months={Number(selectedBankDetails?.tenureNumeric) || undefined}
                />
                <div className={`space-y-6 ${compactLook && phoneWidth ? 'rounded-[18px] border border-[#E2E8F0] bg-white p-4' : partnerSection}`}>
                <PartnerCardHeading chip={`${readyDocs} of ${requiredDocs} ready`} chipDone={isKycComplete} step={6} />
                {compactLook && phoneWidth && <BulkDocDrop options={docOptions} onAssign={assignDropped} identify={isNewCar ? undefined : identifyDropped} />}
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
                  {[...kycCards, ...newCarCards].map(card => <PartnerDocCard key={card.title} {...card} />)}
                </div>
                {isNewCar && newCarDocs.optional.length > 0 && (
                  <FormSection title="Other New Car Documents" icon={User} partner>
                    {newCarDocs.optional.map(type => renderNewCarDoc(type, false))}
                  </FormSection>
                )}

                <FormSection title="Additional Documents" icon={LinkIcon} partner>
                  {extraDocs.map(renderExtraDoc)}
                </FormSection>


                {!compactLook && pendingDocs.length > 0 && (
                  <p className="text-xs text-amber-700 font-medium">
                    Pending: {pendingDocs.join(', ')}
                  </p>
                )}
                <PartnerNotice title="Document check">Open each file once and check that the name, number and photo are clear.</PartnerNotice>
                {compactLook ? (
                  <div className="space-y-3">
                    <StillNeeded items={pendingDocs} attention={docsTried} />
                    {compactStepFooter({
                      label: 'Next: Review & Submit',
                      onNext: () => {
                        if (!isKycComplete) {
                          setDocsTried(true);
                          return;
                        }
                        goToStep(7);
                      },
                      onBack: () => backToStep(5),
                    })}
                  </div>
                ) : (
                <PartnerFooter onBack={() => backToStep(5)} onNext={() => goToStep(7)} nextDisabled={!isKycComplete} nextLabel="Next: Review & Submit &rarr;" />
                )}
                </div>
                </div>
              </div>
            );
          })()}

          

          {step === 7 && (
            <div>
              {/* Phone/tablet look of the Used Car flow: the laptop review with the flow's header and buttons; phone drops the side summary. */}
              {compactLook ? <CompactHeader title="Add lead" step={7} onBack={handleMobileBack} /> : partnerHeader('Review your lead')}
              <div className={compactLook
                ? 'space-y-4 px-4 pt-4 pb-6 md:grid md:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)] md:items-start md:gap-[14px] md:space-y-0 md:px-6'
                : 'space-y-[14px] lg:grid lg:grid-cols-[920fr_454fr] lg:items-start lg:gap-[14px] lg:space-y-0'}>
              <div className={`space-y-5 ${compactLook && phoneWidth ? 'rounded-[18px] border border-[#E2E8F0] bg-white p-4' : partnerSection}`}>
                <PartnerCardHeading chip="Ready" step={7} />

                {/* Step 1: Customer & Vehicle */}
                <div className={reviewCard}>
                  <div className="px-5 pt-5 flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-[#161514] text-white flex items-center justify-center text-xs font-semibold">1</div>
                    <h3 className="text-lg font-medium text-[#191816]">Customer & Vehicle Profile</h3>
                  </div>
                  <div className="p-5 grid grid-cols-2 gap-4">
                    <div><span className={reviewLabel}>Customer Name</span><span className={reviewValue}>{form.customer_name}</span></div>
                    <div><span className={reviewLabel}>Mobile</span><span className={reviewValue}>{form.mobile}</span></div>
                    <div><span className={reviewLabel}>PAN Number</span><span className={reviewValue}>{form.pan_number || 'N/A'}</span></div>
                    <div><span className={reviewLabel}>Case Type</span><span className={`${reviewValue} capitalize`}>{form.case_type.replace(/_/g, ' ')}</span></div>

                    <div className="col-span-2"><span className={reviewLabel}>Email Address</span><span className={reviewValue}>{selectedEmail === 'other' ? manualEmail : selectedEmail || 'N/A'}</span></div>
                    <div className="col-span-2"><span className={reviewLabel}>Current Address</span><span className={reviewValue}>{selectedAddress === 'other' ? manualAddress : selectedAddress || 'N/A'} {residenceType ? `(${residenceType})` : ''}</span></div>

                    <div className="col-span-2 border-t border-[#E9E9E6]"></div>

                    {form.case_type === 'new_car_purchase' ? (
                      <>
                        <div className="col-span-2"><span className={reviewLabel}>New Car</span><span className={reviewValue}>{[form.car_make, form.car_model, form.car_variant].filter(Boolean).join(' ') || 'N/A'}</span></div>
                        <div><span className={reviewLabel}>City</span><span className={reviewValue}>{form.city || 'N/A'}</span></div>
                        <div><span className={reviewLabel}>Ex-Showroom</span><span className={reviewValue}>{form.ex_showroom_price ? `₹${Number(form.ex_showroom_price).toLocaleString('en-IN')}` : 'N/A'}</span></div>
                      </>
                    ) : (
                      <>
                      <div><span className={reviewLabel}>Reg Number</span><span className={`${reviewValue} uppercase`}>{form.vehicle_number}</span></div>
                      <div><span className={reviewLabel}>Maker/Model</span><span className={reviewValue}>{rcData?.maker_name || rcData?.full_rc_data?.maker_name || rcData?.maker_description || rcData?.full_rc_data?.maker_description || rcData?.maker_model || 'N/A'}</span></div>
                      <div><span className={reviewLabel}>Financed Status</span><span className={reviewValue}>{financeStatus || 'N/A'}</span></div>
                      <div><span className={reviewLabel}>Vehicle Age</span><span className={reviewValue}>{vehicleAge || 'N/A'}</span></div>
                      </>
                    )}
                  </div>
                </div>

                {/* Step 2: Income & Personal Details */}
                <div className={reviewCard}>
                  <div className="px-5 pt-5 flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-[#161514] text-white flex items-center justify-center text-xs font-semibold">2</div>
                    <h3 className="text-lg font-medium text-[#191816]">Income & Personal Details</h3>
                  </div>
                  <div className="p-5 grid grid-cols-2 gap-4">
                    <div><span className={reviewLabel}>Income Source</span><span className={reviewValue}>{form.incomeSource || 'N/A'}</span></div>
                    {form.incomeSource === 'Salaried' && (
                      <>
                        <div><span className={reviewLabel}>Company Name</span><span className={reviewValue}>{form.companyName || 'N/A'}</span></div>
                        <div><span className={reviewLabel}>Designation</span><span className={reviewValue}>{form.designation || 'N/A'}</span></div>
                        <div><span className={reviewLabel}>Net Monthly Salary</span><span className={reviewValue}>₹{form.netMonthlySalary || 0}</span></div>
                        <div><span className={reviewLabel}>Total Work Exp</span><span className={reviewValue}>{form.totalWorkExp || 0} Yrs</span></div>
                      </>
                    )}
                    {form.incomeSource === 'Self Employed' && (
                      <>
                        <div><span className={reviewLabel}>Profile</span><span className={reviewValue}>{form.profile || 'N/A'}</span></div>
                        {form.businessName && <div><span className={reviewLabel}>Business Name</span><span className={reviewValue}>{form.businessName}</span></div>}
                        {form.businessType && <div><span className={reviewLabel}>Business Type</span><span className={reviewValue}>{form.businessType}</span></div>}
                        {form.businessVintage && <div><span className={reviewLabel}>Vintage</span><span className={reviewValue}>{form.businessVintage} Yrs</span></div>}
                        {form.hasOfficeSetup && <div><span className={reviewLabel}>Business Setup</span><span className={reviewValue}>{form.hasOfficeSetup}</span></div>}
                        {form.professionalSubtype && <div><span className={reviewLabel}>Subtype</span><span className={reviewValue}>{form.professionalSubtype}</span></div>}
                        {form.freelancerSubtype && <div><span className={reviewLabel}>Subtype</span><span className={reviewValue}>{form.freelancerSubtype}</span></div>}
                        {form.profile === 'Farmer' && (
                          <>
                            {form.agricultureLandOwnership && <div><span className={reviewLabel}>Agri Land Ownership</span><span className={reviewValue}>{form.agricultureLandOwnership}</span></div>}
                            {form.dairyIncome && <div><span className={reviewLabel}>Dairy Income</span><span className={reviewValue}>{form.dairyIncome}</span></div>}
                            {form.dairyIncome === 'Yes' && form.numberOfCattles && <div><span className={reviewLabel}>No. of Cattles</span><span className={reviewValue}>{form.numberOfCattles}</span></div>}
                            {form.jamabandhiAvailable && <div><span className={reviewLabel}>Jamabandhi</span><span className={reviewValue}>{form.jamabandhiAvailable}</span></div>}
                          </>
                        )}
                      </>
                    )}
                    {form.profile !== 'Farmer' && form.itrAvailable === 'Yes' && <div><span className={reviewLabel}>Annual Income (ITR)</span><span className={reviewValue}>₹{form.annualIncomeItr || 0}</span></div>}

                    <div className="col-span-2 border-t border-[#E9E9E6]"></div>

                    <div><span className={reviewLabel}>Marital Status</span><span className={reviewValue}>{form.maritalStatus || 'N/A'}</span></div>
                    {form.maritalStatus === 'Married' && <div><span className={reviewLabel}>Spouse Name</span><span className={reviewValue}>{form.spouseName || 'N/A'}</span></div>}
                    <div><span className={reviewLabel}>Mother's Name</span><span className={reviewValue}>{form.motherName || 'N/A'}</span></div>
                  </div>
                </div>

                {/* Step 3: Lender Selection */}
                <div className={reviewCard}>
                  <div className="px-5 pt-5 flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-[#161514] text-white flex items-center justify-center text-xs font-semibold">3</div>
                    <h3 className="text-lg font-medium text-[#191816]">Selected Lender</h3>
                  </div>
                  <div className="p-5">
                    <div className="flex items-center gap-4">
                      <div className="w-16 h-12 bg-white rounded-md border border-gray-200 flex items-center justify-center overflow-hidden shrink-0">
                        {selectedBankDetails?.logoUrl ? (
                          <img src={selectedBankDetails.logoUrl} alt={selectedLoanId || 'Bank Logo'} className="w-full h-full object-contain p-1" />
                        ) : (
                          <CheckCircle size={22} className="text-gray-400" />
                        )}
                      </div>
                      <div className="flex-1">
                        <span className={reviewLabel}>Financial Institution</span>
                        <span className="font-semibold text-lg text-gray-900">{selectedLoanId || 'No Bank Selected'}</span>
                      </div>
                    </div>
                    {selectedBankDetails && (
                      <div className="grid grid-cols-2 gap-4 mt-5 pt-5 border-t border-[#E9E9E6]">
                        <div>
                          <span className={reviewLabel}>Tentative Value</span>
                          <span className={`${reviewValue} !text-[#18744B]`}>{selectedBankDetails.tentativeValue ? `₹${Number(selectedBankDetails.tentativeValue).toLocaleString('en-IN')}` : 'N/A'}</span>
                        </div>
                        <div>
                          <span className={reviewLabel}>Max Loan Amount</span>
                          <span className={`${reviewValue} !text-[#C2570C]`}>{selectedBankDetails.maxLoanAmount}</span>
                        </div>
                        <div>
                          <span className={reviewLabel}>ROI</span>
                          <span className={reviewValue}>{selectedBankDetails.roi}</span>
                        </div>
                        <div>
                          <span className={reviewLabel}>Max Tenure</span>
                          <span className={reviewValue}>{selectedBankDetails.maxTenure}</span>
                        </div>
                        <div>
                          <span className={reviewLabel}>Loan EMI</span>
                          <span className={reviewValue}>{selectedBankDetails.loanEmi}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Step 4: Documents Uploaded */}
                <div className={reviewCard}>
                  <div className="px-5 pt-5 flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-[#161514] text-white flex items-center justify-center text-xs font-semibold">4</div>
                    <h3 className="text-lg font-medium text-[#191816]">Documentation Verification</h3>
                  </div>

                  {/* Mandatory Docs */}
                  <div className="px-5 pt-5 pb-3">
                    <h4 className="text-[13px] text-[#696A67] mb-3 flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-gray-400"></div> {form.case_type === 'new_car_purchase' ? 'New Car Documents' : 'Mandatory KYC'}
                    </h4>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      {(form.case_type === 'new_car_purchase'
                        ? (() => {
                            const checklist = newCarDocumentChecklist({ incomeSource: form.incomeSource, itrAvailable: form.itrAvailable });
                            return [...checklist.required, ...checklist.optional].flatMap(type => {
                              const files = docFiles(NEW_CAR_DOCS[type].formKey);
                              return files.map((file, i) => [files.length > 1 ? `${NEW_CAR_DOCS[type].label} ${i + 1}` : NEW_CAR_DOCS[type].label, file] as [string, File]);
                            });
                          })()
                        : Object.entries({
                            'Aadhar Front': form.aadharFront, 'Aadhar Back': form.aadharBack, 'Pan Card': form.panCard,
                            'RC Front': form.rcFront, 'RC Back': form.rcBack
                          })
                      ).filter(([_, file]) => !!file).map(([name, file]) => (
                        <div key={name} className="flex flex-col gap-2 bg-[#F9F9F7] p-3 rounded-[14px]">
                          <div className="flex items-center gap-2">
                            <CheckCircle size={16} className="text-emerald-500 shrink-0" />
                            <span className="text-gray-900 font-medium text-xs truncate">{name}</span>
                          </div>
                          <div className="flex justify-center bg-white rounded-[10px] p-1">
                            <DocumentPreview file={file as File} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Additional Docs */}
                  <div className="px-5 pt-2 pb-5">
                    <h4 className="text-[13px] text-[#696A67] mb-3 flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-gray-300"></div> Additional Documents
                    </h4>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      {[
                        { name: 'Customer Photo', files: form.customerPhoto },
                        { name: 'Driving Licence', files: form.drivingLicence },
                        { name: 'Light Bill', files: form.lightBill },
                        { name: 'Bank Statement', files: form.bankStatement },
                        { name: 'Cheque', files: form.cheque },
                        { name: 'Income Proof', files: form.incomeProof },
                        { name: 'Rent Agreement', files: form.rentAgreement },
                        { name: 'Disbursement Memo', files: form.disbursementMemo },
                        { name: 'Insurance', files: form.insurance },
                        { name: 'Customer Ledger', files: form.customerLedger },
                        { name: 'Loan Track', files: form.loanTrack }
                      ].filter(({ name }) => !(form.case_type === 'new_car_purchase' && (name === 'Customer Photo' || name === 'Bank Statement'))).flatMap(({ name, files }) => 
                        (files || []).map((file, idx) => (
                          <div key={`${name}-${idx}`} className="flex flex-col gap-2 bg-[#F9F9F7] p-3 rounded-[14px]">
                            <div className="flex items-center gap-2">
                              <CheckCircle size={16} className="text-emerald-500 shrink-0" />
                              <span className="text-gray-900 font-medium text-xs truncate" title={file.name}>
                                {name} {files && files.length > 1 ? `(${idx + 1})` : ''}
                              </span>
                            </div>
                            <div className="flex justify-center bg-white rounded-[10px] p-1">
                              <DocumentPreview file={file} />
                            </div>
                          </div>
                        ))
                      )}
                      
                      {[
                        ...(form.customerPhoto || []), ...(form.drivingLicence || []), ...(form.lightBill || []), 
                        ...(form.bankStatement || []), ...(form.cheque || []), ...(form.incomeProof || []), 
                        ...(form.rentAgreement || []), ...(form.disbursementMemo || []), ...(form.insurance || []), 
                        ...(form.customerLedger || []), ...(form.loanTrack || [])
                      ].length === 0 && (
                        <div className="text-xs text-gray-400 col-span-4 p-2 italic">No additional documents uploaded.</div>
                      )}
                    </div>
                  </div>

                </div>
                <PartnerNotice title="Final review">Please review all details before creating the loan application. This will generate a distinct Loan ID and submit all documents.</PartnerNotice>
                {compactLook ? compactStepFooter({
                  label: 'Submit & create loan',
                  onNext: () => {
                    if (isMutatingRef.current || blockedByVehicle()) return;
                    isMutatingRef.current = true;
                    submitLeadMutation.mutate();
                  },
                  onBack: () => backToStep(6),
                  disabled: submitLeadMutation.isPending,
                  busy: submitLeadMutation.isPending,
                  busyLabel: 'Submitting...',
                }) : (
                <PartnerFooter
                  backLabel="Back to documents"
                  onBack={() => backToStep(6)}
                  nextDisabled={submitLeadMutation.isPending}
                  onNext={() => {
                    if (isMutatingRef.current || blockedByVehicle()) return;
                    isMutatingRef.current = true;
                    submitLeadMutation.mutate();
                  }}
                  nextLabel={submitLeadMutation.isPending ? <><Loader2 size={16} className="animate-spin" /> Submitting...</> : 'Submit Application & Create Loan'}
                />
                )}
              </div>
              {summaryAside}
              </div>
            </div>
          )}

        </div>
      </div>
      {/* Laptop: Back sits in the floating step footer, so no Exit and no empty space below the card.
          The phone/tablet look has Back in its header and form, so no Exit either. */}
      {!compactLook && (
      <div className="mt-6 flex justify-center lg:hidden">
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 px-5 py-2 rounded-md border border-gray-200 text-sm font-medium text-gray-500 hover:text-gray-900 hover:bg-gray-50 transition-colors">
          <ArrowLeft size={16} /> Exit
        </button>
      </div>
      )}
    </div>
    </CompactLookContext.Provider>
    </PartnerSaveDraftContext.Provider>);
}
