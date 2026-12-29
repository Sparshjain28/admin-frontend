import { useState, useMemo } from 'react';
import {
  FileText,
  GitCompareArrows,
  Loader2,
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  Copy,
  Check,
  Building2,
  Calendar,
  User,
  ShieldCheck,
  CreditCard,
  X,
  ExternalLink,
  Landmark,
  QrCode,
  Smartphone,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useQueryClient } from '@tanstack/react-query';
import type {
  RcLedgerDocument,
  RcMappingHistoryItem,
  RcPaymentRequestItem,
  RcPipelineStage,
} from '../../types/rcLedger';
import {
  formatDayMonthTime,
  formatInrExact,
} from './rcLedgerFormatters';

interface RcPaymentRequestsSectionProps {
  requests: RcPaymentRequestItem[];
  mappingHistory: RcMappingHistoryItem[];
  currentUserRole?: string | null;
  actioningRequestId?: number | null;
  onViewDocument: (doc: RcLedgerDocument) => void;
  onSmAction?: (requestId: number, action: 'approve' | 'reject', remark: string) => void;
}

function getPurposeBadgeClasses(tag: string): string {
  const t = (tag || '').toUpperCase();
  if (t.includes('CHALLAN')) {
    return 'bg-amber-50 text-amber-800 border-amber-300';
  }
  if (t.includes('INSURANCE')) {
    return 'bg-indigo-50 text-indigo-800 border-indigo-300';
  }
  if (t.includes('RTO')) {
    return 'bg-sky-50 text-sky-800 border-sky-300';
  }
  if (t.includes('SELLER')) {
    return 'bg-emerald-50 text-emerald-800 border-emerald-300';
  }
  if (t.includes('CUSTOMER')) {
    return 'bg-teal-50 text-teal-800 border-teal-300';
  }
  return 'bg-blue-50 text-blue-700 border-blue-200';
}

function getStatusBadgeClasses(label: string): string {
  const l = (label || '').toLowerCase();
  if (l.includes('paid')) {
    return 'bg-emerald-50 text-emerald-800 border-emerald-300';
  }
  if (l.includes('accountant')) {
    return 'bg-teal-50 text-teal-800 border-teal-300';
  }
  if (l.includes('sales') || l.includes('sm')) {
    return 'bg-sky-50 text-sky-800 border-sky-300';
  }
  if (l.includes('awaiting') || l.includes('payout') || l.includes('admin')) {
    return 'bg-cyan-50 text-cyan-800 border-cyan-300';
  }
  if (l.includes('reject')) {
    return 'bg-rose-50 text-rose-800 border-rose-300';
  }
  return 'bg-slate-100 text-slate-700 border-slate-300';
}

/** Formats ISO string into clean format: "30 Oct" or "05 Nov" */
function formatShortDate(isoString: string | null | undefined): string {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

/** Interactive Bank Account Pill: click to toggle mask/unmask account number */
function BankAccountPill({
  masked,
  full,
  bankName,
  paymentMode,
}: {
  masked: string | null;
  full: string | null | undefined;
  bankName?: string | null;
  paymentMode?: string | null;
}) {
  const [revealed, setRevealed] = useState(false);

  const cleanFull = (full || '').trim();
  const cleanMasked = masked
    ? masked.startsWith('**')
      ? masked
      : `··${masked.slice(-4)}`
    : '';

  if (!cleanMasked && !cleanFull) return null;

  const modeLower = (paymentMode || '').toLowerCase();
  const isQr = modeLower.includes('qr');
  const isUpi = modeLower.includes('upi');

  const displayText = revealed ? (cleanFull || cleanMasked) : cleanMasked;

  return (
    <button
      type="button"
      onClick={() => setRevealed(!revealed)}
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-mono text-slate-700 cursor-pointer transition-colors group select-none shadow-2xs hover:border-slate-300"
      title={revealed ? 'Click to mask account number' : 'Click to show full account number'}
    >
      {/* Payment Mode Icon */}
      {isQr ? (
        <QrCode className="w-3.5 h-3.5 text-[#0d7489] shrink-0" title="UPI QR" />
      ) : isUpi ? (
        <Smartphone className="w-3.5 h-3.5 text-[#0d7489] shrink-0" title="UPI Payout" />
      ) : (
        <Landmark className="w-3.5 h-3.5 text-[#0d7489] shrink-0" title="Bank Transfer" />
      )}

      {bankName && (
        <span className="font-sans font-medium text-slate-600 text-xs border-r border-slate-200 pr-1.5">
          {bankName}
        </span>
      )}
      <span className="font-semibold text-slate-800 text-xs">
        {displayText}
      </span>
      {revealed ? (
        <EyeOff className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 shrink-0" />
      ) : (
        <Eye className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 shrink-0" />
      )}
    </button>
  );
}

/** Renders a single compact workflow stage box (Raised, Sales Manager, Accountant, Admin) */
function WorkflowStageBox({ stage }: { stage: RcPipelineStage }) {
  const isCompleted = stage.status === 'completed';
  const isActive = stage.status === 'active';
  const isRejected = stage.status === 'rejected';
  const isSkipped = stage.status === 'skipped';

  let boxClasses = 'bg-white border-slate-200/90 text-slate-500';
  let dotClasses = 'bg-slate-300';
  let titleClasses = 'text-slate-700 font-semibold';
  let subClasses = 'text-slate-500 font-normal';

  if (isCompleted) {
    boxClasses = 'bg-emerald-50/70 border-emerald-300/80 text-emerald-950';
    dotClasses = 'bg-emerald-500';
    titleClasses = 'text-emerald-900 font-semibold';
    subClasses = 'text-emerald-700 font-medium';
  } else if (isActive) {
    boxClasses = 'bg-cyan-50/70 border-2 border-[#0d7489] text-[#0d7489] shadow-2xs';
    dotClasses = 'bg-[#0d7489]';
    titleClasses = 'text-[#0d7489] font-bold';
    subClasses = 'text-teal-700 font-medium';
  } else if (isRejected) {
    boxClasses = 'bg-rose-50/80 border-rose-300 text-rose-950';
    dotClasses = 'bg-rose-500';
    titleClasses = 'text-rose-900 font-bold';
    subClasses = 'text-rose-700 font-medium';
  } else if (isSkipped) {
    boxClasses = 'bg-slate-50/80 border-slate-200 text-slate-600';
    dotClasses = 'bg-slate-300';
    titleClasses = 'text-slate-700 font-medium';
    subClasses = 'text-slate-500';
  }

  // Format date/time and actor
  const formattedTime = stage.timestamp ? formatDayMonthTime(stage.timestamp) : '';
  const actorName = stage.actor || (isActive ? 'In Review' : '—');
  const showTime = Boolean(formattedTime) && (isCompleted || isActive);

  return (
    <div
      className={`rounded-lg border px-2.5 py-1.5 flex flex-col justify-center min-h-[46px] transition-colors ${boxClasses}`}
      title={`${stage.title}: ${actorName}${showTime ? ` · ${formattedTime}` : ''}`}
    >
      <div className="flex items-center gap-1.5">
        {isActive ? (
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#0d7489]" />
          </span>
        ) : (
          <span className={`w-2 h-2 rounded-full shrink-0 ${dotClasses}`} />
        )}
        <span className={`text-[11px] leading-tight truncate ${titleClasses}`}>
          {stage.title}
        </span>
      </div>
      <div className="mt-0.5 pl-3.5 flex flex-wrap items-baseline gap-x-1 gap-y-0 text-[11px] leading-tight">
        {actorName !== '—' && (
          <span className={`truncate max-w-[110px] ${subClasses}`}>
            {actorName}
          </span>
        )}
        {showTime ? (
          <span className="whitespace-nowrap font-mono text-[10.5px] font-semibold opacity-90">
            {actorName !== '—' ? `· ${formattedTime}` : formattedTime}
          </span>
        ) : (
          actorName === '—' && <span className="text-slate-400">—</span>
        )}
      </div>
    </div>
  );
}

/** Clean & Elegant Modal displaying the initiation snapshot of an RCP Request without nested box clutter */
function PaymentRequestDetailModal({
  request,
  onClose,
  onViewDocument,
  hideAdminStage,
  onRollback,
}: {
  request: RcPaymentRequestItem;
  onClose: () => void;
  onViewDocument: (doc: RcLedgerDocument) => void;
  hideAdminStage?: boolean;
  onRollback?: (req: RcPaymentRequestItem) => void;
}) {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copyToClipboard = (text: string, label: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(label);
    toast.success(`${label} copied`);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const accountToCopy = request.accountNumber || request.maskedAccount || '';
  const ifscToCopy = request.ifscCode || '';

  // Extract alternate customer consent details if present in rawItem or remarks
  const raw = request.rawItem || {};
  const alternateCustomer = request.alternateCustomerName || raw.alternate_customer_name || null;
  const relationship = request.customerRelationship || raw.customer_relationship || null;
  const consentRemark = request.consentRemark || raw.consent_remark || null;

  const modeLower = (request.paymentMode || '').toLowerCase();
  const isQr = modeLower.includes('qr');
  const isUpi = modeLower.includes('upi');

  const cleanStages = (request.stages || []).filter(
    (s) =>
      s.key !== 'admin_tally' &&
      s.key !== 'paid_utr' &&
      !s.title.toLowerCase().includes('paid') &&
      !s.title.toLowerCase().includes('utr') &&
      (!hideAdminStage || (!s.title.toLowerCase().includes('admin') && s.key !== 'admin'))
  );

  const hasStatus =
    Boolean(request.statusLabel) &&
    request.statusLabel.trim() !== '' &&
    request.statusLabel.trim() !== '—' &&
    request.statusLabel.trim() !== '-';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200/80 flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-slate-900">
              {request.requestCode}
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-xs font-semibold text-[#0d7489]">
              {request.purposeTitle || request.purposeTag}
            </span>
            {hasStatus && (
              <>
                <span className="text-slate-300">·</span>
                <span className="text-xs font-medium text-slate-500">
                  {request.statusLabel}
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Hero Amount Strip */}
          <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-slate-100">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                Requested Amount
              </span>
              <div className="font-mono text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
                {formatInrExact(request.amount)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold text-slate-800">
                <span className="text-slate-400 font-normal">By </span>
                {request.initiatorName || 'You'}
                {request.paidToRole && (
                  <span className="text-slate-400 font-normal ml-1">({request.paidToRole})</span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {request.createdAt
                  ? new Date(request.createdAt).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true,
                    })
                  : '—'}
              </div>
            </div>
          </div>

          {/* Clean Key-Value Receipt Details */}
          <div className="space-y-3 text-xs">
            {/* Beneficiary */}
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 font-medium shrink-0">Beneficiary</span>
              <span className="font-semibold text-slate-900 text-right truncate">
                {request.payeeName || request.accountHolderName || '—'}
                {request.paidToRole && (
                  <span className="text-slate-400 font-normal ml-1">
                    ({request.paidToRole})
                  </span>
                )}
              </span>
            </div>

            {/* Bank Name & Mode */}
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 font-medium shrink-0">Bank & Mode</span>
              <div className="flex items-center gap-1.5 text-slate-800 font-semibold text-right">
                {isQr ? (
                  <QrCode className="w-3.5 h-3.5 text-[#0d7489] shrink-0" />
                ) : isUpi ? (
                  <Smartphone className="w-3.5 h-3.5 text-[#0d7489] shrink-0" />
                ) : (
                  <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <span>{request.bankName || 'Direct Bank Account'}</span>
                {request.paymentMode && (
                  <span className="text-slate-400 text-[11px] font-normal">({request.paymentMode})</span>
                )}
              </div>
            </div>

            {/* Bank Account Number */}
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 font-medium shrink-0">Account Number</span>
              <div className="flex items-center gap-1.5 font-mono text-slate-900 font-bold text-xs tracking-wide">
                <span>{accountToCopy || '—'}</span>
                {accountToCopy && (
                  <button
                    type="button"
                    onClick={() => copyToClipboard(accountToCopy, 'Account number')}
                    className="p-0.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded transition-colors"
                    title="Copy Account Number"
                  >
                    {copiedField === 'Account number' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* IFSC Code */}
            {ifscToCopy && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 font-medium shrink-0">IFSC Code</span>
                <div className="flex items-center gap-1.5 font-mono text-slate-900 font-bold text-xs tracking-wide">
                  <span>{ifscToCopy}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(ifscToCopy, 'IFSC Code')}
                    className="p-0.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded transition-colors"
                    title="Copy IFSC Code"
                  >
                    {copiedField === 'IFSC Code' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* UPI ID */}
            {request.upiLink && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 font-medium shrink-0">UPI ID</span>
                <span className="font-mono text-slate-800 font-semibold text-right truncate">
                  {request.upiLink}
                </span>
              </div>
            )}

            {/* Customer Consent Details (if Alternate Payout) */}
            {(alternateCustomer || relationship || consentRemark || request.consentStatus || raw.consent_status) && (
              <div className="pt-2.5 border-t border-slate-100 space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-amber-800 font-semibold flex items-center gap-1.5 shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                    <span>Customer Consent</span>
                  </span>
                  <div className="flex items-center gap-1.5 text-right">
                    {(request.consentStatus === 'APPROVED' || raw.consent_status === 'APPROVED' || raw.consent_approval_channel === 'WHATSAPP') && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                        <Check className="w-3 h-3 text-emerald-600" /> WhatsApp Verified
                      </span>
                    )}
                    <span className="text-slate-900 font-semibold">
                      {alternateCustomer || request.consentCustomerName || 'Customer'} {relationship && <span className="text-slate-400 font-normal">({relationship})</span>}
                    </span>
                  </div>
                </div>
                {(request.consentCustomerMobile || raw.consent_verified_mobile) && (
                  <div className="text-[11px] text-slate-500 text-right">
                    Verified via WhatsApp: +91 {request.consentCustomerMobile || raw.consent_verified_mobile}
                    {(request.consentApprovedAt || raw.consent_approved_at) && (
                      <span> · {new Date(request.consentApprovedAt || raw.consent_approved_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                    )}
                  </div>
                )}
                {consentRemark && (
                  <p className="text-[11px] text-slate-500 italic text-right pl-5">
                    &ldquo;{consentRemark}&rdquo;
                  </p>
                )}
              </div>
            )}

            {/* Initiation Note */}
            {request.remarks.general && (
              <div className="flex items-start justify-between gap-3 pt-2.5 border-t border-slate-100">
                <span className="text-slate-500 font-medium shrink-0">Initiation Note</span>
                <span className="text-slate-800 font-medium text-right max-w-[300px] leading-relaxed">
                  {request.remarks.general}
                </span>
              </div>
            )}

            {/* Attached Proofs */}
            {request.documents.length > 0 && (
              <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-slate-100">
                <span className="text-slate-500 font-medium shrink-0">Attached Proofs</span>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {request.documents.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => onViewDocument(doc)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 hover:bg-slate-100 text-[#0d7489] hover:underline font-semibold border border-slate-200 transition text-xs"
                    >
                      <FileText className="w-3 h-3" />
                      <span className="max-w-[120px] truncate">{doc.file_name || 'Proof'}</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Approval Workflow */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Approval Workflow Status
            </span>
            <div className={`grid gap-2 ${hideAdminStage ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'}`}>
              {cleanStages.map((stage) => (
                <WorkflowStageBox key={stage.key} stage={stage} />
              ))}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-5 py-2.5 bg-slate-50 border-t border-slate-100">
          <div>
            {!['completed', 'disbursed', 'withdrawn', 'rejected'].includes(request.status) && onRollback && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRollback(request);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition shadow-2xs"
                title="Rollback this payment request due to wrong entry"
              >
                <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                <span>Rollback Request</span>
              </button>
            )}
            {(request.status === 'completed' || request.status === 'disbursed') && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 text-xs font-bold shadow-2xs">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Payment Done</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold transition active:scale-98"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Modern Card-based Payment Requests on this bill section.
 * Features 3-stage workflow (Raised, Sales Manager, Accountant), interactive bank account reveal, and full detail modal.
 */
export default function RcPaymentRequestsSection({
  requests,
  mappingHistory,
  currentUserRole,
  actioningRequestId,
  onViewDocument,
  onSmAction,
}: RcPaymentRequestsSectionProps) {
  const [smRemarkDrafts, setSmRemarkDrafts] = useState<Record<number, string>>({});
  const queryClient = useQueryClient();
  const [withdrawingItem, setWithdrawingItem] = useState<RcPaymentRequestItem | null>(null);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const sortedRequests = useMemo(() => {
    return [...requests].sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (timeB !== timeA) return timeB - timeA;
      return (Number(b.id) || 0) - (Number(a.id) || 0);
    });
  }, [requests]);

  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [selectedDetailItem, setSelectedDetailItem] = useState<RcPaymentRequestItem | null>(null);

  const roleLower = String(currentUserRole || '').toLowerCase();
  const canActAsSm =
    roleLower === 'sales_manager' ||
    roleLower === 'senior_manager' ||
    roleLower === 'senior_sales_manager' ||
    roleLower === 'branch_manager' ||
    roleLower === 'manager';

  const isInternalOpsRole =
    canActAsSm ||
    roleLower === 'accountant' ||
    roleLower.includes('accountant') ||
    roleLower === 'admin' ||
    roleLower === 'super_admin';

  // Only Sales Manager, Accountant, and Admin can see the Admin stage
  // DSA and other partner roles cannot see the Admin stage
  const hideAdminStage = !isInternalOpsRole;

  // Format mapping history summary text for the subtitle
  const primaryMapping = mappingHistory[0];
  let mappingHistorySubtitle: string | null = null;
  if (primaryMapping) {
    const raisedDate = formatShortDate(primaryMapping.requestedAt);
    const mappedDate = formatShortDate(primaryMapping.mappedAt);
    mappingHistorySubtitle = `Mapping history: ${primaryMapping.billNumber ? `Bill ${String(primaryMapping.billNumber).toUpperCase()} ` : ''}raised by you${
      raisedDate ? ` on ${raisedDate}` : ''
    } with the ${primaryMapping.lenderName} DM → ${
      primaryMapping.status === 'completed'
        ? `mapped by Accountant${mappedDate ? ` on ${mappedDate}` : ''}`
        : primaryMapping.status === 'rejected'
          ? 'Rejected'
          : 'Awaiting mapping'
    }`;
  }

  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-2xs space-y-3">
      {/* Top Section Header */}
      <div className="pb-2.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
              Payment requests on this bill
            </h2>
            <span className="text-[10px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-300">
              {requests.length} {requests.length === 1 ? 'request' : 'requests'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {mappingHistorySubtitle || 'Track multi-stage approval workflow and payout execution'}
          </p>
        </div>

        {/* Compact Mapping History Pill & Docs */}
        {mappingHistory.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {mappingHistory.map((m) => (
              <div
                key={m.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-700"
              >
                <GitCompareArrows className="w-3.5 h-3.5 text-[#0d7489] shrink-0" />
                <span>
                  <span className="font-bold text-slate-800">
                    {m.billNumber ? `Bill ${String(m.billNumber).toUpperCase()}` : 'Bill mapping'}
                  </span>
                  {' · '}
                  <span>{m.lenderName} DM</span>
                  {' → '}
                  {m.status === 'completed' ? (
                    <span className="font-bold text-emerald-700">
                      {m.billNumber ? `Mapped (Bill ${String(m.billNumber).toUpperCase()})` : 'Mapped'}
                    </span>
                  ) : m.status === 'rejected' ? (
                    <span className="font-bold text-rose-600">Rejected</span>
                  ) : (
                    <span className="font-bold text-amber-700">Awaiting mapping</span>
                  )}
                </span>
                {m.documents.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onViewDocument(doc)}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white hover:bg-slate-100 text-slate-700 font-semibold border border-slate-300 transition-colors shadow-2xs text-[11px]"
                  >
                    <FileText className="w-3 h-3 text-[#0d7489]" />
                    <span className="max-w-[90px] truncate">{doc.file_name || 'DM'}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      {requests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 py-6 px-4 text-center">
          <p className="text-sm font-medium text-slate-600">
            No payment requests raised on this bill yet
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Use &ldquo;Raise payment request&rdquo; once bill mapping is complete to track approvals here.
          </p>
        </div>
      ) : (
        /* List of Payment Request Cards */
        <div className="space-y-3">
          {sortedRequests.map((reqItem) => {
            // Keep Raised, Sales Manager, Accountant, and Admin stages (hide Admin for DSA)
            const cleanStages = (reqItem.stages || []).filter(
              (s) =>
                s.key !== 'admin_tally' &&
                s.key !== 'paid_utr' &&
                !s.title.toLowerCase().includes('paid') &&
                !s.title.toLowerCase().includes('utr') &&
                (!hideAdminStage || (!s.title.toLowerCase().includes('admin') && s.key !== 'admin'))
            );

            // Clean remarks
            const remarkEntries = [
              reqItem.remarks.general && { label: 'Note', text: reqItem.remarks.general },
              reqItem.remarks.sm && { label: 'SM', text: reqItem.remarks.sm },
              reqItem.remarks.accountant && { label: 'Accountant', text: reqItem.remarks.accountant },
              !hideAdminStage && reqItem.remarks.admin && { label: 'Admin', text: reqItem.remarks.admin },
            ].filter(Boolean) as Array<{ label: string; text: string }>;

            const isPendingSmAction =
              canActAsSm &&
              onSmAction &&
              (reqItem.status === 'pending' || reqItem.status === 'bm_dsa_sm_pending');

            const isReviewOpen = reviewingId === reqItem.id;
            const isRejected = reqItem.status === 'rejected';
            const isWithdrawn = reqItem.status === 'withdrawn';
            const isPaid = reqItem.status === 'completed' || reqItem.status === 'disbursed';
            const isWithdrawable =
              !isWithdrawn &&
              !isRejected &&
              !isPaid;
            const isSmCancelled = isRejected && (Boolean(reqItem.remarks?.sm) || !reqItem.remarks?.accountant);
            const cancellationReason = reqItem.remarks?.sm || reqItem.remarks?.accountant || reqItem.remarks?.general || 'Request cancelled';

            return (
              <div
                key={reqItem.id}
                className={`rounded-xl border p-2.5 sm:p-3 space-y-2 shadow-2xs transition-all ${
                  isRejected
                    ? 'border-rose-300 bg-rose-50/25 ring-1 ring-rose-200'
                    : isWithdrawn
                    ? 'border-amber-300 bg-amber-50/25 ring-1 ring-amber-200'
                    : 'border-slate-200/90 bg-white hover:border-slate-300'
                }`}
              >
                {/* 1. Card Top Line: Category, Request Code, Amount, Payee, Bank Account Pill, and Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    {/* Purpose Tag Badge */}
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider ${getPurposeBadgeClasses(
                        reqItem.purposeTag
                      )}`}
                    >
                      {reqItem.purposeTag}
                    </span>

                    {/* Request Code */}
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {reqItem.requestCode}
                    </span>

                    {/* Prominent Status Badges for Cancelled / Rejected */}
                    {isRejected && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-300 shadow-2xs">
                        <XCircle className="w-3 h-3 text-rose-600" />
                        {isSmCancelled ? 'Cancelled by Sales Manager' : reqItem.remarks?.accountant ? 'Rejected by Accountant' : 'Rejected'}
                      </span>
                    )}

                    {isWithdrawn && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300 shadow-2xs">
                        <RotateCcw className="w-3 h-3 text-amber-600" />
                        Withdrawn
                      </span>
                    )}

                    {/* Amount */}
                    <span className="font-bold text-xs sm:text-sm text-slate-900 tabular-nums">
                      {formatInrExact(reqItem.amount)}
                    </span>

                    {/* Arrow */}
                    <span className="text-slate-400 font-normal">→</span>

                    {/* Payee Info & Beneficiary Role Tag */}
                    <span className="font-semibold text-slate-900 text-xs">
                      {reqItem.payeeName || '—'}
                    </span>

                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">
                      {reqItem.paidToRole || (
                        reqItem.purposeTag.includes('RTO')
                          ? 'RTO Agent'
                          : reqItem.purposeTag.includes('CUSTOMER')
                            ? 'Customer'
                            : reqItem.purposeTag.includes('CLOSURE')
                              ? 'Lender'
                              : reqItem.purposeTag.includes('SELLER')
                                ? 'Seller'
                                : reqItem.purposeTag.includes('INSURANCE')
                                  ? 'Insurance Co.'
                                  : 'Beneficiary'
                      )}
                    </span>

                    {/* Clickable Bank Account Number with Payment Mode Icon (Reveals full A/C on click with copy button) */}
                    <BankAccountPill
                      masked={reqItem.maskedAccount}
                      full={reqItem.accountNumber}
                      bankName={reqItem.bankName}
                      paymentMode={reqItem.paymentMode}
                    />

                    {(reqItem.consentStatus === 'APPROVED' || reqItem.rawItem?.consent_approval_channel === 'WHATSAPP') && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                        <Check className="w-2.5 h-2.5 text-emerald-600" /> WhatsApp Verified
                      </span>
                    )}

                    {reqItem.methodLabel && reqItem.methodLabel !== reqItem.maskedAccount && !reqItem.methodLabel.startsWith('**') && (
                      <span className="text-slate-500 text-xs">· {reqItem.methodLabel}</span>
                    )}

                    {/* Attached Documents */}
                    {reqItem.documents.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => onViewDocument(doc)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-semibold transition border border-slate-300 shadow-2xs ml-1"
                        title={doc.file_name}
                      >
                        <FileText className="w-3 h-3 text-[#0d7489]" />
                        <span className="max-w-[75px] truncate">
                          {doc.field_name === 'qr_upload'
                            ? 'UPI QR'
                            : doc.field_name === 'payment_proof'
                              ? 'Proof'
                              : doc.file_name || 'Doc'}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Actions on Right: View Details Button & SM Review Button */}
                  <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
                    {isWithdrawable ? (
                      <button
                        type="button"
                        onClick={() => {
                          setWithdrawingItem(reqItem);
                          setWithdrawReason('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold transition shadow-2xs"
                        title="Rollback this payment request due to wrong entry (Mandatory remark required)"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                        <span>Rollback</span>
                      </button>
                    ) : isPaid ? (
                      <span
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-300 bg-emerald-50 text-emerald-700 text-[11px] font-bold shadow-2xs"
                        title="Payment completed / disbursed"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Payment Done</span>
                      </span>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => setSelectedDetailItem(reqItem)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold transition shadow-2xs"
                      title="View full initiation snapshot"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#0d7489]" />
                      <span>View</span>
                    </button>

                    {isPendingSmAction && (
                      <button
                        type="button"
                        onClick={() => setReviewingId(isReviewOpen ? null : reqItem.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0d7489] hover:bg-[#0b6173] text-white text-[11px] font-semibold transition shadow-2xs"
                      >
                        <span>{isReviewOpen ? 'Close' : 'Review'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Rejection / Cancellation Alert Banner */}
                {isRejected && (
                  <div className="rounded-lg bg-rose-50/90 border border-rose-300 p-2.5 text-xs text-rose-950 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-rose-900">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>
                        {isSmCancelled ? 'Request Cancelled by Sales Manager' : 'Request Rejected'}
                      </span>
                    </div>
                    <div className="text-[11px] text-rose-900 leading-snug pl-5.5">
                      <span className="font-semibold">Reason: </span>
                      &ldquo;{cancellationReason}&rdquo;
                    </div>
                  </div>
                )}

                {/* Rollback / Withdrawn Alert Banner */}
                {isWithdrawn && (
                  <div className="rounded-lg bg-amber-50/90 border border-amber-300 p-2.5 text-xs text-amber-950 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-amber-900">
                      <RotateCcw className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Request Rolled Back / Cancelled (Limit Restored to Bill)</span>
                    </div>
                    <div className="text-[11px] text-amber-900 leading-snug pl-5.5">
                      <span className="font-semibold">Reason: </span>
                      &ldquo;{reqItem.rawItem?.withdrawal_remarks || reqItem.remarks?.general || reqItem.rawItem?.remarks || cancellationReason}&rdquo;
                      {reqItem.rawItem?.withdrawn_by_name && (
                        <span className="text-amber-700 ml-1.5 text-[10px] font-medium">
                          — {reqItem.rawItem.withdrawn_by_name} ({reqItem.rawItem.withdrawn_by_role || 'User'})
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* 2. Compact Workflow Stages (3 for DSA, 4 for SM/Accountant/Admin) */}
                <div
                  className={`grid gap-2 ${
                    hideAdminStage
                      ? 'grid-cols-1 sm:grid-cols-3 max-w-[540px]'
                      : 'grid-cols-2 sm:grid-cols-4 max-w-[720px]'
                  }`}
                >
                  {cleanStages.map((stage) => (
                    <WorkflowStageBox key={stage.key} stage={stage} />
                  ))}
                </div>

                {/* 3. Remarks Line (if any) */}
                {remarkEntries.length > 0 && (
                  <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-500 text-[10px]">Remarks:</span>
                    {remarkEntries.map((r) => (
                      <span
                        key={r.label}
                        className="bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200 text-[10px]"
                      >
                        <strong className="text-slate-700">{r.label}:</strong> {r.text}
                      </span>
                    ))}
                  </div>
                )}

                {/* 4. SM Review Drawer (when expanded) */}
                {isPendingSmAction && isReviewOpen && (
                  <div className="rounded-lg bg-sky-50/80 border border-sky-200 p-2.5 space-y-2 mt-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-950">
                      <span className="inline-block w-2 h-2 rounded-full bg-sky-600 animate-pulse" />
                      <span>
                        Level-1 SM Review for {reqItem.requestCode} — Take action to forward to Accountant
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <input
                        type="text"
                        value={smRemarkDrafts[reqItem.id] || ''}
                        onChange={(e) =>
                          setSmRemarkDrafts((prev) => ({
                            ...prev,
                            [reqItem.id]: e.target.value,
                          }))
                        }
                        placeholder="SM remark (required for reject)"
                        className="rounded-md border border-sky-300 bg-white px-2.5 py-1 text-[11px] text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-500 flex-1 sm:max-w-md"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={actioningRequestId === reqItem.id}
                          onClick={() => {
                            const draft = (smRemarkDrafts[reqItem.id] || '').trim();
                            if (!draft) {
                              toast.error('Please enter a remark before rejecting.');
                              return;
                            }
                            onSmAction(reqItem.id, 'reject', draft);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-[11px] font-semibold transition shadow-2xs disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                        <button
                          type="button"
                          disabled={actioningRequestId === reqItem.id}
                          onClick={() =>
                            onSmAction(
                              reqItem.id,
                              'approve',
                              (smRemarkDrafts[reqItem.id] || '').trim()
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold transition shadow-2xs disabled:opacity-50"
                        >
                          {actioningRequestId === reqItem.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>Approve → Accountant</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Withdraw / Rollback Payment Request Modal */}
      {withdrawingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Rollback Payment Request</h3>
                  <p className="text-[11px] text-slate-500 font-mono">{withdrawingItem.requestCode} · {formatInrExact(withdrawingItem.amount)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWithdrawingItem(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-amber-900 text-[11px] space-y-1">
                <p className="font-bold flex items-center gap-1.5 text-amber-800">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Notice on Limit Restitution
                </p>
                <p className="leading-snug">
                  Rolling back will cancel this request, release the {formatInrExact(withdrawingItem.amount)} locked limit back to the bill's available balance, and record an immutable cancellation entry with your mandatory remark in the RC Ledger.
                </p>
              </div>

              <div>
                <label className="block text-slate-800 font-bold mb-1">
                  Mandatory Reason for Rollback / Cancellation <span className="text-rose-600">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={withdrawReason}
                  onChange={(e) => setWithdrawReason(e.target.value)}
                  placeholder="Enter specific mandatory reason (e.g., Wrong entry entered by mistake, incorrect amount/beneficiary, customer cancelled, revised calculation)..."
                  className="w-full rounded-lg border border-slate-300 p-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0d7489]"
                />
                <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1">
                  <span>Minimum 5 characters required</span>
                  <span className={withdrawReason.trim().length >= 5 ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
                    {withdrawReason.trim().length} chars
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isWithdrawing}
                  onClick={() => setWithdrawingItem(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-semibold transition text-xs cursor-pointer"
                >
                  Keep Request
                </button>
                <button
                  type="button"
                  disabled={isWithdrawing || withdrawReason.trim().length < 5}
                  onClick={async () => {
                    if (withdrawReason.trim().length < 5) {
                      toast.error('Please enter a mandatory remark (min 5 characters).');
                      return;
                    }
                    setIsWithdrawing(true);
                    try {
                      await api.post(`/accountant/payments/${withdrawingItem.id}/withdraw`, {
                        reason: withdrawReason.trim(),
                      });
                      toast.success(`Request ${withdrawingItem.requestCode} rolled back. Bill limit restored.`);
                      setWithdrawingItem(null);
                      setWithdrawReason('');
                      queryClient.invalidateQueries({ queryKey: ['loan-rc-ledger'] });
                      queryClient.invalidateQueries({ queryKey: ['loan-payments'] });
                      queryClient.invalidateQueries({ queryKey: ['loan'] });
                      queryClient.invalidateQueries({ queryKey: ['account-payments'] });
                      queryClient.invalidateQueries({ queryKey: ['folio-accounts'] });
                      queryClient.invalidateQueries({ queryKey: ['accountant-dashboard'] });
                    } catch (err: any) {
                      toast.error(err.message || 'Failed to rollback payment request');
                    } finally {
                      setIsWithdrawing(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold transition text-xs disabled:opacity-50 shadow-sm cursor-pointer"
                >
                  {isWithdrawing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Rolling back...</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Confirm Rollback</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Initiation Snapshot Details Modal */}
      {selectedDetailItem && (
        <PaymentRequestDetailModal
          request={selectedDetailItem}
          onClose={() => setSelectedDetailItem(null)}
          onViewDocument={onViewDocument}
          hideAdminStage={hideAdminStage}
          onRollback={(item) => {
            setWithdrawingItem(item);
            setWithdrawReason('');
          }}
        />
      )}
    </div>
  );
}
