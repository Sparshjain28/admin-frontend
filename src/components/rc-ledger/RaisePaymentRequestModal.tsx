import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation } from '@tanstack/react-query';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  MessageSquare,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import type {
  RcContextCards,
  RcLedgerSummary,
  RcLoanHeader,
  RcPaymentRequestItem,
} from '@/types/rcLedger';
import {
  compressImageIfNeeded,
  computeNameMatchScore,
  formatInrExact,
  formatShortRole,
  getApiBase,
  parseMoneyDraft,
  toIsoDateInput,
} from './rcLedgerFormatters';

interface RaisePaymentRequestModalProps {
  loanHeader: RcLoanHeader;
  contextCards: RcContextCards;
  summary: RcLedgerSummary;
  rawLoan: any;
  openRequests?: RcPaymentRequestItem[];
  initialPurpose?: string;
  onClose: () => void;
  onSuccess: () => void;
}

type PurposeKey =
  | 'LOAN CLOSURE'
  | 'CUSTOMER PAYMENT'
  | 'RTO CHARGES'
  | 'SELLER PAYMENT'
  | 'INSURANCE'
  | 'OTHER';

type OtherSubPurpose = 'PUC' | 'CHALLAN' | 'SOA/BANKING' | 'CUSTOM';
type PaymentModeTab = 'BANK_TRANSFER' | 'UPI_QR' | 'UPI_LINK';

const PURPOSE_PILLS: Array<{ key: PurposeKey; label: string }> = [
  { key: 'LOAN CLOSURE', label: 'Loan closure' },
  { key: 'CUSTOMER PAYMENT', label: 'Customer payment' },
  { key: 'RTO CHARGES', label: 'RTO charges' },
  { key: 'SELLER PAYMENT', label: 'Seller payment' },
  { key: 'INSURANCE', label: 'Insurance' },
  { key: 'OTHER', label: 'Other' },
];

const OTHER_SUB_OPTIONS: Array<{ value: OtherSubPurpose; label: string }> = [
  { value: 'PUC', label: 'PUC' },
  { value: 'CHALLAN', label: 'Challan' },
  { value: 'SOA/BANKING', label: 'SOA / Banking' },
  { value: 'CUSTOM', label: 'Custom purpose' },
];

const PAID_TO_ROLE_OPTIONS = [
  'RTO Agent',
  'Customer',
  'Seller / Dealer',
  'Insurance Company',
  'Service / PUC / Bank',
  'Other',
];

const DEFAULT_PAID_TO_BY_PURPOSE: Record<PurposeKey, string> = {
  'LOAN CLOSURE': 'Existing Financer',
  'CUSTOMER PAYMENT': 'Customer',
  'RTO CHARGES': 'RTO Agent',
  'SELLER PAYMENT': 'Seller / Dealer',
  INSURANCE: 'Insurance Company',
  OTHER: 'Service / PUC / Bank',
};

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

function getBankNameFromIfsc(ifsc: string): string {
  const code = (ifsc || '').slice(0, 4).toUpperCase();
  const map: Record<string, string> = {
    BARB: 'Bank of Baroda',
    SBIN: 'State Bank of India',
    HDFC: 'HDFC Bank',
    ICIC: 'ICICI Bank',
    KKBK: 'Kotak Mahindra Bank',
    PUNB: 'Punjab National Bank',
    UTIB: 'Axis Bank',
    YESB: 'Yes Bank',
    IDFB: 'IDFC First Bank',
    INDB: 'IndusInd Bank',
    CNRB: 'Canara Bank',
    UBIN: 'Union Bank of India',
    IOBA: 'Indian Overseas Bank',
    CBIN: 'Central Bank of India',
    BDBL: 'Bandhan Bank',
    FDRL: 'Federal Bank',
    RBLN: 'RBL Bank',
    IDIB: 'Indian Bank',
    MAHB: 'Bank of Maharashtra',
    PSIB: 'Punjab & Sind Bank',
    UCOB: 'UCO Bank',
  };
  return map[code] || '';
}

/** Best-effort UPI QR payload extractor using Chromium BarcodeDetector when available. */
async function tryDecodeUpiQrImage(
  file: File
): Promise<{ upiId: string; holderName: string } | null> {
  if (!file.type.startsWith('image/')) return null;
  const DetectorCtor = (window as any)?.BarcodeDetector;
  if (!DetectorCtor) return null;
  try {
    const detector = new DetectorCtor({ formats: ['qr_code'] });
    const bitmap = await createImageBitmap(file);
    try {
      const codes = await detector.detect(bitmap);
      const raw = String(codes?.[0]?.rawValue || '');
      if (raw.toLowerCase().startsWith('upi://')) {
        const queryStart = raw.indexOf('?');
        if (queryStart !== -1) {
          const sp = new URLSearchParams(raw.slice(queryStart + 1));
          return {
            upiId: (sp.get('pa') || '').trim(),
            holderName: decodeURIComponent(sp.get('pn') || '').trim(),
          };
        }
      }
    } finally {
      bitmap.close?.();
    }
  } catch {
    // Graceful fallback when BarcodeDetector is unsupported or unreadable
  }
  return null;
}

function resolveInitialPurpose(raw?: string): PurposeKey {
  const upper = String(raw || '').toUpperCase().trim();
  if (!upper || upper.includes('CLOS') || upper === 'FC') return 'LOAN CLOSURE';
  if (upper.includes('CUSTOMER')) return 'CUSTOMER PAYMENT';
  if (upper.includes('RTO')) return 'RTO CHARGES';
  if (upper.includes('SELLER')) return 'SELLER PAYMENT';
  if (upper.includes('INSUR')) return 'INSURANCE';
  if (PURPOSE_PILLS.some((p) => p.key === upper)) return upper as PurposeKey;
  return 'OTHER';
}

/**
 * Interactive RC Ledger modal for raising a payment request against mapped bill credits.
 * Supports Loan Closure (FC) metadata, live bill-limit checks, IFSC verification with name
 * match scoring, QR/Payment-link tabs, and dynamic role-aware approval routing.
 */
export default function RaisePaymentRequestModal({
  loanHeader,
  contextCards,
  summary,
  rawLoan,
  openRequests,
  initialPurpose,
  onClose,
  onSuccess,
}: RaisePaymentRequestModalProps) {
  const { user } = useAuth();

  const [selectedPurpose, setSelectedPurpose] = useState<PurposeKey>(() =>
    resolveInitialPurpose(initialPurpose)
  );
  const [otherSubPurpose, setOtherSubPurpose] = useState<OtherSubPurpose>('PUC');
  const [otherCustomText, setOtherCustomText] = useState('');
  const [paidToRole, setPaidToRole] = useState<string>(
    () => DEFAULT_PAID_TO_BY_PURPOSE[resolveInitialPurpose(initialPurpose)]
  );

  const [existingFinancer, setExistingFinancer] = useState<string>(
    () =>
      String(
        rawLoan?.existing_lender || rawLoan?.old_hpn || rawLoan?.financer || ''
      ).trim()
  );
  const [existingLoanAccount, setExistingLoanAccount] = useState<string>(
    () =>
      String(
        rawLoan?.existing_loan_account ||
          rawLoan?.old_loan_account ||
          rawLoan?.fc_loan_account ||
          ''
      ).trim()
  );
  const [fcValidTill, setFcValidTill] = useState<string>(() =>
    toIsoDateInput(rawLoan?.fc_valid_till)
  );
  const [amount, setAmount] = useState<string>(() => {
    const existingAmt = Number(rawLoan?.existing_loan_amount || 0);
    return existingAmt > 0 ? String(existingAmt) : '';
  });

  const [payeeName, setPayeeName] = useState<string>('');
  const [paymentBy, setPaymentBy] = useState<'FINONEST' | 'SELF'>('FINONEST');
  const [paymentProofs, setPaymentProofs] = useState<File[]>([]);
  const [supportingDocs, setSupportingDocs] = useState<File[]>([]);

  const [paymentMode, setPaymentMode] = useState<PaymentModeTab>('BANK_TRANSFER');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [accountError, setAccountError] = useState('');
  const [ifscError, setIfscError] = useState('');

  const [verifyingBank, setVerifyingBank] = useState(false);
  const [bankVerifiedData, setBankVerifiedData] = useState<any>(null);
  const [bankVerifyError, setBankVerifyError] = useState('');
  const [bankInfoDoc, setBankInfoDoc] = useState<File | null>(null);

  const [qrUpload, setQrUpload] = useState<File | null>(null);
  const [qrPreviewUrl, setQrPreviewUrl] = useState<string | null>(null);
  const [qrUpiId, setQrUpiId] = useState('');
  const [qrHolderName, setQrHolderName] = useState('');
  const [upiLink, setUpiLink] = useState('');
  const [remarks, setRemarks] = useState('');

  // Customer Consent states when bank account name does not match customer name
  const [customerConsentChecked, setCustomerConsentChecked] = useState(false);
  const [customerConsentNote, setCustomerConsentNote] = useState('');
  const [customerConsentRemark, setCustomerConsentRemark] = useState('');
  const [customerConsentDoc, setCustomerConsentDoc] = useState<File | null>(null);

  // WhatsApp Customer Consent state
  const defaultCustomerPhone = useMemo(() => {
    const raw = String(
      contextCards?.customer?.mobileRaw ||
        rawLoan?.mobile ||
        rawLoan?.phone ||
        ''
    ).replace(/\D/g, '').slice(-10);
    return raw;
  }, [contextCards, rawLoan]);

  const [customerConsentPhone, setCustomerConsentPhone] = useState<string>(() => defaultCustomerPhone);

  useEffect(() => {
    if (defaultCustomerPhone && !customerConsentPhone) {
      setCustomerConsentPhone(defaultCustomerPhone);
    }
  }, [defaultCustomerPhone]);

  const [consentSending, setConsentSending] = useState(false);
  const [consentSentData, setConsentSentData] = useState<{
    requestId: number;
    token: string;
    consentUrl: string;
    whatsappUrl: string;
    expiresAt: string;
  } | null>(null);
  const [consentStatus, setConsentStatus] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | null>(null);
  const [consentApprovedAt, setConsentApprovedAt] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showManualNocOption, setShowManualNocOption] = useState(false);

  // Polling hook for WhatsApp Consent Status
  useEffect(() => {
    if (!consentSentData?.token || consentStatus === 'APPROVED' || consentStatus === 'REJECTED') {
      return;
    }

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${getApiBase()}/payout-consent/status/${consentSentData.token}`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
          },
        });
        if (!res.ok) return;
        const json = await res.json();
        if (json.status === 'APPROVED') {
          setConsentStatus('APPROVED');
          setConsentApprovedAt(json.approved_at);
          setCustomerConsentChecked(true);
          toast.success(`WhatsApp consent APPROVED by ${json.customer_name || 'customer'}!`);
          clearInterval(interval);
        } else if (json.status === 'REJECTED') {
          setConsentStatus('REJECTED');
          toast.error('Customer DECLINED the payout consent request.');
          clearInterval(interval);
        } else if (json.status === 'EXPIRED') {
          setConsentStatus('EXPIRED');
          clearInterval(interval);
        }
      } catch {
        // network flicker ignored during polling
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [consentSentData?.token, consentStatus]);

  const handleInitiateWhatsAppConsent = async () => {
    const cleanPhone = customerConsentPhone.replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) {
      toast.error('Please enter a valid 10-digit mobile number for WhatsApp consent.');
      return;
    }
    if (!accountNumber || !ifscCode) {
      toast.error('Bank account number and IFSC must be entered and verified.');
      return;
    }
    if (!parsedAmount || parsedAmount <= 0) {
      toast.error('Please enter a valid requested amount first.');
      return;
    }
    if (!customerConsentNote.trim()) {
      toast.error('Please enter the relationship to customer (e.g. Father, Spouse).');
      return;
    }

    setConsentSending(true);
    try {
      const res = await fetch(`${getApiBase()}/payout-consent/initiate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
        },
        body: JSON.stringify({
          loan_id: loanHeader.loanId,
          customer_name: loanHeader.customerName,
          customer_mobile: cleanPhone,
          alternate_beneficiary_name: verifiedHolderName,
          bank_name: verifiedBankName,
          account_number: accountNumber.trim(),
          ifsc_code: ifscCode.trim().toUpperCase(),
          amount: parsedAmount,
          relationship: customerConsentNote.trim(),
          reason: customerConsentRemark.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to initiate WhatsApp consent.');
        return;
      }

      setConsentSentData({
        requestId: json.consent_request_id,
        token: json.token,
        consentUrl: json.consent_url,
        whatsappUrl: json.whatsapp_url,
        expiresAt: json.expires_at,
      });
      setConsentStatus('PENDING');

      if (json.botbiz_sent) {
        toast.success(`WhatsApp message sent to +91 ${cleanPhone}`);
      } else {
        toast.info('Consent link generated! Opening WhatsApp chat...');
        window.open(json.whatsapp_url, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Error initiating WhatsApp consent');
    } finally {
      setConsentSending(false);
    }
  };

  const handleCopyConsentLink = () => {
    if (!consentSentData?.consentUrl) return;
    navigator.clipboard.writeText(consentSentData.consentUrl);
    setCopiedLink(true);
    toast.success('WhatsApp consent link copied to clipboard!');
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleCheckConsentStatusManually = async () => {
    if (!consentSentData?.token) return;
    try {
      const res = await fetch(`${getApiBase()}/payout-consent/status/${consentSentData.token}`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
        },
      });
      const json = await res.json();
      if (json.status === 'APPROVED') {
        setConsentStatus('APPROVED');
        setConsentApprovedAt(json.approved_at);
        setCustomerConsentChecked(true);
        toast.success('Customer consent is APPROVED!');
      } else if (json.status === 'REJECTED') {
        setConsentStatus('REJECTED');
        toast.error('Customer has declined this consent request.');
      } else if (json.status === 'PENDING') {
        toast.info('Awaiting customer approval on WhatsApp...');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to fetch status');
    }
  };

  // Revoke object URL cleanly when QR file changes or modal closes
  useEffect(() => {
    if (!qrUpload || !qrUpload.type.startsWith('image/')) {
      setQrPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(qrUpload);
    setQrPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [qrUpload]);

  // Sync default Paid to (role) & auto-prefill Payee name when switching purposes
  useEffect(() => {
    setPaidToRole(DEFAULT_PAID_TO_BY_PURPOSE[selectedPurpose]);
    if (selectedPurpose === 'CUSTOMER PAYMENT') {
      if (!payeeName.trim() || payeeName === rawLoan?.rto_agent_name) {
        setPayeeName(loanHeader.customerName || '');
      }
      setPaymentBy('FINONEST');
      setPaymentMode('BANK_TRANSFER');
      setCustomerConsentChecked(false);
      setCustomerConsentNote('');
      setCustomerConsentRemark('');
      setCustomerConsentDoc(null);
    } else if (
      selectedPurpose === 'RTO CHARGES' &&
      (!payeeName.trim() || payeeName === loanHeader.customerName) &&
      rawLoan?.rto_agent_name
    ) {
      setPayeeName(String(rawLoan.rto_agent_name));
    }
  }, [selectedPurpose, loanHeader.customerName, rawLoan?.rto_agent_name]);

  const parsedAmount = useMemo(() => {
    const n = parseFloat(amount);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [amount]);

  const creditsMapped = Math.max(0, Number(summary.creditsMapped || 0));
  const availableOnBill = Math.max(0, Number(summary.availableForNewRequest || 0));
  const availableAfter = availableOnBill - parsedAmount;
  const hasMappedCredit = creditsMapped > 0;
  const maxAllowedPreMap = Number(contextCards.vehicleAndLoan.loanAmount || Infinity);
  const exceedsLimit = hasMappedCredit
    ? parsedAmount > availableOnBill + 0.009
    : parsedAmount > maxAllowedPreMap + 0.009;

  const expectedBeneficiaryName = useMemo(() => {
    if (selectedPurpose === 'LOAN CLOSURE') {
      return existingFinancer.trim();
    }
    return payeeName.trim();
  }, [selectedPurpose, existingFinancer, payeeName]);

  const resolvedPurposeString = useMemo(() => {
    if (selectedPurpose !== 'OTHER') return selectedPurpose;
    if (otherSubPurpose === 'CUSTOM') {
      return otherCustomText.trim() ? otherCustomText.trim().toUpperCase() : 'OTHER';
    }
    return otherSubPurpose;
  }, [selectedPurpose, otherSubPurpose, otherCustomText]);

  const verifiedHolderName = useMemo(() => {
    if (!bankVerifiedData) return '';
    return String(
      bankVerifiedData.full_name ||
        bankVerifiedData.name ||
        bankVerifiedData.account_holder_name ||
        bankVerifiedData.data?.full_name ||
        ''
    ).trim();
  }, [bankVerifiedData]);

  const verifiedBankName = useMemo(() => {
    const fromApi = String(
      bankVerifiedData?.bank_name ||
        bankVerifiedData?.ifsc_details?.bank_name ||
        bankVerifiedData?.data?.bank_name ||
        bankVerifiedData?.data?.ifsc_details?.bank_name ||
        ''
    ).trim();
    if (fromApi) return fromApi;
    return getBankNameFromIfsc(ifscCode);
  }, [bankVerifiedData, ifscCode]);

  const verifiedMatchScore = useMemo(() => {
    if (!bankVerifiedData || !verifiedHolderName) return null;
    const rawScore = bankVerifiedData.name_match_score ?? bankVerifiedData.match_score;
    if (rawScore !== undefined && rawScore !== null && Number.isFinite(Number(rawScore))) {
      return Math.round(Number(rawScore));
    }
    return computeNameMatchScore(expectedBeneficiaryName, verifiedHolderName);
  }, [bankVerifiedData, verifiedHolderName, expectedBeneficiaryName]);

  const isCustomerPayment = selectedPurpose === 'CUSTOMER PAYMENT';
  const isNameMatch = verifiedMatchScore !== null && verifiedMatchScore >= 85;
  const isNameMismatch = verifiedMatchScore !== null && verifiedMatchScore < 85;

  const roleLower = String(user?.role || '').toLowerCase();
  const shortRole = formatShortRole(user?.role) || 'DSA';
  const isSalesManager =
    roleLower === 'sales_manager' || roleLower === 'senior_manager';
  const isDirectToAccountantRole =
    isSalesManager ||
    roleLower.includes('admin') ||
    roleLower.includes('account');
  const smSkipsApproval = [
    'sales_manager',
    'senior_manager',
    'branch_manager',
    'accountant',
    'admin',
    'super_admin',
  ].includes(roleLower);
  const smDisplayName =
    contextCards.team.salesManagerName && contextCards.team.salesManagerName !== '-'
      ? contextCards.team.salesManagerName
      : 'Sales Manager';
  const smInitiatorFullName = String(
    (user as any)?.full_name || user?.name || smDisplayName
  ).trim();
  const openRequestCodes = useMemo(
    () => (openRequests || []).filter((r) => r.isOpen).map((r) => r.requestCode),
    [openRequests]
  );
  const qrMatchScore = useMemo(() => {
    if (!qrHolderName.trim()) return null;
    return computeNameMatchScore(expectedBeneficiaryName, qrHolderName.trim());
  }, [expectedBeneficiaryName, qrHolderName]);

  const submitMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.append('loan_id', String(loanHeader.loanId));
      if (loanHeader.billNumber) {
        formData.append('bill_number', loanHeader.billNumber);
      }
      formData.append('amount', parsedAmount.toFixed(2).replace(/\.00$/, ''));
      formData.append('purpose', resolvedPurposeString);
      formData.append('payment_mode', paymentMode);
      formData.append(
        'payment_by',
        selectedPurpose === 'LOAN CLOSURE' || isCustomerPayment ? 'FINONEST' : paymentBy
      );
      if (selectedPurpose !== 'LOAN CLOSURE' && paidToRole.trim()) {
        formData.append('paid_to_role', paidToRole.trim());
      }

      const finalPayee = (expectedBeneficiaryName || verifiedHolderName || qrHolderName || '').trim();
      if (finalPayee) {
        formData.append('payee_name', finalPayee);
      }

      if (paymentMode === 'BANK_TRANSFER') {
        formData.append('account_number', accountNumber.trim());
        formData.append('ifsc_code', ifscCode.trim().toUpperCase());
        if (!bankVerifiedData && bankInfoDoc) {
          formData.append('bank_info_doc', bankInfoDoc);
        }
      } else {
        formData.append('account_number', '');
        formData.append('ifsc_code', '');
      }

      if (paymentMode === 'UPI_QR' && qrUpload) {
        formData.append('qr_upload', qrUpload);
        if (qrUpiId.trim()) {
          formData.append('upi_link', qrUpiId.trim());
        }
        if (qrHolderName.trim()) {
          formData.append('qr_payee_name', qrHolderName.trim());
        }
      }
      if (paymentMode === 'UPI_LINK' && upiLink.trim()) {
        formData.append('upi_link', upiLink.trim());
      }

      if (selectedPurpose === 'LOAN CLOSURE') {
        formData.append('existing_financer', existingFinancer.trim());
        formData.append('existing_loan_account', existingLoanAccount.trim());
        formData.append('fc_valid_till', fcValidTill);
        formData.append('fc_amount', parsedAmount.toFixed(2).replace(/\.00$/, ''));
      }

      let finalRemarks = remarks.trim();
      if (isCustomerPayment && isNameMismatch && customerConsentChecked) {
        formData.append('customer_consent_confirmed', 'true');
        formData.append('customer_consent_note', customerConsentNote.trim());
        formData.append('customer_consent_remark', customerConsentRemark.trim());
        if (consentSentData?.requestId) {
          formData.append('consent_request_id', String(consentSentData.requestId));
          formData.append('consent_approval_channel', 'WHATSAPP');
          if (customerConsentPhone) {
            formData.append('consent_verified_mobile', customerConsentPhone.trim());
          }
        }
        if (verifiedBankName) {
          formData.append('bank_name', verifiedBankName);
        }
        const waApprovalNotice = consentStatus === 'APPROVED' ? ` · WhatsApp Consent: Approved (+91 ${customerConsentPhone})` : '';
        const consentStamp = `[Customer Consent: Alternate payout to ${verifiedHolderName} at ${verifiedBankName || 'Bank'} (${customerConsentNote.trim()})${waApprovalNotice} · Consent Remark: ${customerConsentRemark.trim()}]`;
        finalRemarks = finalRemarks ? `${finalRemarks} · ${consentStamp}` : consentStamp;
      }

      if (finalRemarks) {
        formData.append('remarks', finalRemarks);
      }

      supportingDocs.forEach((doc) => {
        formData.append('documents', doc);
      });
      if (customerConsentDoc) {
        formData.append('documents', customerConsentDoc);
      }
      if (selectedPurpose !== 'LOAN CLOSURE' && paymentBy === 'SELF') {
        paymentProofs.forEach((proof) => {
          formData.append('payment_proofs', proof);
        });
      }

      const res = await fetch(`${getApiBase()}/accountant/payments/request`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${localStorage.getItem('auth_token') || ''}`,
        },
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || json.message || 'Failed to submit payment request');
      }
      return json;
    },
    onSuccess: (resData: any) => {
      toast.success(resData?.message || 'Payment request submitted for approval');
      onSuccess();
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Could not submit payment request');
    },
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitMutation.isPending) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitMutation.isPending]);

  const validateBankFields = (): boolean => {
    let valid = true;
    const cleanedAc = accountNumber.replace(/\s+/g, '');
    if (!/^\d{9,18}$/.test(cleanedAc)) {
      setAccountError('Enter a valid 9–18 digit account number');
      valid = false;
    } else {
      setAccountError('');
    }
    const cleanedIfsc = ifscCode.trim().toUpperCase();
    if (!IFSC_REGEX.test(cleanedIfsc)) {
      setIfscError('Enter a valid 11-character IFSC (e.g. KKBK0000981)');
      valid = false;
    } else {
      setIfscError('');
    }
    return valid;
  };

  const handleVerifyBank = async () => {
    if (!validateBankFields()) return;
    setVerifyingBank(true);
    setBankVerifyError('');
    try {
      const res = await fetch(`${getApiBase()}/kyc/verify-bank`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('auth_token') || ''}`,
        },
        body: JSON.stringify({
          id_number: accountNumber.trim(),
          ifsc: ifscCode.trim().toUpperCase(),
          loan_id: loanHeader.loanId,
          payee_name: expectedBeneficiaryName || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        setBankVerifiedData(json.data);
      } else if (res.ok && (json.full_name || json.name || json.account_holder_name)) {
        setBankVerifiedData(json);
      } else {
        setBankVerifiedData(null);
        setBankVerifyError(json.error || 'Bank verification failed or account not found');
      }
    } catch (err: any) {
      setBankVerifiedData(null);
      setBankVerifyError(err?.message || 'Network error while verifying bank account');
    } finally {
      setVerifyingBank(false);
    }
  };

  const handleAddSupportingFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const processed = await Promise.all(
      Array.from(fileList).map((file) => compressImageIfNeeded(file))
    );
    setSupportingDocs((prev) => [...prev, ...processed]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!loanHeader.billNumber) {
      toast.error('Payment request can only be raised after Bill Mapping has been completed by the Accountant.');
      return;
    }
    if (parsedAmount <= 0) {
      toast.error('Please enter a valid request amount.');
      return;
    }
    if (exceedsLimit) {
      toast.error(
        hasMappedCredit
          ? `Request exceeds available bill limit (${formatInrExact(availableOnBill)}).`
          : 'Request amount exceeds sanctioned loan amount.'
      );
      return;
    }
    if (selectedPurpose === 'LOAN CLOSURE') {
      if (!existingFinancer.trim()) {
        toast.error('Please enter the existing financer name.');
        return;
      }
      if (!fcValidTill) {
        toast.error('Please select the FC letter valid till date.');
        return;
      }
      if (!existingLoanAccount.trim()) {
        toast.error('Please enter the loan A/c number with existing financer.');
        return;
      }
    } else if (!payeeName.trim()) {
      toast.error('Please enter the payee / beneficiary name.');
      return;
    }

    if (selectedPurpose === 'LOAN CLOSURE' && supportingDocs.length === 0) {
      toast.error('Please attach at least one supporting document (FC letter / NOC).');
      return;
    }

    if (!remarks.trim()) {
      toast.error('Please enter a remark before submitting.');
      return;
    }

    if (isCustomerPayment) {
      if (!bankVerifiedData || !verifiedHolderName) {
        toast.error('Please click "Verify" on IFSC to verify the account holder name before submitting.');
        return;
      }
      if (isNameMismatch) {
        if (!customerConsentChecked) {
          toast.error('Customer consent must be confirmed because the bank account holder name does not match the customer name.');
          return;
        }
        if (!customerConsentNote.trim()) {
          toast.error('Please enter the customer relationship for the alternate beneficiary account.');
          return;
        }
        if (!customerConsentRemark.trim()) {
          toast.error('Please enter the customer consent remarks.');
          return;
        }
      }
    }

    if (paymentMode === 'BANK_TRANSFER') {
      if (!validateBankFields()) return;
    } else if (paymentMode === 'UPI_QR' && !qrUpload) {
      toast.error('Please upload the payment QR image.');
      return;
    } else if (paymentMode === 'UPI_LINK' && !upiLink.trim()) {
      toast.error('Please enter the payment link / UPI link.');
      return;
    }

    submitMutation.mutate();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4"
      onClick={() => !submitMutation.isPending && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="raise-payment-modal-title"
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2
              id="raise-payment-modal-title"
              className="text-base font-bold text-slate-900 leading-tight"
            >
              Raise payment request
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Loan #{loanHeader.loanId}
              {loanHeader.billNumber ? ` · Bill ${loanHeader.billNumber}` : ''}
              {isSalesManager
                ? ' · raised by you (Sales Manager)'
                : isDirectToAccountantRole
                ? ` · raised by you (${shortRole})`
                : loanHeader.customerName
                ? ` · ${loanHeader.customerName}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => !submitMutation.isPending && onClose()}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form id="rc-raise-payment-form" onSubmit={handleSubmit} className="overflow-y-auto px-5 py-3 space-y-3">
          {/* Purpose Pills */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-2">
              Purpose
            </label>
            <div className="flex flex-wrap gap-2">
              {PURPOSE_PILLS.map((pill) => {
                const active = selectedPurpose === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setSelectedPurpose(pill.key)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors border ${
                      active
                        ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:border-teal-500 hover:text-teal-800'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {selectedPurpose === 'OTHER' && (
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={otherSubPurpose}
                  onChange={(e) => setOtherSubPurpose(e.target.value as OtherSubPurpose)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {OTHER_SUB_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {otherSubPurpose === 'CUSTOM' && (
                  <input
                    type="text"
                    value={otherCustomText}
                    onChange={(e) => setOtherCustomText(e.target.value)}
                    placeholder="Specify payment purpose"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                )}
              </div>
            )}
          </div>

          {/* Live Bill Limit Breakdown Box */}
          <div className="rounded-xl bg-indigo-50/60 border border-indigo-100 px-4 py-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">Available on bill</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatInrExact(availableOnBill)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">This request</span>
              <span className="font-semibold text-blue-600 tabular-nums">
                - {formatInrExact(parsedAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs pt-0.5">
              <span className="text-slate-600">Available after</span>
              <span
                className={`font-bold tabular-nums ${
                  hasMappedCredit
                    ? availableAfter >= 0
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                    : 'text-slate-800'
                }`}
              >
                {formatInrExact(availableAfter)}
              </span>
            </div>
          </div>

          {/* Dynamic Purpose Fields */}
          {selectedPurpose === 'LOAN CLOSURE' ? (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Existing financer
                </label>
                <input
                  type="text"
                  value={existingFinancer}
                  onChange={(e) => setExistingFinancer(e.target.value)}
                  placeholder="e.g. KOTAK MAHINDRA PRIME LIMITED"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 py-2 text-xs font-medium text-slate-900 uppercase focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Auto-filled from RC hypothecation / CIBIL — must match the FC letter
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Foreclosure amount <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-600">
                      ₹
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={amount}
                      onChange={(e) => {
                        const draft = parseMoneyDraft(e.target.value);
                        if (draft !== null) setAmount(draft);
                      }}
                      placeholder="140000.00"
                      className="w-full rounded-xl border-2 border-teal-600 bg-white pl-7 pr-3 py-2 text-xs font-semibold text-slate-900 tabular-nums focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    FC letter valid till <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="date"
                    value={fcValidTill}
                    onChange={(e) => setFcValidTill(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Loan a/c with existing financer <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={existingLoanAccount}
                  onChange={(e) => setExistingLoanAccount(e.target.value.toUpperCase())}
                  placeholder="e.g. KMPL-AUTO-0098-7721"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Amount <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-600">
                      ₹
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={amount}
                      onChange={(e) => {
                        const draft = parseMoneyDraft(e.target.value);
                        if (draft !== null) setAmount(draft);
                      }}
                      placeholder="12500.00"
                      className="w-full rounded-xl border-2 border-teal-600 bg-white pl-7 pr-3 py-2 text-xs font-semibold text-slate-900 tabular-nums focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Paid to (role) <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={paidToRole}
                    onChange={(e) => setPaidToRole(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    {PAID_TO_ROLE_OPTIONS.map((roleOpt) => (
                      <option key={roleOpt} value={roleOpt}>
                        {roleOpt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Payee name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={payeeName}
                  onChange={(e) => setPayeeName(e.target.value)}
                  placeholder="e.g. Rajesh RTO Consultants / Customer Name"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              {/* Payment by */}
              {isCustomerPayment ? (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs">
                  <span className="font-semibold text-slate-700">Payment by</span>
                  <span className="inline-flex items-center gap-1 font-bold text-teal-800 bg-teal-50 px-2.5 py-0.5 rounded-md border border-teal-200 text-[11px]">
                    Finonest (Direct Payout to Customer)
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
                  <span className="text-xs font-semibold text-slate-700">Payment by</span>
                  <div className="inline-flex rounded-lg bg-white border border-slate-200 p-0.5 text-[11px]">
                    {(
                      [
                        { value: 'FINONEST', label: 'Finonest' },
                        { value: 'SELF', label: 'Self (Reimbursement)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setPaymentBy(opt.value)}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                          paymentBy === opt.value
                            ? 'bg-teal-700 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {paymentBy === 'SELF' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                    Self payment proof (receipt / screenshot)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {paymentProofs.map((f, idx) => (
                      <div
                        key={`${f.name}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="max-w-[140px] truncate font-medium text-slate-800">
                          {f.name}
                        </span>
                        <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Uploaded
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentProofs((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 hover:border-teal-500 px-3 py-1.5 text-xs font-medium text-teal-700 cursor-pointer bg-white">
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add proof</span>
                      <input
                        type="file"
                        multiple
                        accept=".pdf,.jpg,.jpeg,.png"
                        className="hidden"
                        onChange={async (e) => {
                          if (!e.target.files?.length) return;
                          const processed = await Promise.all(
                            Array.from(e.target.files).map((f) => compressImageIfNeeded(f))
                          );
                          setPaymentProofs((prev) => [...prev, ...processed]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Supporting Documents */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1.5">
              Supporting documents{' '}
              {selectedPurpose === 'LOAN CLOSURE' ? (
                <span className="text-rose-600">*</span>
              ) : (
                <span className="text-slate-400 font-normal">(optional)</span>
              )}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {supportingDocs.map((doc, idx) => (
                <div
                  key={`${doc.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs max-w-full"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="max-w-[165px] truncate font-medium text-slate-800">
                    {doc.name}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 shrink-0">
                    Uploaded
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSupportingDocs((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-slate-400 hover:text-rose-600 shrink-0"
                    aria-label={`Remove ${doc.name}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              <label className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 hover:border-teal-600 bg-slate-50/60 hover:bg-teal-50/40 px-3 py-1.5 text-xs font-medium text-teal-700 cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {supportingDocs.length === 0
                    ? selectedPurpose === 'LOAN CLOSURE'
                      ? 'Upload FC letter / NOC (PDF, JPG, PNG)'
                      : 'Upload document / invoice (PDF, JPG, PNG, optional)'
                    : 'Add file'}
                </span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                  className="hidden"
                  onChange={async (e) => {
                    await handleAddSupportingFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {/* Payment Mode Segmented Tabs */}
          <div>
            {isCustomerPayment ? (
              <div className="flex items-center justify-between pb-1 text-xs">
                <span className="font-semibold text-slate-800">
                  Beneficiary Bank Account Details
                </span>
                <span className="text-[11px] font-medium text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                  Bank Transfer Only (Direct Customer A/c)
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-3 rounded-xl bg-slate-100 p-1 gap-1">
                {(
                  [
                    { id: 'BANK_TRANSFER', label: 'Bank A/c' },
                    { id: 'UPI_QR', label: 'QR upload' },
                    { id: 'UPI_LINK', label: 'Payment link' },
                  ] as const
                ).map((tab) => {
                  const active = paymentMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPaymentMode(tab.id)}
                      className={`py-1.5 px-2 rounded-lg text-xs transition-all ${
                        active
                          ? 'bg-teal-700 text-white font-semibold shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 font-medium'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Tab 1: Bank A/c */}
            {paymentMode === 'BANK_TRANSFER' && (
              <div className="mt-3 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      Account number <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={accountNumber}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, '').slice(0, 18);
                        setAccountNumber(clean);
                        setAccountError('');
                        setBankVerifiedData(null);
                        setBankVerifyError('');
                        setCustomerConsentChecked(false);
                        setCustomerConsentNote('');
                        setCustomerConsentDoc(null);
                      }}
                      placeholder="0981234567"
                      className={`w-full rounded-xl border ${
                        bankVerifiedData ? 'border-emerald-400 bg-emerald-50/20' : 'border-slate-300'
                      } px-3.5 py-2 text-xs font-medium text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors`}
                    />
                    {accountError && (
                      <p className="text-[11px] text-rose-600 mt-1">{accountError}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      IFSC <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        value={ifscCode}
                        onChange={(e) => {
                          const clean = e.target.value
                            .toUpperCase()
                            .replace(/[^A-Z0-9]/g, '')
                            .slice(0, 11);
                          setIfscCode(clean);
                          setIfscError('');
                          setBankVerifiedData(null);
                          setBankVerifyError('');
                          setCustomerConsentChecked(false);
                          setCustomerConsentNote('');
                          setCustomerConsentDoc(null);
                        }}
                        placeholder="KKBK0000981"
                        className={`w-full rounded-xl border ${
                          bankVerifiedData ? 'border-emerald-400 bg-emerald-50/20' : 'border-slate-300'
                        } pl-3.5 pr-24 py-2 text-xs font-medium text-slate-900 uppercase focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors`}
                      />
                      {bankVerifiedData ? (
                        <button
                          type="button"
                          onClick={handleVerifyBank}
                          disabled={verifyingBank}
                          title="Bank details verified. Click to re-verify if needed."
                          className="absolute right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-300 text-xs font-bold transition-colors shadow-2xs"
                        >
                          {verifyingBank ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          )}
                          <span>Verified</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleVerifyBank}
                          disabled={verifyingBank}
                          className="absolute right-2 px-2.5 py-1 text-xs font-semibold text-teal-700 hover:text-teal-900 hover:bg-teal-50 rounded-md transition-colors disabled:opacity-50"
                        >
                          {verifyingBank ? (
                            <span className="inline-flex items-center gap-1">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>Verifying…</span>
                            </span>
                          ) : (
                            'Verify'
                          )}
                        </button>
                      )}
                    </div>
                    {ifscError && (
                      <p className="text-[11px] text-rose-600 mt-1">{ifscError}</p>
                    )}
                    {bankVerifiedData && (verifiedBankName || getBankNameFromIfsc(ifscCode)) && (
                      <div className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1.5 mt-1">
                        <Building2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Bank: {verifiedBankName || getBankNameFromIfsc(ifscCode)}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bank Verification Outcome */}
                {bankVerifiedData && verifiedHolderName && (
                  <>
                    {/* For CUSTOMER PAYMENT: Check name match vs customer name. If mismatch, require Customer Consent */}
                    {isCustomerPayment ? (
                      isNameMatch ? (
                        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                              <span className="truncate">Name at bank: {verifiedHolderName}</span>
                            </div>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              Bank: <strong className="text-slate-800">{verifiedBankName || getBankNameFromIfsc(ifscCode) || 'Verified Bank'}</strong>
                              {' · '}
                              Match vs customer name ({expectedBeneficiaryName}):{' '}
                              <span className="font-semibold text-emerald-700">Matched</span>
                              {' · Account verified'}
                            </p>
                          </div>
                          <span className="text-xs font-semibold text-emerald-700 bg-emerald-100/60 px-2 py-0.5 rounded border border-emerald-300 shrink-0">
                            Verified ✓
                          </span>
                        </div>
                      ) : (
                        /* Case B: Name Mismatch (<85%) -> Mandatory Customer Consent exclusively for Customer payment */
                        <div className="rounded-xl bg-amber-50/60 border border-amber-200 p-2.5 space-y-2">
                          {/* Header & Bank Summary */}
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                                <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>Beneficiary Name Mismatch</span>
                              </div>
                              <span className="text-[10px] text-amber-800 font-medium">
                                Customer authorization required
                              </span>
                            </div>

                            <div className="mt-0.5 text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span>
                                Bank: <strong className="text-slate-800">{verifiedBankName || getBankNameFromIfsc(ifscCode) || 'Bank'}</strong>
                              </span>
                              <span className="text-slate-300">·</span>
                              <span>
                                Name at bank: <strong className="text-slate-800">{verifiedHolderName}</strong>
                              </span>
                              <span className="text-slate-300">·</span>
                              <span>
                                Customer: <strong className="text-slate-800">{expectedBeneficiaryName}</strong>
                              </span>
                            </div>
                          </div>

                          {/* Customer Phone & Relationship inputs (Roomy, full width for 10-digit number) */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                                Customer WhatsApp Mobile <span className="text-rose-600">*</span>
                              </label>
                              <div className="relative flex items-center">
                                <span className="absolute left-2.5 text-xs font-semibold text-slate-500 select-none">
                                  +91
                                </span>
                                <input
                                  type="tel"
                                  maxLength={10}
                                  value={customerConsentPhone}
                                  onChange={(e) => setCustomerConsentPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                                  placeholder="9876543210"
                                  className="w-full pl-9 pr-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold tracking-wider text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-500 bg-white"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                                Relationship to Customer <span className="text-rose-600">*</span>
                              </label>
                              <input
                                type="text"
                                value={customerConsentNote}
                                onChange={(e) => setCustomerConsentNote(e.target.value)}
                                placeholder="e.g. Father, Spouse, Friend"
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-500 bg-white"
                              />
                            </div>
                          </div>

                          {/* Action Button / Trigger for WhatsApp (or Live Status if sent) */}
                          {!consentSentData ? (
                            <button
                              type="button"
                              disabled={consentSending || !customerConsentPhone || customerConsentPhone.length !== 10}
                              onClick={handleInitiateWhatsAppConsent}
                              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-medium shadow-2xs transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {consentSending ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <MessageSquare className="w-3.5 h-3.5" />
                              )}
                              <span>{consentSending ? 'Sending Consent Link...' : 'Send WhatsApp Consent Link'}</span>
                            </button>
                          ) : (
                            <div>
                              {consentStatus === 'APPROVED' ? (
                                <div className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                                  <div className="flex items-center gap-1.5">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                    <span>
                                      Consent approved on WhatsApp by <strong>{loanHeader.customerName || expectedBeneficiaryName}</strong> (+91 {customerConsentPhone})
                                      {consentApprovedAt && (
                                        <span className="text-emerald-700 font-normal"> · {new Date(consentApprovedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                      )}
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-emerald-700 font-bold bg-emerald-100/70 px-1.5 py-0.5 rounded shrink-0">
                                    Verified ✓
                                  </span>
                                </div>
                              ) : consentStatus === 'REJECTED' ? (
                                <div className="flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                                  <X className="w-4 h-4 text-rose-600 shrink-0" />
                                  <span>Customer declined this payout authorization on WhatsApp.</span>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center justify-between gap-1.5 py-1.5 px-2.5 rounded-lg bg-amber-100/70 border border-amber-200 text-xs text-amber-900">
                                  <div className="flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                                    <span>Sent to +91 {customerConsentPhone} · Awaiting tap...</span>
                                  </div>
                                  <div className="flex items-center gap-2 text-[11px]">
                                    <a
                                      href={consentSentData.whatsappUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-emerald-700 hover:text-emerald-900 font-medium inline-flex items-center gap-1"
                                    >
                                      <ExternalLink className="w-3 h-3" /> Chat
                                    </a>
                                    <span className="text-amber-400">·</span>
                                    <button
                                      type="button"
                                      onClick={handleCopyConsentLink}
                                      className="text-slate-700 hover:text-slate-900 font-medium inline-flex items-center gap-1"
                                    >
                                      {copiedLink ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                      <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                                    </button>
                                    <span className="text-amber-400">·</span>
                                    <button
                                      type="button"
                                      onClick={handleCheckConsentStatusManually}
                                      className="text-teal-700 hover:text-teal-900 font-medium inline-flex items-center gap-1"
                                    >
                                      <RefreshCw className="w-3 h-3" /> Refresh
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Consent Reason (Compact Single-Line Input) */}
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                              Consent Reason <span className="text-rose-600">*</span>
                            </label>
                            <input
                              type="text"
                              value={customerConsentRemark}
                              onChange={(e) => setCustomerConsentRemark(e.target.value)}
                              placeholder="e.g. Customer requested payout to father's account"
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-500 bg-white"
                            />
                          </div>

                          {/* Fallback Manual Consent / NOC Option */}
                          <div className="flex items-center justify-between text-[11px] text-slate-600 pt-0.5">
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={customerConsentChecked}
                                onChange={(e) => setCustomerConsentChecked(e.target.checked)}
                                className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                              />
                              <span>
                                {consentStatus === 'APPROVED'
                                  ? 'Consent confirmed via WhatsApp'
                                  : 'Manual fallback: Customer gave verbal / offline consent'}
                              </span>
                            </label>

                            <label className="text-teal-700 hover:underline cursor-pointer inline-flex items-center gap-1 font-medium">
                              <Upload className="w-3 h-3" />
                              <span className="max-w-[120px] truncate">
                                {customerConsentDoc ? customerConsentDoc.name : 'Upload NOC proof'}
                              </span>
                              <input
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png"
                                className="hidden"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  setCustomerConsentDoc(await compressImageIfNeeded(f));
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      )
                    ) : (
                      /* For ALL OTHER PURPOSES (RTO charges, Seller payment, Loan closure, Insurance, Other): No customer consent needed */
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                            <span className="truncate">Name at bank: {verifiedHolderName}</span>
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            Bank: <strong className="text-slate-800">{verifiedBankName || getBankNameFromIfsc(ifscCode) || 'Verified Bank'}</strong>
                            {' · Account verified ✓'}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-emerald-700 bg-emerald-100/60 px-2 py-0.5 rounded border border-emerald-300 shrink-0">
                          Verified ✓
                        </span>
                      </div>
                    )}
                  </>
                )}

                {/* Verification Error + Optional Bank Proof Fallback */}
                {bankVerifyError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 space-y-2">
                    <div className="flex items-start gap-2 text-xs text-rose-800">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>{bankVerifyError}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-rose-700">
                        Optional: attach cancelled cheque / bank passbook proof
                      </span>
                      <label className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-800 cursor-pointer hover:bg-rose-50">
                        <Upload className="w-3 h-3" />
                        <span>{bankInfoDoc ? bankInfoDoc.name : 'Upload proof'}</span>
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            setBankInfoDoc(await compressImageIfNeeded(f));
                          }}
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: QR upload */}
            {paymentMode === 'UPI_QR' && (
              <div className="mt-3 space-y-2.5">
                {qrUpload ? (
                  <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                          {qrPreviewUrl ? (
                            <img
                              src={qrPreviewUrl}
                              alt="Uploaded QR code"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <QrCode className="w-5 h-5 text-teal-700" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {qrUpload.name}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {qrUpiId.trim() ? `UPI ID ${qrUpiId.trim()}` : 'QR file attached'}
                            {qrHolderName.trim() ? ` · ${qrHolderName.trim().toUpperCase()}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold text-emerald-700">
                          Verified
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setQrUpload(null);
                            setQrUpiId('');
                            setQrHolderName('');
                          }}
                          className="text-slate-400 hover:text-rose-600"
                          aria-label="Remove QR file"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                      <input
                        type="text"
                        value={qrUpiId}
                        onChange={(e) => setQrUpiId(e.target.value)}
                        placeholder="UPI ID (e.g. name@okaxis)"
                        className="rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-1.5 text-[11px] text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                      <input
                        type="text"
                        value={qrHolderName}
                        onChange={(e) => setQrHolderName(e.target.value)}
                        placeholder="Registered QR payee name"
                        className="rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-1.5 text-[11px] text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                    </div>
                  </div>
                ) : (
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 hover:border-teal-500 bg-slate-50/70 px-3.5 py-3 cursor-pointer transition-colors">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <QrCode className="w-4 h-4 text-teal-700 shrink-0" />
                      <span className="text-xs font-medium text-slate-700 truncate">
                        Click to upload UPI QR code image / PDF *
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-teal-700 shrink-0">Browse</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const decoded = await tryDecodeUpiQrImage(f);
                        const compressed = await compressImageIfNeeded(f);
                        setQrUpload(compressed);
                        if (decoded) {
                          if (decoded.upiId) setQrUpiId(decoded.upiId);
                          if (decoded.holderName) setQrHolderName(decoded.holderName);
                        }
                      }}
                    />
                  </label>
                )}
              </div>
            )}

            {/* Tab 3: Payment link */}
            {paymentMode === 'UPI_LINK' && (
              <div className="mt-3">
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Payment link / UPI ID <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={upiLink}
                  onChange={(e) => setUpiLink(e.target.value)}
                  placeholder="https://rzp.io/i/... or payee@bank"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            )}
          </div>

          {/* Remark */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
              Remark <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Customer payment requested for loan disbursement"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-500 bg-white"
            />
          </div>

          {/* Approval Route Box */}
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 space-y-1">
            <p className="text-[11px] font-semibold text-slate-700">Approval route</p>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 font-semibold text-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                You ({shortRole})
              </span>
              <ChevronRight className="w-3 h-3 text-slate-400" />
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium ${
                  smSkipsApproval
                    ? 'bg-slate-100 border-slate-200 text-slate-500'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    smSkipsApproval ? 'bg-slate-400' : 'bg-slate-400'
                  }`}
                />
                {smSkipsApproval ? 'L1 auto-skipped' : `SM · ${smDisplayName}`}
              </span>
              <ChevronRight className="w-3 h-3 text-slate-400" />
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2 py-0.5 font-medium text-slate-700">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                Accountant
              </span>
              <ChevronRight className="w-3 h-3 text-slate-400" />
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2 py-0.5 font-medium text-slate-700">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                Admin + Tally
              </span>
            </div>
            {!smSkipsApproval && (
              <p className="text-[11px] text-slate-500">
                SLA: SM 4 h · Accountant 1 working day · Admin 1 working day
              </p>
            )}
          </div>
        </form>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-100 bg-white flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={submitMutation.isPending}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="rc-raise-payment-form"
            disabled={
              submitMutation.isPending ||
              exceedsLimit ||
              !remarks.trim() ||
              (isCustomerPayment &&
                isNameMismatch &&
                (!customerConsentChecked ||
                  !customerConsentNote.trim() ||
                  !customerConsentRemark.trim()))
            }
            title={
              !remarks.trim()
                ? 'Remark is mandatory'
                : isCustomerPayment && isNameMismatch && !customerConsentChecked
                ? 'Customer consent confirmation is required for alternate beneficiary'
                : isCustomerPayment && isNameMismatch && !customerConsentRemark.trim()
                ? 'Customer consent remark is required'
                : undefined
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            <span>
              {isDirectToAccountantRole ? 'Submit to Accountant' : 'Submit for approval'}
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
