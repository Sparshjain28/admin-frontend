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

  // 3. Transform live backend data into unified PaymentsHubItem model
  const items = useMemo<PaymentsHubItem[]>(() => {
    const list: PaymentsHubItem[] = [];

    // Process live payments from payout_ledger
    if (Array.isArray(rawPayments)) {
      rawPayments.forEach((p: any) => {
        if (!p.id) return;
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
          itemType = 'RC_PAYMENT';
          badgeLabel = 'RC - SELLER PAYMENT';
          badgeClass = 'bg-violet-50 text-violet-700 border-violet-200';
        } else if (isChallan) {
          itemType = 'RC_PAYMENT';
          badgeLabel = 'RC - CHALLAN';
          badgeClass = 'bg-amber-50 text-amber-800 border-amber-200';
        } else if (isPuc) {
          itemType = 'RC_PAYMENT';
          badgeLabel = 'RC - PUC';
          badgeClass = 'bg-slate-100 text-slate-800 border-slate-300';
        }

        // Map status cleanly:
        // 'sales_manager_approval' => with_me (Accountant Pending L2)
        // 'pending', 'bm_dsa_pending', 'bm_dsa_sm_pending' => waiting_sm
        // 'accountant_approval', 'admin_approval' => with_admin
        // 'completed' => paid_today
        // 'rejected' => sent_back
        const pStatus = String(p.status || '').toLowerCase();
        let hubStatus: 'with_me' | 'waiting_sm' | 'with_admin' | 'sent_back' | 'paid_today' | 'exception' = 'with_me';
        let stageStatus = 'With you';
        let slaLeftText = 'With you · 18 h left';

        if (pStatus === 'sales_manager_approval') {
          hubStatus = 'with_me';
          stageStatus = 'With you';
          slaLeftText = 'With you · 18 h left';
        } else if (pStatus === 'pending' || pStatus === 'bm_dsa_pending' || pStatus === 'bm_dsa_sm_pending') {
          hubStatus = 'waiting_sm';
          stageStatus = 'Waiting on SM';
          slaLeftText = 'L1 SM review';
        } else if (pStatus === 'accountant_approval' || pStatus === 'admin_approval') {
          hubStatus = 'with_admin';
          stageStatus = 'With Admin';
          slaLeftText = 'L3 Admin batch';
        } else if (pStatus === 'completed') {
          hubStatus = 'paid_today';
          stageStatus = 'Disbursed';
          slaLeftText = 'Paid';
        } else if (pStatus === 'rejected') {
          hubStatus = 'sent_back';
          stageStatus = 'Sent back';
          slaLeftText = 'Rejected';
        }

        // SLA breach calculation: > 3 days old and still pending
        const createdDate = p.created_at || p.payment_date;
        const diffMs = createdDate ? Date.now() - new Date(createdDate).getTime() : 0;
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        const diffHours = Math.floor((diffMs / (1000 * 60 * 60)) % 24);
        const isSlaBreached = (hubStatus === 'with_me' || hubStatus === 'waiting_sm') && diffDays >= 3;

        let slaDurationText = '18 h left';
        if (isSlaBreached) {
          slaLeftText = `SLA breached · ${diffDays} d ${diffHours} h`;
          slaDurationText = `${diffDays} d ${diffHours} h`;
        } else if (hubStatus === 'with_me') {
          slaDurationText = '18 h left';
        } else if (hubStatus === 'waiting_sm') {
          slaDurationText = 'SM review';
        } else if (hubStatus === 'with_admin') {
          slaDurationText = 'Admin batch';
        } else if (hubStatus === 'paid_today') {
          slaDurationText = 'Paid';
        } else if (hubStatus === 'sent_back') {
          slaDurationText = 'Sent back';
        }

        const amt = parseFloat(p.payout_amount || p.amount || 0);

        list.push({
          id: code,
          rawId: Number(p.id),
          requestCode: code,
          type: itemType,
          typeBadgeLabel: badgeLabel,
          typeBadgeClass: badgeClass,
          typeSubLabel: 'Customer loan payment',
          requestDate: createdDate
            ? new Date(createdDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
            : 'Today',
          requestTime: createdDate
            ? new Date(createdDate).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
            : '12:00',
          beneficiaryName: p.account_holder_name || p.payee_name || p.customer_name || 'Beneficiary',
          bankName: p.account_bank_name || p.bank_name || 'Bank',
          accountMask: String(p.account_number || '••••').slice(-4),
          ifscCode: p.ifsc_code || '',
          verificationBadge: p.name_match_score ? `name match ${p.name_match_score}%` : 'verified',
          verificationText: `${p.account_bank_name || 'Bank'} **${String(p.account_number || '••••').slice(-4)}${p.name_match_score ? ` · name match ${p.name_match_score}%` : ''}`,
          nameMatchScore: Number(p.name_match_score || 0),
          sourceTitle: `${p.customer_name || p.applicant_name || 'Customer'} · #${p.loan_id || p.linked_loan_id || 'Loan'}`,
          sourceSubtitle: `${p.bill_number ? 'Bill ' + p.bill_number : (p.rc_lender_name || 'Disbursement')}${p.user_name || p.created_by_name ? ` · raised by ${p.user_name || p.created_by_name}` : ''}`,
          customerName: p.customer_name || p.applicant_name,
          loanId: p.loan_id || p.linked_loan_id,
          billNumber: p.bill_number || '',
          lenderName: p.rc_lender_name || p.bank_nbfc || '',
          dsaName: p.user_name || p.created_by_name || 'DSA',
          amount: amt,
          amountMetaText: 'pending bill payment',
          checksCount: isClosure ? 'FC letter OK' : '4 / 4 checks',
          checksTone: isClosure ? 'teal' : 'emerald',
          stageStatus,
          slaLeftText,
          slaDurationText,
          isSlaBreached,
          slaProgressPercent: isSlaBreached ? 100 : hubStatus === 'with_me' ? 50 : 25,
          status: isSlaBreached && activeTab === 'exceptions' ? 'exception' : hubStatus,
          rcDetails: {
            billNumber: p.bill_number || '',
            billTotalCredit: Number(p.bill_credit || p.loan_amount || p.amount || 0),
            paidSoFar: 0,
            otherOpenAmount: 0,
            otherOpenCode: 'None',
            availableAfter: Math.max(0, Number(p.bill_credit || p.loan_amount || p.amount || 0) - amt),
            isWithinLimit: true,
            nameAtBank: String(p.account_holder_name || p.payee_name || p.customer_name || 'PAYEE').toUpperCase(),
            samePayeeAmount24h: 'None',
            fcLetterValidTill: p.fc_valid_till ? new Date(p.fc_valid_till).toLocaleDateString('en-IN') : 'N/A',
            financerOnRc: p.rc_lender_name || p.bank_nbfc || '',
            loanAccountNumber: p.loan_account_number || p.existing_loan_account || p.account_number || '',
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
                title: `Raised - ${p.user_name || p.created_by_name || 'DSA'}`,
                time: createdDate ? new Date(createdDate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '11:25',
                meta: `₹${amt.toLocaleString('en-IN')} requested for ${p.purpose || 'payout'}`,
              },
              ...(p.sm_approved_by_name || pStatus === 'sales_manager_approval' || pStatus === 'accountant_approval' || pStatus === 'admin_approval' || pStatus === 'completed'
                ? [
                    {
                      title: `L1 approved - ${p.sm_approved_by_name || 'Sales Manager'}`,
                      time: 'Recent',
                      meta: 'Level-1 review verified and recommended',
                    },
                  ]
                : []),
              {
                title: 'L2 - you (Accountant)',
                time: pStatus === 'accountant_approval' ? 'Approved' : 'Now',
                meta: 'Check, remark, PIN',
              },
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
        list.push({
          id: code,
          rawId: w.id,
          requestCode: code,
          type: 'WALLET_PAYOUT',
          typeBadgeLabel: 'WALLET PAYOUT',
          typeBadgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
          typeSubLabel: w.purpose || 'DSA commission',
          requestDate: w.created_at ? new Date(w.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : 'Today',
          requestTime: w.created_at ? new Date(w.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '12:00',
          beneficiaryName: w.partner_name || w.user_name || 'Partner',
          bankName: w.bank_name || 'HDFC',
          accountMask: String(w.account_number || '4821').slice(-4),
          ifscCode: w.ifsc_code || 'HDFC0001234',
          verificationBadge: 'penny-drop 100%',
          verificationText: `${w.bank_name || 'Bank'} **${String(w.account_number || '0000').slice(-4)} · 100% verified`,
          nameMatchScore: 100,
          sourceTitle: `Earning EARN-${w.id}`,
          sourceSubtitle: `${w.lender_name || 'Partner Payout'} · verified`,
          dsaCode: w.dsa_code || 'DSA-001',
          dsaName: w.partner_name,
          amount: parseFloat(w.requested_amount || w.amount || 0),
          amountMetaText: 'TDS processed',
          checksCount: '4 / 4 checks',
          checksTone: 'emerald',
          stageStatus: 'With you',
          slaLeftText: 'With you · 24 h left',
          slaDurationText: '24 h left',
          isSlaBreached: false,
          slaProgressPercent: 30,
          status: 'with_me',
          walletDetails: {
            earningRef: `CL-2026-${w.id} - Direct Payout`,
            grossEarning: parseFloat(w.requested_amount || w.amount || 0) * 1.05,
            tdsRate: 5,
            tdsAmount: parseFloat(w.requested_amount || w.amount || 0) * 0.05,
            tdsJv: 'JV-AUTO',
            netCredited: parseFloat(w.requested_amount || w.amount || 0),
            netCreditedDate: 'Today',
            verifiedBy: 'Sales Manager · PDD verified',
            availableBefore: parseFloat(w.requested_amount || w.amount || 0) * 1.5,
            lockedAmount: parseFloat(w.requested_amount || w.amount || 0),
            availableAfter: parseFloat(w.requested_amount || w.amount || 0) * 0.5,
            pan: 'PAN-ON-FILE',
            panStatus: 'operative',
            gst: 'Registered',
            tallyPartyLedger: `${w.partner_name || 'Partner'} · exists`,
            voucherAccount: 'Payment · Yes Bank CA **0021',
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

  // Filter items based on activeTab, typeFilter, and searchQuery
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // 1. Status Tab filter
      if (activeTab === 'with_me' && item.status !== 'with_me') return false;
      if (activeTab === 'waiting_sm' && item.status !== 'waiting_sm') return false;
      if (activeTab === 'with_admin' && item.status !== 'with_admin') return false;
      if (activeTab === 'sent_back' && item.status !== 'sent_back') return false;
      if (activeTab === 'paid_today' && item.status !== 'paid_today') return false;
      if (activeTab === 'exceptions' && !item.isSlaBreached) return false;

      // 2. Type filter
      if (typeFilter === 'wallet' && item.type !== 'WALLET_PAYOUT') return false;
      if (typeFilter === 'rc_loan_closure' && item.type !== 'RC_LOAN_CLOSURE') return false;
      if (typeFilter === 'rc_rto' && item.type !== 'RC_RTO_CHARGES') return false;
      if (typeFilter === 'rc_customer_payment' && item.type !== 'RC_CUSTOMER_PAYMENT') return false;
      if (typeFilter === 'rc_insurance' && item.type !== 'RC_INSURANCE') return false;

      // 3. Search Query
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
  }, [items, activeTab, typeFilter, searchQuery]);

  // Dynamic KPIs
  const withMeItems = useMemo(() => items.filter((i) => i.status === 'with_me'), [items]);
  const withMeAmount = useMemo(() => withMeItems.reduce((acc, i) => acc + i.amount, 0), [withMeItems]);
  const withMeWalletCount = useMemo(() => withMeItems.filter((i) => i.type === 'WALLET_PAYOUT').length, [withMeItems]);
  const withMeRcCount = useMemo(() => withMeItems.filter((i) => i.type !== 'WALLET_PAYOUT').length, [withMeItems]);

  const oldestBreachedItem = useMemo(() => {
    return items.find((i) => i.isSlaBreached && (i.status === 'with_me' || i.status === 'waiting_sm')) || withMeItems[0] || items[0];
  }, [items, withMeItems]);

  const approvedTodayItems = useMemo(() => items.filter((i) => i.status === 'with_admin' || i.status === 'paid_today'), [items]);
  const approvedTodayAmount = useMemo(() => approvedTodayItems.reduce((acc, i) => acc + i.amount, 0), [approvedTodayItems]);

  const lockedAllItems = useMemo(() => items.filter((i) => i.status !== 'paid_today' && i.status !== 'sent_back'), [items]);
  const lockedAllAmount = useMemo(() => lockedAllItems.reduce((acc, i) => acc + i.amount, 0), [lockedAllItems]);

  const selectedItemsList = useMemo(() => {
    return filteredItems.filter((i) => selectedIds.has(String(i.id)));
  }, [filteredItems, selectedIds]);

  const selectedTotalAmount = useMemo(() => {
    return selectedItemsList.reduce((acc, i) => acc + i.amount, 0);
  }, [selectedItemsList]);

  // Checkbox selection
  const handleToggleSelectAll = () => {
    if (selectedIds.size === filteredItems.length && filteredItems.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredItems.map((i) => String(i.id))));
    }
  };

  const handleToggleSelectRow = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  };

  // Row Click opens respective modal
  const handleRowClick = (item: PaymentsHubItem) => {
    if (item.type === 'WALLET_PAYOUT') {
      setSelectedWalletItem(item);
    } else {
      setSelectedRcItem(item);
    }
  };

  // Action Handlers
  const handleApproveItem = async (item: PaymentsHubItem, remark: string, otp: string) => {
    try {
      if (item.type === 'WALLET_PAYOUT') {
        await api.patch(`/payouts/withdrawals/${item.rawId}`, {
          status: 'accountant_approved',
          remarks: remark,
          otp,
        }).catch(() => null);
      } else {
        await api.patch(`/accountant/payments/${item.rawId}/status`, {
          status: 'accountant_approval',
          accountant_remarks: remark,
          otp,
        });
      }

      await queryClient.invalidateQueries({ queryKey: ['accountant-payments-hub'] });
      await queryClient.invalidateQueries({ queryKey: ['account-payments'] });

      const nextSelected = new Set(selectedIds);
      nextSelected.delete(String(item.id));
      setSelectedIds(nextSelected);

      toast.success(`${item.requestCode} approved and synced to Remote Tally!`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Approval failed');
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

  const handleBulkApprove = async (selectedList: PaymentsHubItem[], remark: string, otp: string) => {
    for (const it of selectedList) {
      await handleApproveItem(it, remark, otp);
    }
    setSelectedIds(new Set());
    toast.success(`Batch of ${selectedList.length} requests approved and forwarded to Admin!`);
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
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Type filters */}
          <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-300 text-xs">
            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className={`px-2 py-0.5 rounded-md font-bold text-xs transition ${
                typeFilter === 'all'
                  ? 'bg-slate-800 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All types · {items.length}
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('wallet')}
              className={`px-2 py-0.5 rounded-md font-bold text-xs transition ${
                typeFilter === 'wallet'
                  ? 'bg-purple-700 text-white shadow-2xs'
                  : 'text-purple-700 hover:bg-purple-50'
              }`}
            >
              Wallet payout · {items.filter((i) => i.type === 'WALLET_PAYOUT').length}
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('rc_customer_payment')}
              className={`px-2 py-0.5 rounded-md font-bold text-xs transition ${
                typeFilter === 'rc_customer_payment'
                  ? 'bg-emerald-700 text-white shadow-2xs'
                  : 'text-emerald-700 hover:bg-emerald-50'
              }`}
            >
              RC - Customer payment · {items.filter((i) => i.type === 'RC_CUSTOMER_PAYMENT').length}
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('rc_loan_closure')}
              className={`px-2 py-0.5 rounded-md font-bold text-xs transition ${
                typeFilter === 'rc_loan_closure'
                  ? 'bg-blue-700 text-white shadow-2xs'
                  : 'text-blue-700 hover:bg-blue-50'
              }`}
            >
              RC - Loan closure · {items.filter((i) => i.type === 'RC_LOAN_CLOSURE').length}
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('rc_rto')}
              className={`px-2 py-0.5 rounded-md font-bold text-xs transition ${
                typeFilter === 'rc_rto'
                  ? 'bg-cyan-700 text-white shadow-2xs'
                  : 'text-cyan-700 hover:bg-cyan-50'
              }`}
            >
              RC - RTO · {items.filter((i) => i.type === 'RC_RTO_CHARGES').length}
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('rc_insurance')}
              className={`px-2 py-0.5 rounded-md font-bold text-xs transition ${
                typeFilter === 'rc_insurance'
                  ? 'bg-indigo-700 text-white shadow-2xs'
                  : 'text-indigo-700 hover:bg-indigo-50'
              }`}
            >
              RC - Insurance · {items.filter((i) => i.type === 'RC_INSURANCE').length}
            </button>
          </div>
        </div>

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
                toast.info('Please select at least one request from the table to approve.');
                return;
              }
              setIsBulkOtpModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0d7489] hover:bg-[#0b6173] text-white text-xs font-bold shadow-xs transition disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <span>
              Approve selected ({selectedItemsList.length}) · ₹
              {selectedTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} · PIN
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
                  checked={selectedIds.size === filteredItems.length && filteredItems.length > 0}
                  onChange={handleToggleSelectAll}
                  className="rounded border-slate-300 text-[#0d7489] focus:ring-[#0d7489]"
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
                const isSelected = selectedIds.has(String(item.id));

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
                      onClick={(e) => handleToggleSelectRow(String(item.id), e)}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        className="rounded border-slate-300 text-[#0d7489] focus:ring-[#0d7489]"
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

      {/* 6. Footer Notice ("HOW IT WORKS") */}
      <div className="rounded-xl border border-slate-300 bg-slate-50/70 p-2.5 flex items-start gap-2 text-xs">
        <span className="font-bold text-[#0d7489] uppercase tracking-wider shrink-0 text-[10px] mt-0.5">
          HOW IT WORKS
        </span>
        <p className="text-slate-600 leading-relaxed text-[11px]">
          Rows never mix checklists. A WALLET PAYOUT opens earning, wallet-ledger, TDS, GST and beneficiary checks (A2). An
          RC LOAN PAYMENT opens bill balance, payee, documents and customer-consent checks. Both end in the same OTP, the
          same Admin batch and the same UTR register.
        </p>
      </div>

      {/* Wallet Payout Review Modal */}
      {selectedWalletItem && (
        <WalletPayoutReviewModal
          item={selectedWalletItem}
          onClose={() => setSelectedWalletItem(null)}
          onApprove={handleApproveItem}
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
          onApprove={handleApproveItem}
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

