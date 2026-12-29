import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Download,
  CheckCircle2,
  AlertCircle,
  FileText,
  Clock,
  Building2,
  Check,
  ShieldCheck,
  Loader2,
  Info,
  Sparkles,
  RotateCw,
  ChevronDown,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, API_BASE_URL } from '@/lib/api';
import type { QueueItemType } from './paymentsHubTypes';
import { useAuth } from '@/contexts/AuthContext';
import DraggableDocumentViewer from '@/components/DraggableDocumentViewer';
import WalletPayoutReviewModal from './WalletPayoutReviewModal';
import RcPaymentReviewModal from './RcPaymentReviewModal';
import BulkApprovalOtpModal from './BulkApprovalOtpModal';
import { TallyCloudConnectionModal } from './TallyCloudConnectionModal';
import LedgerDetailModal from '@/components/LedgerDetailModal';
import type {
  PaymentsHubItem,
  PaymentsHubTab,
  PaymentTypeFilter,
} from './paymentsHubTypes';

export default function PaymentsHub() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // 1. Fetch live backend payments (RC loan payments from payout_ledger)
  const {
    data: rawPayments = [],
    refetch: refetchPayments,
    isFetching: isFetchingPayments,
  } = useQuery({
    queryKey: ['accountant-payments-hub'],
    queryFn: async () => {
      const res = await api.get('/accountant/payments?status=all');
      return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
    },
    refetchInterval: 10000,
  });

  // 2. Fetch live wallet withdrawals if available
  const { data: rawWithdrawals = [], refetch: refetchWithdrawals } = useQuery({
    queryKey: ['accountant-withdrawals-hub'],
    queryFn: async () => {
      try {
        const res = await api.get('/payouts/withdrawals');
        return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    refetchInterval: 15000,
  });

  const [activeTab, setActiveTab] = useState<PaymentsHubTab>('with_me');
  const [typeFilter, setTypeFilter] = useState<PaymentTypeFilter>('all');
  const [showMoreTypes, setShowMoreTypes] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // 3. Live Tally connection status query
  const { data: tallyStatus, refetch: refetchTallyStatus } = useQuery({
    queryKey: ['accountant-tally-status'],
    queryFn: async () => {
      try {
        const res = await api.get('/accountant/tally/config');
        return res?.data || res || { connected: false };
      } catch {
        return { connected: false };
      }
    },
    refetchInterval: 15000,
  });

  const [isTallyModalOpen, setIsTallyModalOpen] = useState(false);

  // Review Modals
  const [selectedWalletItem, setSelectedWalletItem] = useState<PaymentsHubItem | null>(null);
  const [selectedRcItem, setSelectedRcItem] = useState<PaymentsHubItem | null>(null);
  const [isBulkOtpModalOpen, setIsBulkOtpModalOpen] = useState(false);

  // RC Ledger Modal
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [viewingLedger, setViewingLedger] = useState<any>(null);
  const [ledgerLoanDetails, setLedgerLoanDetails] = useState<any>(null);

  const handleOpenRcLedger = (item: PaymentsHubItem, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    if (!item.loanId && item.type === 'WALLET_PAYOUT') {
      toast.info('RC Ledger is only available for RC loan payments, not wallet payouts.');
      return;
    }
    if (item.loanId) {
      navigate(`/rc-limits/bills/ledger/${item.loanId}`);
    } else {
      toast.error('No Loan ID found for this payment request.');
    }
  };

  // Document Viewer
  const [previewDoc, setPreviewDoc] = useState<{ url: string; fileName: string } | null>(null);

  // Helper to compute real SLA state from timestamps (no synthetic fallbacks)
  const computeRealSla = (opts: {
    hubStatus: PaymentsHubItem['status'];
    stageStartIso?: string | null;
    slaDueIso?: string | null;
    windowHours: number;
    activePrefix: string;
  }) => {
    const { hubStatus, stageStartIso, slaDueIso, windowHours, activePrefix } = opts;
    if (hubStatus === 'with_admin') {
      return { isSlaBreached: false, slaDurationText: 'Admin batch', slaLeftText: 'L3 Admin batch', slaProgressPercent: 75 };
    }
    if (hubStatus === 'paid_today') {
      return { isSlaBreached: false, slaDurationText: 'Paid', slaLeftText: 'Paid', slaProgressPercent: 100 };
    }
    if (hubStatus === 'sent_back') {
      return { isSlaBreached: false, slaDurationText: 'Sent back', slaLeftText: 'Rejected / Sent back', slaProgressPercent: 0 };
    }
    const nowMs = Date.now();
    const startMs = stageStartIso ? new Date(stageStartIso).getTime() : NaN;
    const explicitDueMs = slaDueIso ? new Date(slaDueIso).getTime() : NaN;
    const windowMs = windowHours * 3600 * 1000;
    const dueMs = !Number.isNaN(explicitDueMs) ? explicitDueMs : !Number.isNaN(startMs) ? startMs + windowMs : NaN;
    if (Number.isNaN(dueMs)) {
      return { isSlaBreached: false, slaDurationText: 'In queue', slaLeftText: activePrefix, slaProgressPercent: 0 };
    }
    const remainingMs = dueMs - nowMs;
    if (remainingMs <= 0) {
      const overMs = Math.abs(remainingMs);
      const overDays = Math.floor(overMs / 86400000);
      const overHours = Math.floor((overMs % 86400000) / 3600000);
      const overMins = Math.floor((overMs % 3600000) / 60000);
      const dur = overDays > 0 ? `${overDays} d ${overHours} h` : overHours > 0 ? `${overHours} h ${overMins} m` : `${Math.max(1, overMins)} m`;
      return {
        isSlaBreached: true,
        slaDurationText: dur,
        slaLeftText: `SLA breached · ${dur}`,
        slaProgressPercent: 100,
      };
    }
    const remHours = Math.floor(remainingMs / 3600000);
    const remMins = Math.floor((remainingMs % 3600000) / 60000);
    const remText = remHours > 0 ? `${remHours} h ${remMins} m left` : `${Math.max(1, remMins)} m left`;
    const totalWindow = !Number.isNaN(startMs) && dueMs > startMs ? dueMs - startMs : windowMs;
    const elapsedPct = Math.min(99, Math.max(1, Math.round(((totalWindow - remainingMs) / totalWindow) * 100)));
    return {
      isSlaBreached: false,
      slaDurationText: remText,
      slaLeftText: `${activePrefix} · ${remText}`,
      slaProgressPercent: elapsedPct,
    };
  };

  // 3. Transform live backend data into unified PaymentsHubItem model
  const items = useMemo<PaymentsHubItem[]>(() => {
    const list: PaymentsHubItem[] = [];

    // Process live payments from payout_ledger
    if (Array.isArray(rawPayments)) {
      rawPayments.forEach((p: any) => {
        if (!p.id) return;
        // Bill mapping requests are handled in the Bill Mapping tab, not in the Payments Hub.
        if (
          String(p.txn_type || '').toUpperCase() === 'BILL_MAPPING_REQUEST' ||
          String(p.purpose || '').toUpperCase().includes('BILL MAPPING')
        ) {
          return;
        }
        const code = p.request_id
          ? String(p.request_id).startsWith('RCP-')
            ? String(p.request_id)
            : `RCP-${p.request_id}`
          : `RCP-${p.id}`;

        const purposeUpper = (p.purpose || '').toUpperCase();
        const isClosure = purposeUpper.includes('CLOSURE');
        const isRto = purposeUpper.includes('RTO');
        const isCustomer = purposeUpper.includes('CUSTOMER');
        const isInsurance = purposeUpper.includes('INSURANCE');
        const isSeller = purposeUpper.includes('SELLER');
        const isChallan = purposeUpper.includes('CHALLAN');
        const isPuc = purposeUpper.includes('PUC');
        const isBillMapping = purposeUpper.includes('BILL MAPPING');

        let itemType: QueueItemType = 'RC_PAYMENT';
        let badgeLabel = `RC - ${p.purpose || 'PAYMENT'}`;
        let badgeClass = 'bg-sky-50 text-sky-800 border-sky-200';

        if (isClosure) {
          itemType = 'RC_LOAN_CLOSURE';
          badgeLabel = 'RC - LOAN CLOSURE';
          badgeClass = 'bg-blue-50 text-blue-700 border-blue-200';
        } else if (isRto) {
          itemType = 'RC_RTO_CHARGES';
          badgeLabel = 'RC - RTO CHARGES';
          badgeClass = 'bg-teal-50 text-teal-800 border-teal-200';
        } else if (isCustomer) {
          itemType = 'RC_CUSTOMER_PAYMENT';
          badgeLabel = 'RC - CUSTOMER PAYMENT';
          badgeClass = 'bg-emerald-50 text-emerald-800 border-emerald-200';
        } else if (isInsurance) {
          itemType = 'RC_INSURANCE';
          badgeLabel = 'RC - INSURANCE';
          badgeClass = 'bg-indigo-50 text-indigo-700 border-indigo-200';
        } else if (isSeller) {
          itemType = 'RC_SELLER_PAYMENT';
          badgeLabel = 'RC - SELLER PAYMENT';
          badgeClass = 'bg-violet-50 text-violet-700 border-violet-200';
        } else if (isChallan) {
          itemType = 'RC_CHALLAN';
          badgeLabel = 'RC - CHALLAN';
          badgeClass = 'bg-amber-50 text-amber-800 border-amber-200';
        } else if (isPuc) {
          itemType = 'RC_PUC';
          badgeLabel = 'RC - PUC';
          badgeClass = 'bg-slate-100 text-slate-800 border-slate-300';
        } else if (isBillMapping) {
          itemType = 'RC_BILL_MAPPING';
          badgeLabel = 'RC - BILL MAPPING';
          badgeClass = 'bg-sky-50 text-sky-800 border-sky-200';
        }

        // Map status cleanly
        const pStatus = String(p.status || '').toLowerCase();
        let hubStatus: 'with_me' | 'waiting_sm' | 'with_admin' | 'sent_back' | 'paid_today' | 'exception' = 'with_me';
        let stageStatus = 'With you';

        if (pStatus === 'sales_manager_approval') {
          hubStatus = 'with_me';
          stageStatus = 'With you';
        } else if (pStatus === 'pending' || pStatus === 'bm_dsa_pending' || pStatus === 'bm_dsa_sm_pending') {
          hubStatus = 'waiting_sm';
          stageStatus = 'Waiting on SM';
        } else if (pStatus === 'accountant_approval' || pStatus === 'admin_approval') {
          hubStatus = 'with_admin';
          stageStatus = 'With Admin';
        } else if (pStatus === 'completed') {
          hubStatus = 'paid_today';
          stageStatus = 'Disbursed';
        } else if (pStatus === 'rejected') {
          hubStatus = 'sent_back';
          stageStatus = 'Sent back';
        }

        const createdDate = p.created_at || p.payment_date;
        const l2Start = p.sales_manager_approved_at || p.sm_approved_at || createdDate;
        const slaInfo = computeRealSla({
          hubStatus,
          stageStartIso: hubStatus === 'with_me' ? l2Start : createdDate,
          slaDueIso: hubStatus === 'with_me' ? p.accountant_sla_due_at : hubStatus === 'waiting_sm' ? p.sm_sla_due_at : null,
          windowHours: hubStatus === 'waiting_sm' ? 4 : 24,
          activePrefix: hubStatus === 'waiting_sm' ? 'SM review' : 'With you',
        });
        const isSlaBreached = slaInfo.isSlaBreached;
        const slaDurationText = slaInfo.slaDurationText;
        const slaLeftText = slaInfo.slaLeftText;

        const amt = parseFloat(p.payout_amount || p.amount || 0);
        const createdMs = createdDate ? new Date(createdDate).getTime() : NaN;
        const normalizedPayee = String(p.account_holder_name || p.payee_name || '').trim().toLowerCase();
        const normalizedAcc = String(p.account_number || '').trim();
        let samePayee24hCount = 0;
        let samePayee24hSum = 0;
        if (!Number.isNaN(createdMs) && (normalizedAcc || normalizedPayee)) {
          rawPayments.forEach((other: any) => {
            if (!other?.id || Number(other.id) === Number(p.id)) return;
            if (String(other.status || '').toLowerCase() === 'rejected') return;
            const otherTime = new Date(other.created_at || other.payment_date || '').getTime();
            if (Number.isNaN(otherTime) || Math.abs(createdMs - otherTime) > 86400000) return;
            const otherAcc = String(other.account_number || '').trim();
            const otherPayee = String(other.account_holder_name || other.payee_name || '').trim().toLowerCase();
            const matches = (normalizedAcc && otherAcc && normalizedAcc === otherAcc) || (normalizedPayee && otherPayee && normalizedPayee === otherPayee);
            if (matches) {
              samePayee24hCount += 1;
              samePayee24hSum += parseFloat(other.payout_amount || other.amount || 0);
            }
          });
        }
        const samePayeeAmount24h = samePayee24hCount > 0 ? `₹${samePayee24hSum.toLocaleString('en-IN')} (${samePayee24hCount} req)` : 'None';

        const isRcReviewed = Boolean(p.semi_approved);
        const isRcFinalizedByL2 = hubStatus === 'with_admin' || hubStatus === 'paid_today';
        const accLast4 = p.account_number ? String(p.account_number).slice(-4) : '';
        const bankLabel = p.account_bank_name || p.bank_name || '';
        const nameScoreNum = p.name_match_score != null && p.name_match_score !== '' ? Number(p.name_match_score) : null;
        const smTimeIso = p.sales_manager_approved_at || p.sm_approved_at;
        const accTimeIso = p.accountant_approved_at || p.semi_approved_at;
        const admTimeIso = p.admin_approved_at || (pStatus === 'completed' ? p.approved_at : null);

        list.push({
          id: code,
          rawId: Number(p.id),
          requestCode: code,
          type: itemType,
          typeBadgeLabel: badgeLabel,
          typeBadgeClass: badgeClass,
          typeSubLabel: p.bill_number ? `Bill ${p.bill_number}` : p.loan_number ? `Loan ${p.loan_number}` : p.payment_mode || 'RC disbursement',
          requestDate: createdDate
            ? new Date(createdDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
            : '—',
          requestTime: createdDate
            ? new Date(createdDate).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
            : '—',
          beneficiaryName: p.account_holder_name || p.payee_name || p.customer_name || '—',
          bankName: bankLabel || '—',
          accountNumber: p.account_number ? String(p.account_number) : '',
          accountMask: accLast4,
          ifscCode: p.ifsc_code || '',
          verificationBadge: p.account_exists ? 'bank verified' : 'unverified',
          verificationText:
            [
              bankLabel,
              accLast4 ? `**${accLast4}` : '',
            ]
              .filter(Boolean)
              .join(' · ') || 'No bank details',
          nameMatchScore: nameScoreNum,
          pennyDropDate: p.account_verified_at
            ? new Date(p.account_verified_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
            : undefined,
          sourceTitle: `${p.customer_name || p.applicant_name || '—'} · ${p.loan_number || (p.loan_id || p.linked_loan_id ? `#${p.loan_id || p.linked_loan_id}` : 'No loan')}`,
          sourceSubtitle: [
            p.bill_number ? `Bill ${p.bill_number}` : p.rc_lender_name || '',
            p.user_name || p.created_by_name ? `raised by ${p.user_name || p.created_by_name}` : '',
          ]
            .filter(Boolean)
            .join(' · ') || '—',
          customerName: p.customer_name || p.applicant_name,
          loanId: p.loan_id || p.linked_loan_id,
          billNumber: p.bill_number || '',
          lenderName: p.rc_lender_name || p.bank_nbfc || '',
          dsaName: p.user_name || p.created_by_name || '—',
          amount: amt,
          amountMetaText: p.utr_reference
            ? `UTR ${p.utr_reference}`
            : p.bill_number
            ? `Bill ${p.bill_number}`
            : p.loan_amount
            ? `Loan ₹${Number(p.loan_amount).toLocaleString('en-IN')}`
            : stageStatus,
          checksCount: isRcFinalizedByL2
            ? '5 / 5 Verified'
            : isRcReviewed
            ? '5 / 5 Reviewed'
            : '0 / 5 Pending',
          checksTone: isRcFinalizedByL2 || isRcReviewed ? 'emerald' : 'amber',
          isL2Reviewed: isRcReviewed,
          accountantRemark: p.accountant_remarks || '',
          accountantApprovedBy: p.accountant_approved_by != null ? Number(p.accountant_approved_by) : null,
          accountantApprovedAt: p.accountant_approved_at || null,
          stageStatus,
          slaLeftText: isRcReviewed && hubStatus === 'with_me' ? 'L2 Verified · Select to push' : slaLeftText,
          slaDurationText,
          isSlaBreached,
          slaProgressPercent: slaInfo.slaProgressPercent,
          status: isSlaBreached && activeTab === 'exceptions' ? 'exception' : hubStatus,
          rcDetails: {
            billNumber: p.bill_number || '—',
            billTotalCredit: Number(p.bill_credit || p.loan_amount || 0),
            paidSoFar: 0,
            otherOpenAmount: 0,
            otherOpenCode: '—',
            availableAfter: Math.max(0, Number(p.bill_credit || p.loan_amount || 0) - amt),
            isWithinLimit: Number(p.bill_credit || p.loan_amount || 0) >= amt,
            nameAtBank: String(p.account_holder_name || p.payee_name || '—').toUpperCase(),
            samePayeeAmount24h,
            fcLetterValidTill: p.fc_valid_till ? new Date(p.fc_valid_till).toLocaleDateString('en-IN') : '—',
            financerOnRc: p.rc_lender_name || p.existing_financer || p.bank_nbfc || '—',
            loanAccountNumber: p.loan_account_number || p.existing_loan_account || p.account_number || '—',
            documents: Array.isArray(p.documents)
              ? p.documents.map((d: any) => ({
                  id: d.id,
                  name: d.file_name || 'Document',
                  url: d.file_path?.startsWith('http')
                    ? d.file_path
                    : `${API_BASE_URL}${d.file_path?.startsWith('/') ? '' : '/'}${d.file_path}`,
                }))
              : [],
            trail: [
              {
                title: `Raised - ${p.user_name || p.created_by_name || 'Initiator'}`,
                time: createdDate ? new Date(createdDate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—',
                meta: `₹${amt.toLocaleString('en-IN')} requested${p.purpose ? ` for ${p.purpose}` : ''}`,
              },
              ...(p.sm2_approved_by_name || p.sm_approved_by_name || smTimeIso || hubStatus === 'with_me' || isRcFinalizedByL2
                ? [
                    {
                      title: `L1 approved - ${p.sm2_approved_by_name || p.sm_approved_by_name || 'Sales Manager'}`,
                      time: smTimeIso ? new Date(smTimeIso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : 'Verified',
                      meta: p.sales_manager_remarks || p.sm_remarks || 'Level-1 review verified',
                    },
                  ]
                : []),
              {
                title: p.accountant_approved_by_name ? `L2 approved - ${p.accountant_approved_by_name}` : 'L2 - Accountant',
                time: accTimeIso ? new Date(accTimeIso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : isRcReviewed ? 'Reviewed' : 'Pending',
                meta: p.accountant_remarks || (isRcReviewed ? 'Checklist & MPIN verified · Ready to push' : 'Pending L2 checklist & MPIN'),
              },
              ...(p.admin_approved_by_name || admTimeIso
                ? [
                    {
                      title: `L3 Admin - ${p.admin_approved_by_name || 'Admin'}`,
                      time: admTimeIso ? new Date(admTimeIso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : 'Processed',
                      meta: p.admin_remarks || (p.utr_reference ? `UTR ${p.utr_reference}` : 'Disbursed'),
                    },
                  ]
                : []),
            ],
          },
          checklist: [
            { key: 'amount_equals', label: 'Amount matches bill balance and documentation', checked: false },
            { key: 'financer_matches', label: 'Financer matches RC hypothecation and CIBIL', checked: false },
            { key: 'payee_verified', label: 'Payee penny-drop ≥ 85%', checked: false },
            { key: 'no_duplicate', label: 'No duplicate payee + amount in 24 h', checked: false },
            { key: 'tally_ledger', label: `Tally ledger: Customer Escrow – ${p.customer_name || 'Borrower'}`, checked: false },
          ],
          defaultRemark: '',
        });
      });
    }

    // Process live wallet withdrawals if available
    if (Array.isArray(rawWithdrawals) && rawWithdrawals.length > 0) {
      rawWithdrawals.forEach((w: any) => {
        if (!w.id) return;
        const code = w.request_id || `WR-${w.id}`;
        const wStatus = String(w.withdrawal_status || '').toLowerCase();
        let wHubStatus: PaymentsHubItem['status'] = 'with_me';
        let wStageStatus = 'With you';
        if (wStatus === 'accountant_approved') {
          wHubStatus = 'with_admin';
          wStageStatus = 'With Admin';
        } else if (wStatus === 'withdrawal_paid') {
          wHubStatus = 'paid_today';
          wStageStatus = 'Disbursed';
        } else if (wStatus === 'withdrawal_rejected') {
          wHubStatus = 'sent_back';
          wStageStatus = 'Sent back';
        }
        const wReviewed = Boolean(w.semi_approved);
        const wFinalizedByL2 = wHubStatus === 'with_admin' || wHubStatus === 'paid_today';
        const wSla = computeRealSla({
          hubStatus: wHubStatus,
          stageStartIso: w.created_at,
          slaDueIso: w.accountant_sla_due_at,
          windowHours: 24,
          activePrefix: 'With you',
        });

        const amt = parseFloat(w.payout_amount || w.requested_amount || w.amount || 0);
        const wEarnings = Array.isArray(w.earnings) ? w.earnings : [];
        const firstEarning = wEarnings[0] || null;
        const grossFromEarnings = wEarnings.reduce(
          (sum: number, e: any) => sum + Number(e?.original_amount ?? e?.amount ?? e?.net_amount ?? 0),
          0
        );
        const netFromEarnings = wEarnings.reduce(
          (sum: number, e: any) => sum + Number(e?.net_amount ?? e?.amount ?? 0),
          0
        );
        const grossEarning = grossFromEarnings > 0 ? grossFromEarnings : amt;
        const tdsAmount =
          w.tds_amount != null && w.tds_amount !== ''
            ? Number(w.tds_amount)
            : netFromEarnings > 0 && grossFromEarnings > netFromEarnings
            ? Number((grossFromEarnings - netFromEarnings).toFixed(2))
            : 0;
        const tdsRate = grossEarning > 0 && tdsAmount > 0 ? Number(((tdsAmount / grossEarning) * 100).toFixed(2)) : 0;

        const otherPending = Math.max(
          0,
          Number(w.wallet_pending_total || 0) - (wHubStatus === 'with_me' || wHubStatus === 'with_admin' ? amt : 0)
        );
        const availableBefore =
          w.wallet_approved_balance != null
            ? Math.max(0, Number(w.wallet_approved_balance) - Number(w.wallet_paid_total || 0) - otherPending)
            : Number(w.wallet_balance ?? amt);
        const availableAfter = Number(
          (availableBefore - (wHubStatus === 'with_me' || wHubStatus === 'with_admin' ? amt : 0)).toFixed(2)
        );
        const reconciles = amt > 0 && availableAfter >= -0.01 && availableBefore >= amt - 0.01;

        const earningRef =
          wEarnings.length === 1
            ? `Earning #${firstEarning.id}${firstEarning.loan_number ? ` · ${firstEarning.loan_number}` : ''}`
            : wEarnings.length > 1
            ? `${wEarnings.length} earnings (${wEarnings
                .slice(0, 2)
                .map((e: any) => `#${e.id}`)
                .join(', ')}${wEarnings.length > 2 ? '…' : ''})`
            : code;

        const wAccLast4 = w.account_number ? String(w.account_number).slice(-4) : '';
        const wBankLabel = w.account_bank_name || w.bank_name || '';
        const wNameScore = w.name_match_score != null && w.name_match_score !== '' ? Number(w.name_match_score) : null;
        const wBeneficiaryName = w.account_holder_name || w.partner_full_name || w.partner_name || '—';

        list.push({
          id: code,
          rawId: w.id,
          requestCode: code,
          type: 'WALLET_PAYOUT',
          typeBadgeLabel: 'WALLET PAYOUT',
          typeBadgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
          typeSubLabel:
            wEarnings.length > 0
              ? `${wEarnings.length} earning${wEarnings.length > 1 ? 's' : ''}`
              : w.partner_role
              ? `${String(w.partner_role).toUpperCase()} payout`
              : 'Wallet withdrawal',
          requestDate: w.created_at
            ? new Date(w.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
            : '—',
          requestTime: w.created_at
            ? new Date(w.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
            : '—',
          beneficiaryName: wBeneficiaryName,
          bankName: wBankLabel || '—',
          accountNumber: w.account_number ? String(w.account_number) : '',
          accountMask: wAccLast4,
          ifscCode: w.ifsc_code || '',
          verificationBadge: w.bank_verified_at || w.partner_bank_verified ? 'Bank KYC verified' : 'KYC pending',
          verificationText:
            [
              wBankLabel,
              wAccLast4 ? `**${wAccLast4}` : '',
              w.bank_verified_at || w.partner_bank_verified ? 'KYC verified' : 'Bank details',
            ]
              .filter(Boolean)
              .join(' · ') || 'No bank details on file',
          nameMatchScore: wNameScore,
          pennyDropDate: w.bank_verified_at
            ? new Date(w.bank_verified_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
            : w.partner_bank_verified
            ? 'Verified'
            : 'Pending verification',
          sourceTitle:
            wEarnings.length === 1
              ? `Earning #${firstEarning.id}`
              : wEarnings.length > 1
              ? `${wEarnings.length} Earnings`
              : code,
          sourceSubtitle:
            [
              w.partner_full_name || w.partner_name || '',
              w.dsa_code || '',
              w.partner_role ? String(w.partner_role).toUpperCase() : '',
            ]
              .filter(Boolean)
              .join(' · ') || 'Partner Payout',
          dsaCode: w.dsa_code || '',
          dsaName: w.partner_full_name || w.partner_name,
          amount: amt,
          amountMetaText: w.utr_reference
            ? `UTR ${w.utr_reference}`
            : tdsAmount > 0
            ? `TDS ₹${tdsAmount.toLocaleString('en-IN')}`
            : `${wEarnings.length || 0} earning${wEarnings.length === 1 ? '' : 's'}`,
          checksCount: wFinalizedByL2
            ? '4 / 4 Verified'
            : wReviewed
            ? '4 / 4 Reviewed'
            : '0 / 4 Pending',
          checksTone: wFinalizedByL2 || wReviewed ? 'emerald' : 'amber',
          isL2Reviewed: wReviewed,
          accountantRemark: w.accountant_remarks || '',
          accountantApprovedBy: w.accountant_approved_by != null ? Number(w.accountant_approved_by) : null,
          accountantApprovedAt: w.accountant_approved_at || null,
          stageStatus: wStageStatus,
          slaLeftText: wReviewed && wHubStatus === 'with_me' ? 'L2 Verified · Select to push' : wSla.slaLeftText,
          slaDurationText: wSla.slaDurationText,
          isSlaBreached: wSla.isSlaBreached,
          slaProgressPercent: wSla.slaProgressPercent,
          status: wSla.isSlaBreached && activeTab === 'exceptions' ? 'exception' : wHubStatus,
          walletDetails: {
            earningRef,
            earningCount: wEarnings.length,
            grossEarning,
            tdsRate,
            tdsAmount,
            tdsJv: w.tally_jv_number || '—',
            netCredited: amt,
            netCreditedDate: w.created_at
              ? new Date(w.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
              : '—',
            verifiedBy:
              firstEarning?.sm_approved_by_name ||
              firstEarning?.approved_by_name ||
              'Wallet approval queue',
            pddStatus: firstEarning?.pdd_status || '—',
            availableBefore,
            lockedAmount: amt,
            availableAfter: Math.max(0, availableAfter),
            reconciles,
            pan: w.partner_pan || (w.partner_pan_verified ? 'Verified' : 'Not provided'),
            panStatus: w.partner_pan_verified ? 'verified' : w.partner_pan ? 'on file' : 'pending',
            gst: w.gst_number || '—',
            tallyPartyLedger: w.partner_full_name || w.partner_name || '—',
            voucherAccount:
              w.debit_account_no ||
              w.payout_bank_account ||
              (w.tally_voucher_number ? `Voucher ${w.tally_voucher_number}` : 'Company Disbursement A/c'),
          },
          checklist: [
            { key: 'sm_verified', label: 'Earning linked and verified by SM', checked: false },
            { key: 'ledger_reconciles', label: 'Wallet ledger reconciles to the request', checked: false },
            { key: 'beneficiary_verified', label: 'Beneficiary verified, no recent bank change', checked: false },
            { key: 'tds_posted', label: 'TDS posted · GST not applicable', checked: false },
          ],
          defaultRemark: '',
        });
      });
    }

    return list;
  }, [rawPayments, rawWithdrawals, activeTab]);

  // Tab-scoped items (used for type filter pill counts AND filteredItems)
  const tabScopedItems = useMemo(() => {
    return items.filter((item) => {
      if (activeTab === 'with_me') return item.status === 'with_me';
      if (activeTab === 'waiting_sm') return item.status === 'waiting_sm';
      if (activeTab === 'with_admin') return item.status === 'with_admin';
      if (activeTab === 'sent_back') return item.status === 'sent_back';
      if (activeTab === 'paid_today') return item.status === 'paid_today';
      if (activeTab === 'exceptions') return Boolean(item.isSlaBreached);
      return true;
    });
  }, [items, activeTab]);

  // Tab counts
  const tabCounts = useMemo(() => {
    return {
      with_me: items.filter((i) => i.status === 'with_me').length,
      waiting_sm: items.filter((i) => i.status === 'waiting_sm').length,
      with_admin: items.filter((i) => i.status === 'with_admin').length,
      sent_back: items.filter((i) => i.status === 'sent_back').length,
      paid_today: items.filter((i) => i.status === 'paid_today').length,
      exceptions: items.filter((i) => i.isSlaBreached).length,
      all: items.length,
    };
  }, [items]);

  const TYPE_FILTER_OPTIONS: Array<{
    key: Exclude<PaymentTypeFilter, 'all'>;
    itemType: QueueItemType;
    label: string;
    activeClass: string;
    idleClass: string;
  }> = [
    { key: 'wallet', itemType: 'WALLET_PAYOUT', label: 'Wallet payout', activeClass: 'bg-purple-700 text-white shadow-2xs', idleClass: 'text-purple-700 hover:bg-purple-50' },
    { key: 'rc_customer_payment', itemType: 'RC_CUSTOMER_PAYMENT', label: 'RC - Customer payment', activeClass: 'bg-emerald-700 text-white shadow-2xs', idleClass: 'text-emerald-700 hover:bg-emerald-50' },
    { key: 'rc_loan_closure', itemType: 'RC_LOAN_CLOSURE', label: 'RC - Loan closure', activeClass: 'bg-blue-700 text-white shadow-2xs', idleClass: 'text-blue-700 hover:bg-blue-50' },
    { key: 'rc_rto', itemType: 'RC_RTO_CHARGES', label: 'RC - RTO', activeClass: 'bg-cyan-700 text-white shadow-2xs', idleClass: 'text-cyan-700 hover:bg-cyan-50' },
    { key: 'rc_insurance', itemType: 'RC_INSURANCE', label: 'RC - Insurance', activeClass: 'bg-indigo-700 text-white shadow-2xs', idleClass: 'text-indigo-700 hover:bg-indigo-50' },
    { key: 'rc_seller_payment', itemType: 'RC_SELLER_PAYMENT', label: 'RC - Seller payment', activeClass: 'bg-violet-700 text-white shadow-2xs', idleClass: 'text-violet-700 hover:bg-violet-50' },
    { key: 'rc_challan', itemType: 'RC_CHALLAN', label: 'RC - Challan', activeClass: 'bg-amber-700 text-white shadow-2xs', idleClass: 'text-amber-700 hover:bg-amber-50' },
    { key: 'rc_puc', itemType: 'RC_PUC', label: 'RC - PUC', activeClass: 'bg-slate-700 text-white shadow-2xs', idleClass: 'text-slate-700 hover:bg-slate-200/70' },
    { key: 'rc_other', itemType: 'RC_PAYMENT', label: 'RC - Other', activeClass: 'bg-slate-800 text-white shadow-2xs', idleClass: 'text-slate-600 hover:bg-slate-200/70' },
  ];

  // Filter items based on activeTab, typeFilter, and searchQuery
  const filteredItems = useMemo(() => {
    const selectedOpt = TYPE_FILTER_OPTIONS.find((opt) => opt.key === typeFilter);
    return tabScopedItems.filter((item) => {
      // Type filter
      if (selectedOpt && item.type !== selectedOpt.itemType) return false;

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const match =
          item.requestCode.toLowerCase().includes(q) ||
          item.beneficiaryName.toLowerCase().includes(q) ||
          item.sourceTitle.toLowerCase().includes(q) ||
          item.sourceSubtitle.toLowerCase().includes(q) ||
          item.typeSubLabel.toLowerCase().includes(q) ||
          String(item.amount).includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [tabScopedItems, typeFilter, searchQuery]);

  // Dynamic KPIs
  const withMeItems = useMemo(() => items.filter((i) => i.status === 'with_me'), [items]);
  const withMeAmount = useMemo(() => withMeItems.reduce((acc, i) => acc + i.amount, 0), [withMeItems]);
  const withMeWalletCount = useMemo(() => withMeItems.filter((i) => i.type === 'WALLET_PAYOUT').length, [withMeItems]);
  const withMeRcCount = useMemo(() => withMeItems.filter((i) => i.type !== 'WALLET_PAYOUT').length, [withMeItems]);

  const oldestBreachedItem = useMemo(() => {
    return (
      items.find((i) => i.isSlaBreached && (i.status === 'with_me' || i.status === 'waiting_sm')) ||
      withMeItems[0] ||
      items.find((i) => i.status === 'waiting_sm') ||
      null
    );
  }, [items, withMeItems]);

  const approvedTodayItems = useMemo(() => {
    const todayStr = new Date().toLocaleDateString('en-CA');
    const currentUserId = user?.id != null ? Number(user.id) : null;
    return items.filter((i) => {
      if (i.status !== 'with_admin' && i.status !== 'paid_today') return false;
      if (!i.accountantApprovedAt) return false;
      const d = new Date(i.accountantApprovedAt);
      if (Number.isNaN(d.getTime())) return false;
      if (d.toLocaleDateString('en-CA') !== todayStr) return false;
      if (currentUserId != null && i.accountantApprovedBy != null) {
        return Number(i.accountantApprovedBy) === currentUserId;
      }
      return true;
    });
  }, [items, user?.id]);
  const approvedTodayAmount = useMemo(() => approvedTodayItems.reduce((acc, i) => acc + i.amount, 0), [approvedTodayItems]);

  const lockedAllItems = useMemo(() => items.filter((i) => i.status !== 'paid_today' && i.status !== 'sent_back'), [items]);
  const lockedAllAmount = useMemo(() => lockedAllItems.reduce((acc, i) => acc + i.amount, 0), [lockedAllItems]);

  const isSelectableForAdminPush = (item: PaymentsHubItem) =>
    item.status === 'with_me' && Boolean(item.isL2Reviewed);

  const selectableFilteredItems = useMemo(() => {
    return filteredItems.filter(isSelectableForAdminPush);
  }, [filteredItems]);

  const selectedItemsList = useMemo(() => {
    return selectableFilteredItems.filter((i) => selectedIds.has(String(i.id)));
  }, [selectableFilteredItems, selectedIds]);

  const selectedTotalAmount = useMemo(() => {
    return selectedItemsList.reduce((acc, i) => acc + i.amount, 0);
  }, [selectedItemsList]);

  // Checkbox selection (only L2 checklist+MPIN reviewed items can be selected to push to Admin)
  const handleToggleSelectAll = () => {
    if (selectableFilteredItems.length === 0) {
      toast.info('Review each request one by one (L2 checklist & MPIN) before selecting to push to Admin.');
      return;
    }
    if (selectedItemsList.length === selectableFilteredItems.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(selectableFilteredItems.map((i) => String(i.id))));
    }
  };

  const toggleItemSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleToggleSelectRow = (item: PaymentsHubItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isSelectableForAdminPush(item)) {
      toast.info(
        item.status !== 'with_me'
          ? 'Only reviewed requests in With me - L2 can be selected to push to Admin.'
          : 'Open this request, complete the L2 checklist, and verify with MPIN first.'
      );
      return;
    }
    toggleItemSelection(String(item.id));
  };

  // Row Click: toggle selection if already L2 semi-approved; otherwise open review modal
  const handleRowClick = (item: PaymentsHubItem) => {
    if (item.isL2Reviewed) {
      if (isSelectableForAdminPush(item)) {
        toggleItemSelection(String(item.id));
      } else {
        toast.info(`${item.requestCode} is already L2 verified.`);
      }
      return;
    }
    if (item.type === 'WALLET_PAYOUT') {
      setSelectedWalletItem(item);
    } else {
      setSelectedRcItem(item);
    }
  };

  // Step 1 Action Handler: One-by-one L2 Checklist + MPIN Verification (marks ready to select & push)
  const handleReviewApproveItem = async (item: PaymentsHubItem, remark: string, mpin: string) => {
    try {
      await api.patch(`/accountant/payments/${item.rawId}/semi-approve`, {
        mpin,
        verifyMpin: true,
        checklist_verified: true,
        accountant_remarks: remark,
      });

      await queryClient.invalidateQueries({ queryKey: ['accountant-payments-hub'] });
      await queryClient.invalidateQueries({ queryKey: ['accountant-withdrawals-hub'] });
      await queryClient.invalidateQueries({ queryKey: ['account-payments'] });

      toast.success(`${item.requestCode} L2 checklist & MPIN verified! Select reviewed requests to push to Admin.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'L2 verification failed');
      throw err;
    }
  };

  // Step 2 Action Handler: Push verified request(s) to Admin
  const handlePushToAdminItem = async (item: PaymentsHubItem, remark: string, mpin: string) => {
    try {
      if (item.type === 'WALLET_PAYOUT') {
        await api.patch(`/payouts/withdrawals/${item.rawId}`, {
          status: 'accountant_approved',
          remarks: item.accountantRemark || remark,
          mpin,
          verifyMpin: true,
          requireL2Review: true,
        });
      } else {
        await api.patch(`/accountant/payments/${item.rawId}/status`, {
          status: 'accountant_approval',
          accountant_remarks: item.accountantRemark || remark,
          mpin,
          verifyMpin: true,
          requireL2Review: true,
        });
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || `Failed to push ${item.requestCode} to Admin`);
      throw err;
    }
  };

  const handleRejectItem = async (item: PaymentsHubItem, remark: string) => {
    try {
      if (item.type === 'WALLET_PAYOUT') {
        await api.patch(`/payouts/withdrawals/${item.rawId}`, {
          status: 'rejected',
          remarks: remark,
        }).catch(() => null);
      } else {
        await api.patch(`/accountant/payments/${item.rawId}/status`, {
          status: 'rejected',
          accountant_remarks: remark,
        });
      }

      await queryClient.invalidateQueries({ queryKey: ['accountant-payments-hub'] });
      await queryClient.invalidateQueries({ queryKey: ['account-payments'] });
      toast.success(`${item.requestCode} rejected.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Rejection failed');
      throw err;
    }
  };

  const handleSendBackItem = async (item: PaymentsHubItem, remark: string) => {
    try {
      if (item.type === 'WALLET_PAYOUT') {
        await api.patch(`/payouts/withdrawals/${item.rawId}`, {
          status: 'rejected',
          remarks: `Sent back: ${remark}`,
        }).catch(() => null);
      } else {
        await api.patch(`/accountant/payments/${item.rawId}/status`, {
          status: 'rejected',
          accountant_remarks: `Sent back: ${remark}`,
        });
      }

      await queryClient.invalidateQueries({ queryKey: ['accountant-payments-hub'] });
      await queryClient.invalidateQueries({ queryKey: ['account-payments'] });
      toast.success(`${item.requestCode} sent back for revision.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Failed to send back');
      throw err;
    }
  };

  const handleBulkApprove = async (selectedList: PaymentsHubItem[], remark: string, mpin: string) => {
    const unreviewed = selectedList.filter((it) => !isSelectableForAdminPush(it));
    if (unreviewed.length > 0) {
      toast.error('Only requests verified one by one (L2 checklist & MPIN) can be pushed to Admin.');
      return;
    }
    for (const it of selectedList) {
      await handlePushToAdminItem(it, remark, mpin);
    }
    await queryClient.invalidateQueries({ queryKey: ['accountant-payments-hub'] });
    await queryClient.invalidateQueries({ queryKey: ['accountant-withdrawals-hub'] });
    await queryClient.invalidateQueries({ queryKey: ['account-payments'] });
    setSelectedIds(new Set());
    toast.success(`Batch of ${selectedList.length} verified request(s) pushed to Admin!`);
  };

  const handleExport = () => {
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [
        ['Request', 'Type', 'Beneficiary', 'Bank', 'Account', 'Amount', 'Checks', 'SLA'].join(','),
        ...filteredItems.map((i) =>
          [
            i.requestCode,
            i.typeBadgeLabel,
            `"${i.beneficiaryName}"`,
            i.bankName,
            `**${i.accountMask}`,
            i.amount,
            `"${i.checksCount}"`,
            `"${i.slaLeftText}"`,
          ].join(',')
        ),
      ].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Payments_Hub_Queue_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Queue exported successfully.');
  };

  return (
    <div className="space-y-2.5">
      {/* 1. Header with Tally Prime Status and Export Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">Payments Hub</h1>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Wallet payouts and RC loan payments in one unified approval queue.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {/* Interactive Tally Cloud Connection Badge */}
          <button
            type="button"
            onClick={() => setIsTallyModalOpen(true)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition shadow-2xs cursor-pointer ${
              tallyStatus?.connected
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
            }`}
            title="Click to view Tally Prime status"
          >
            <span className="relative flex h-2 w-2">
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  tallyStatus?.connected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span
                className={`relative inline-flex rounded-full h-2 w-2 ${
                  tallyStatus?.connected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
            </span>
            <span>
              {tallyStatus?.connected
                ? 'Tally Connected'
                : 'Tally Offline'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              refetchPayments();
              refetchWithdrawals();
              toast.success('Refreshing payment queue...');
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition"
            title="Refresh queue"
          >
            <RotateCw className={`w-3.5 h-3.5 text-slate-500 ${isFetchingPayments ? 'animate-spin text-[#0d7489]' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* 2. Status Filter Tabs (Pills) */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 pb-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('with_me')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition shadow-2xs ${
            activeTab === 'with_me'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span>With me - L2</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
              activeTab === 'with_me' ? 'bg-white/20 text-white' : 'bg-teal-100 text-[#0d7489]'
            }`}
          >
            {tabCounts.with_me}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('waiting_sm')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition shadow-2xs ${
            activeTab === 'waiting_sm'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span>Waiting on SM</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
              activeTab === 'waiting_sm' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {tabCounts.waiting_sm}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('with_admin')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition shadow-2xs ${
            activeTab === 'with_admin'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span>With Admin</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
              activeTab === 'with_admin' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {tabCounts.with_admin}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sent_back')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition shadow-2xs ${
            activeTab === 'sent_back'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span>Sent back</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
              activeTab === 'sent_back' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {tabCounts.sent_back}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('paid_today')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition shadow-2xs ${
            activeTab === 'paid_today'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span>Paid today</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
              activeTab === 'paid_today' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {tabCounts.paid_today}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('exceptions')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition shadow-2xs ${
            activeTab === 'exceptions'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span>Exceptions</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
              activeTab === 'exceptions' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {tabCounts.exceptions}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition shadow-2xs ${
            activeTab === 'all'
              ? 'bg-[#0d7489] text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span>All</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
              activeTab === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {tabCounts.all}
          </span>
        </button>
      </div>

      {/* 3. KPI Cards Strip (4 Cards) - Compact & Clean */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {/* Card 1: With me */}
        <div className="rounded-xl border-2 border-slate-300 bg-white p-3 shadow-xs min-h-[78px] flex flex-col justify-between hover:shadow-sm transition">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <span className="w-2 h-2 rounded-full bg-[#0d7489]" />
            <span>With me</span>
          </div>
          <div className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums tracking-tight">
            ₹{withMeAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500">
            {withMeItems.length} requests · {withMeWalletCount} wallet · {withMeRcCount} RC
          </div>
        </div>

        {/* Card 2: Oldest pending */}
        <div
          className={`rounded-xl border-2 bg-white p-3 shadow-xs min-h-[78px] flex flex-col justify-between hover:shadow-sm transition ${
            oldestBreachedItem?.isSlaBreached ? 'border-rose-300' : 'border-amber-300'
          }`}
        >
          <div
            className={`flex items-center gap-1.5 text-xs font-bold ${
              oldestBreachedItem?.isSlaBreached ? 'text-rose-700' : 'text-amber-700'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                oldestBreachedItem?.isSlaBreached ? 'bg-rose-500' : 'bg-amber-500'
              }`}
            />
            <span>Oldest pending</span>
          </div>
          <div
            className={`text-xl sm:text-2xl font-bold tabular-nums tracking-tight whitespace-nowrap overflow-hidden text-ellipsis ${
              oldestBreachedItem?.isSlaBreached ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {oldestBreachedItem ? (oldestBreachedItem.slaDurationText || 'None') : 'None'}
          </div>
          <div
            className={`text-[11px] font-medium truncate ${
              oldestBreachedItem?.isSlaBreached ? 'text-rose-600' : 'text-slate-500'
            }`}
          >
            {oldestBreachedItem
              ? `${oldestBreachedItem.requestCode} · ${
                  oldestBreachedItem.isSlaBreached ? 'SLA breached' : 'In queue'
                }`
              : 'All SLAs on track'}
          </div>
        </div>

        {/* Card 3: Approved by me today */}
        <div className="rounded-xl border-2 border-slate-300 bg-white p-3 shadow-xs min-h-[78px] flex flex-col justify-between hover:shadow-sm transition">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Approved by me today</span>
          </div>
          <div className="text-xl sm:text-2xl font-bold text-emerald-600 tabular-nums tracking-tight">
            ₹{approvedTodayAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500">
            {approvedTodayItems.length} requests
          </div>
        </div>

        {/* Card 4: Locked across all stages */}
        <div className="rounded-xl border-2 border-slate-300 bg-white p-3 shadow-xs min-h-[78px] flex flex-col justify-between hover:shadow-sm transition">
          <div className="text-xs font-bold text-slate-700">
            Locked across all stages
          </div>
          <div className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums tracking-tight">
            ₹{lockedAllAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500">
            {lockedAllItems.length} open requests
          </div>
        </div>
      </div>

      {/* 4. Secondary Filter Bar & Bulk Approve Button */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        {/* Left: Type Filter Chips */}
        {(() => {
          const primaryTypes = TYPE_FILTER_OPTIONS.slice(0, 5);
          const extraTypes = TYPE_FILTER_OPTIONS.slice(5);
          const isExtraActive = extraTypes.some((opt) => opt.key === typeFilter);
          const renderTypeChip = (opt: (typeof TYPE_FILTER_OPTIONS)[number]) => {
            const count = tabScopedItems.filter((i) => i.type === opt.itemType).length;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTypeFilter(opt.key)}
                className={`px-2 py-0.5 rounded-md font-bold text-xs transition ${
                  typeFilter === opt.key ? opt.activeClass : opt.idleClass
                }`}
              >
                {opt.label} · {count}
              </button>
            );
          };

          return (
            <div className="flex flex-col items-start gap-1">
              <div className="inline-flex flex-col gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-300 text-xs">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setTypeFilter('all')}
                    className={`px-2 py-0.5 rounded-md font-bold text-xs transition ${
                      typeFilter === 'all'
                        ? 'bg-slate-800 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All types · {tabScopedItems.length}
                  </button>
                  {primaryTypes.map(renderTypeChip)}
                  <button
                    type="button"
                    onClick={() => setShowMoreTypes((prev) => !prev)}
                    aria-expanded={showMoreTypes}
                    title={showMoreTypes ? 'Hide extra payment types' : 'Show more payment types'}
                    className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded-md transition cursor-pointer ${
                      showMoreTypes || isExtraActive
                        ? 'bg-white text-slate-900 border border-slate-300 shadow-2xs'
                        : 'text-slate-600 hover:bg-white/80 hover:text-slate-900'
                    }`}
                  >
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${
                        showMoreTypes ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>

                {showMoreTypes && (
                  <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-200">
                    {extraTypes.map(renderTypeChip)}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* Right: Search Box & Bulk Approve Action */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 self-end lg:self-auto w-full lg:w-auto justify-end">
          {/* Search box */}
          <div className="relative w-full sm:w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search request, DSA, customer, UTR..."
              className="w-full pl-7.5 pr-3 py-1 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#0d7489] bg-white shadow-2xs"
            />
          </div>

          {/* Right CTA Button */}
          <button
            type="button"
            disabled={selectedItemsList.length === 0}
            onClick={() => {
              if (selectedItemsList.length === 0) {
                toast.info('Review requests one by one (checklist & MPIN), then select them to push to Admin.');
                return;
              }
              setIsBulkOtpModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0d7489] hover:bg-[#0b6173] text-white text-xs font-bold shadow-xs transition disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <span>
              Push to Admin ({selectedItemsList.length}) · ₹
              {selectedTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} · MPIN
            </span>
          </button>
        </div>
      </div>

      {/* 5. Main Unified Queue Table */}
      <div className="overflow-x-auto rounded-xl border-2 border-slate-300 bg-white shadow-xs">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100 border-b-2 border-slate-300 text-[10px] font-bold uppercase tracking-wider text-slate-700">
              <th className="py-2 px-2.5 border-r border-slate-300 w-10 text-center">
                <input
                  type="checkbox"
                  checked={selectableFilteredItems.length > 0 && selectedItemsList.length === selectableFilteredItems.length}
                  disabled={selectableFilteredItems.length === 0}
                  onChange={handleToggleSelectAll}
                  title={
                    selectableFilteredItems.length > 0
                      ? 'Select all L2-reviewed requests to push to Admin'
                      : 'Complete one-by-one L2 review & MPIN on requests first'
                  }
                  className="rounded border-slate-300 text-[#0d7489] focus:ring-[#0d7489] disabled:opacity-40 disabled:cursor-not-allowed"
                />
              </th>
              <th className="py-2 px-2.5 border-r border-slate-300 whitespace-nowrap">Request</th>
              <th className="py-2 px-2.5 border-r border-slate-300 whitespace-nowrap">Type</th>
              <th className="py-2 px-2.5 border-r border-slate-300">Beneficiary · Verification</th>
              <th className="py-2 px-2.5 border-r border-slate-300">Source · Context</th>
              <th className="py-2 px-2.5 border-r border-slate-300 text-center whitespace-nowrap">RC Ledger</th>
              <th className="py-2 px-2.5 text-right border-r border-slate-300 whitespace-nowrap">Amount</th>
              <th className="py-2 px-2.5 border-r border-slate-300 whitespace-nowrap text-center">Checks</th>
              <th className="py-2 px-2.5 whitespace-nowrap">Stage · SLA</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-slate-500 text-xs font-medium">
                  No payment requests found in this view.
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => {
                const canSelect = isSelectableForAdminPush(item);
                const isSelected = canSelect && selectedIds.has(String(item.id));

                return (
                  <tr
                    key={item.id}
                    onClick={() => handleRowClick(item)}
                    className={`hover:bg-teal-50/20 transition cursor-pointer ${
                      isSelected ? 'bg-teal-50/20' : 'even:bg-slate-50/40'
                    }`}
                  >
                    {/* Checkbox */}
                    <td
                      className="py-1.5 px-2.5 border-r border-slate-200 text-center"
                      onClick={(e) => handleToggleSelectRow(item, e)}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={!canSelect}
                        onChange={() => {}}
                        title={
                          canSelect
                            ? 'Select to push to Admin'
                            : item.status !== 'with_me'
                            ? 'Only L2-reviewed requests can be pushed to Admin'
                            : 'Open request to verify L2 checklist & MPIN first'
                        }
                        className="rounded border-slate-300 text-[#0d7489] focus:ring-[#0d7489] disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                    </td>

                    {/* Request */}
                    <td className="py-1.5 px-2.5 border-r border-slate-200 whitespace-nowrap">
                      <div className="font-mono text-xs font-bold text-slate-900">{item.requestCode}</div>
                      <div className="text-[10px] text-slate-400 font-medium">
                        {item.requestDate} · {item.requestTime}
                      </div>
                    </td>

                    {/* Type */}
                    <td className="py-1.5 px-2.5 border-r border-slate-200 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[9px] font-bold uppercase tracking-wider ${item.typeBadgeClass}`}
                      >
                        {item.typeBadgeLabel}
                      </span>
                      <div className="text-[10.5px] text-slate-500 mt-0.5">{item.typeSubLabel}</div>
                    </td>

                    {/* Beneficiary · Verification */}
                    <td className="py-1.5 px-2.5 border-r border-slate-200">
                      <div className="font-bold text-slate-900 text-xs">{item.beneficiaryName}</div>
                      <div className="text-[10.5px] text-slate-500 mt-0.5 flex items-center gap-1">
                        <span>{item.verificationText}</span>
                      </div>
                    </td>

                    {/* Source · Context */}
                    <td className="py-1.5 px-2.5 border-r border-slate-200">
                      <div className="font-semibold text-slate-900 text-xs">{item.sourceTitle}</div>
                      <div className="text-[10.5px] text-slate-500 mt-0.5">{item.sourceSubtitle}</div>
                    </td>

                    {/* RC Ledger (Marked Position between Source·Context and Amount) */}
                    <td
                      className="py-1.5 px-2.5 border-r border-slate-200 text-center whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {item.loanId ? (
                        <button
                          type="button"
                          onClick={(e) => handleOpenRcLedger(item, e)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-teal-50 hover:bg-teal-100 text-[#0d7489] hover:text-[#0b6173] border border-teal-300 hover:border-teal-400 text-xs font-bold transition shadow-2xs cursor-pointer group"
                          title={`Open RC Bill Ledger for Loan #${item.loanId}`}
                        >
                          <FileText className="w-3.5 h-3.5 text-[#0d7489] group-hover:scale-110 transition-transform" />
                          <span>RC Ledger</span>
                        </button>
                      ) : (
                        <span className="text-slate-300 text-xs font-medium">—</span>
                      )}
                    </td>

                    {/* Amount - Default font style (No monospace) */}
                    <td className="py-1.5 px-2.5 text-right border-r border-slate-200 whitespace-nowrap">
                      <div className="font-bold text-slate-900 tabular-nums text-xs sm:text-sm">
                        ₹{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{item.amountMetaText}</div>
                    </td>

                    {/* Checks */}
                    <td className="py-1.5 px-2.5 border-r border-slate-200 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          item.checksTone === 'emerald'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : item.checksTone === 'amber'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-teal-50 text-teal-800 border border-teal-200'
                        }`}
                      >
                        {item.checksCount}
                      </span>
                    </td>

                    {/* Stage · SLA */}
                    <td className="py-1.5 px-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1 mb-0.5">
                        <div
                          className={`h-1.5 w-5 rounded-full ${
                            item.isSlaBreached ? 'bg-rose-500' : 'bg-teal-500'
                          }`}
                        />
                        <div
                          className={`h-1.5 w-5 rounded-full ${
                            item.slaProgressPercent > 50
                              ? item.isSlaBreached
                                ? 'bg-rose-500'
                                : 'bg-teal-500'
                              : 'bg-slate-200'
                          }`}
                        />
                        <div
                          className={`h-1.5 w-5 rounded-full ${
                            item.slaProgressPercent > 80
                              ? item.isSlaBreached
                                ? 'bg-rose-500'
                                : 'bg-teal-500'
                              : 'bg-slate-200'
                          }`}
                        />
                      </div>
                      <div
                        className={`text-[10px] font-semibold ${
                          item.isSlaBreached ? 'text-rose-600' : 'text-slate-600'
                        }`}
                      >
                        {item.slaLeftText}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Wallet Payout Review Modal */}
      {selectedWalletItem && (
        <WalletPayoutReviewModal
          item={selectedWalletItem}
          onClose={() => setSelectedWalletItem(null)}
          onApprove={handleReviewApproveItem}
          onReject={handleRejectItem}
          onSendBack={handleSendBackItem}
        />
      )}

      {/* RC Loan Payment Review Modal */}
      {selectedRcItem && (
        <RcPaymentReviewModal
          item={selectedRcItem}
          onClose={() => setSelectedRcItem(null)}
          onViewDoc={(doc) => setPreviewDoc({ url: doc.url, fileName: doc.name })}
          onApprove={handleReviewApproveItem}
          onReject={handleRejectItem}
          onSendBack={handleSendBackItem}
          onOpenLedger={(item) => handleOpenRcLedger(item)}
        />
      )}

      {/* Bulk Approval OTP Modal */}
      {isBulkOtpModalOpen && (
        <BulkApprovalOtpModal
          items={selectedItemsList}
          onClose={() => setIsBulkOtpModalOpen(false)}
          onConfirm={handleBulkApprove}
        />
      )}

      {/* RC Folio & Ledger Modal */}
      {showLedgerModal && viewingLedger && (
        <LedgerDetailModal
          isOpen={showLedgerModal}
          onClose={() => {
            setShowLedgerModal(false);
            setViewingLedger(null);
            setLedgerLoanDetails(null);
          }}
          loanDetails={ledgerLoanDetails}
          viewingLedger={viewingLedger}
          userRole="accountant"
          onApprove={async (paymentId, options) => {
            try {
              await api.post(`/accountant/payments/approve/${paymentId}`, options);
              toast.success('Payment approved successfully');
              setShowLedgerModal(false);
              setViewingLedger(null);
              setLedgerLoanDetails(null);
              refetchPayments();
            } catch (err: any) {
              toast.error(err.message || 'Approval failed');
            }
          }}
          onReject={async (paymentId, remarks) => {
            try {
              await api.post(`/accountant/payments/reject/${paymentId}`, { remarks });
              toast.success('Payment rejected');
              setShowLedgerModal(false);
              setViewingLedger(null);
              setLedgerLoanDetails(null);
              refetchPayments();
            } catch (err: any) {
              toast.error(err.message || 'Rejection failed');
            }
          }}
        />
      )}

      {/* Document Viewer Modal */}
      {previewDoc && (
        <DraggableDocumentViewer
          url={previewDoc.url}
          fileName={previewDoc.fileName}
          onClose={() => setPreviewDoc(null)}
        />
      )}

      {/* Tally Cloud Connection & Tunnel Modal */}
      <TallyCloudConnectionModal
        isOpen={isTallyModalOpen}
        onClose={() => setIsTallyModalOpen(false)}
        onConnectionSuccess={() => {
          refetchTallyStatus();
          refetchPayments();
        }}
      />
    </div>
  );
}

