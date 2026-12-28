import { api, API_URL, getAuthHeaders } from '@/lib/api';
import { computeNameMatchScore, formatShortRole } from '@/components/rc-ledger/rcLedgerFormatters';
import type {
  LoanRcLedgerResponse,
  RcBadgeTone,
  RcBillLedgerRow,
  RcLedgerDocument,
  RcMappingHistoryItem,
  RcPaymentRequestItem,
  RcPipelineStage,
  RcPipelineStageStatus,
} from '@/types/rcLedger';

const EXPENSE_PURPOSES = new Set([
  'LOAN CLOSURE',
  'RTO CHARGES',
  'INSURANCE',
  'PUC',
  'CHALLAN',
  'SOA/BANKING',
  'CUSTOMER PAYMENT',
]);

const OPEN_PAYMENT_STATUSES = new Set([
  'pending',
  'bm_dsa_pending',
  'bm_dsa_sm_pending',
  'sales_manager_approval',
  'accountant_approval',
  'admin_approval',
  'approved',
]);

function isBillMappingRow(row: any): boolean {
  return (
    row?.txn_type === 'BILL_MAPPING_REQUEST' ||
    row?.purpose === 'REQUEST RAISED FOR BILL MAPPING'
  );
}

function isFolioSeedRow(row: any): boolean {
  return (
    row?.txn_type === 'FOLIO_CREATION_REQUEST' ||
    (typeof row?.purpose === 'string' &&
      (row.purpose.startsWith('FOLIO:') || row.purpose.startsWith('BILL:')))
  );
}

function isGenuineCreditEntry(entry: any): boolean {
  if (!entry) return false;
  if (String(entry.transaction_type || '').toLowerCase() !== 'credit') return false;
  const p = String(entry.purpose || entry.payment_purpose || '').trim().toUpperCase();
  return !EXPENSE_PURPOSES.has(p);
}

function maskMobileNumber(mobile?: string | null): string {
  if (!mobile) return '-';
  const raw = String(mobile).trim();
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 6) return raw || '-';
  const maskLen = Math.max(2, digits.length - 6);
  return `${digits.slice(0, 2)}${'X'.repeat(maskLen)}${digits.slice(-4)}`;
}

function maskAccountNumber(accNo?: string | null): string | null {
  if (!accNo) return null;
  const s = String(accNo).trim();
  if (!s || s === '-') return null;
  return s.length <= 4 ? s : `••${s.slice(-4)}`;
}

function formatPrefixedRequestId(row: any, isMapping: boolean): string {
  const raw = String(row?.request_id || row?.id || '').trim();
  if (!raw) return isMapping ? `MAP-${row?.id}` : `RCP-${row?.id}`;
  if (raw.startsWith('MAP-') || raw.startsWith('RCP-')) return raw;
  return `${isMapping ? 'MAP' : 'RCP'}-${raw}`;
}

function formatUserShortName(fullName?: string | null): string | null {
  if (!fullName) return null;
  const parts = String(fullName).trim().split(/\s+/);
  if (parts.length <= 1) return parts[0];
  return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
}

function formatPurposeCategoryTag(purpose?: string | null): string {
  const p = String(purpose || '').trim().toUpperCase();
  if (!p) return 'RC · PAYMENT';
  return p.startsWith('RC') ? p : `RC · ${p}`;
}

function formatPurposeTitle(purpose?: string | null): string {
  const p = String(purpose || '').trim();
  if (!p) return 'Payment request';
  return p
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bRto\b/g, 'RTO')
    .replace(/\bPuc\b/g, 'PUC')
    .replace(/\bSoa\b/g, 'SOA');
}

function buildClientPipeline(
  r: any,
  teamDsaSm: { salesManagerName: string },
  currentUserId?: number | string | null
): RcPaymentRequestItem {
  const initiatorId = r.user_id;
  const isSelf = currentUserId !== null && currentUserId !== undefined && Number(initiatorId) === Number(currentUserId);
  const initiatorName = r.created_by_name || r.initiater_name || r.user_name || 'User';
  const initiatorRole = String(r.created_by_role || r.initiator_role || '').toLowerCase();

  const initiatedBySm = initiatorRole === 'sales_manager' || initiatorRole === 'senior_manager';
  const initiatedByAcct = initiatorRole.includes('account');
  const initiatedByAdmin = initiatorRole.includes('admin');
  const smAutoSkipped = Boolean(r.sm_auto_skipped) || initiatedBySm || initiatedByAdmin;

  const isRejected = r.status === 'rejected';
  const isCompleted = r.status === 'completed';
  const isWithAdmin = r.status === 'admin_approval';
  const isWithAcct = r.status === 'sales_manager_approval' || r.status === 'accountant_approval';
  const isWithSm = r.status === 'pending' || r.status === 'bm_dsa_pending' || r.status === 'bm_dsa_sm_pending';

  const stage1Title = initiatedBySm ? 'Raised by SM' : initiatedByAcct ? 'Raised by Acct' : 'Raised';
  const stage1Actor = isSelf ? 'You' : initiatorName;

  let smStatus: RcPipelineStageStatus = 'pending';
  let smActor = r.sm2_approved_by_name || teamDsaSm.salesManagerName || 'Sales Manager';
  let smTimestamp: string | null = null;
  let smDue: string | null = null;

  const hasSmRemarks = Boolean(r.sales_manager_remarks || r.sm_remarks);
  const hasAcctRemarks = Boolean(r.accountant_remarks);
  const hasAdminRemarks = Boolean(r.admin_remarks);

  const isSmRejection = isRejected && (
    hasSmRemarks ||
    r.rejected_by_role === 'sales_manager' ||
    (!r.accountant_approved_at && !hasAcctRemarks && !hasAdminRemarks)
  );
  const isAcctRejection = isRejected && !isSmRejection && (hasAcctRemarks || (!r.admin_approved_at && !hasAdminRemarks));
  const isAdminRejection = isRejected && !isSmRejection && !isAcctRejection;

  if (isSmRejection) {
    smStatus = 'rejected';
    smActor = r.sales_manager_approver_name || r.assigned_sm_name || r.rejected_by_name || smActor;
    smTimestamp = r.sales_manager_approved_at || r.created_at || null;
  } else if (r.sales_manager_approved_at || isWithAcct || isWithAdmin || isCompleted || isAcctRejection || isAdminRejection) {
    smStatus = 'completed';
    smTimestamp = r.sales_manager_approved_at || r.created_at || null;
  } else if (isWithSm) {
    smStatus = 'active';
    smTimestamp = r.created_at || null;
    smDue = null;
  }

  let acctStatus: RcPipelineStageStatus = 'pending';
  let acctActor = '—';
  let acctTimestamp: string | null = null;
  const resolvedAcctName = r.accountant_approved_by_name || 'Accountant';
  if (isSmRejection) {
    acctStatus = 'pending';
    acctActor = '—';
  } else if (isAcctRejection) {
    acctStatus = 'rejected';
    acctActor = r.accountant_approved_by_name || r.rejected_by_name || resolvedAcctName;
    acctTimestamp = r.accountant_approved_at || r.sales_manager_approved_at || r.created_at || null;
  } else if (initiatedByAcct && !r.accountant_approved_at) {
    acctStatus = 'completed';
    acctActor = initiatorName;
    acctTimestamp = r.created_at || null;
  } else if (r.accountant_approved_at || isWithAdmin || isCompleted || isAdminRejection) {
    acctStatus = 'completed';
    acctActor = resolvedAcctName;
    acctTimestamp = r.accountant_approved_at || r.sales_manager_approved_at || r.created_at || null;
  } else if (isWithAcct) {
    acctStatus = 'active';
    acctActor = resolvedAcctName;
    acctTimestamp = r.sales_manager_approved_at || r.created_at || null;
  }

  let adminStatus: RcPipelineStageStatus = 'pending';
  let adminActor = '—';
  let adminTimestamp: string | null = null;
  const resolvedAdminName = r.admin_approved_by_name || 'Admin';
  if (isCompleted || r.admin_approved_at) {
    adminStatus = 'completed';
    adminActor = resolvedAdminName;
    adminTimestamp = r.admin_approved_at || r.accountant_approved_at || r.created_at || null;
  } else if (isRejected && r.accountant_approved_at) {
    adminStatus = 'rejected';
    adminActor = r.rejected_by_name || resolvedAdminName;
    adminTimestamp = r.accountant_approved_at || null;
  } else if (isWithAdmin) {
    adminStatus = 'active';
    adminActor = resolvedAdminName;
    adminTimestamp = r.accountant_approved_at || r.created_at || null;
  }

  let paidStatus: RcPipelineStageStatus = 'pending';
  let paidActor = '—';
  if (isCompleted) {
    paidStatus = 'completed';
    paidActor = r.utr_reference ? `UTR ${r.utr_reference}` : 'Released';
  } else if (isWithAdmin) {
    paidStatus = 'active';
    paidActor = 'Awaiting UTR';
  }

  let headerBadgeLabel = 'Pending';
  let headerBadgeTone: RcBadgeTone = 'slate';
  if (isWithSm) {
    headerBadgeLabel = 'With Sales Manager';
    headerBadgeTone = 'sky';
  } else if (isWithAcct) {
    headerBadgeLabel = 'With Accountant';
    headerBadgeTone = 'teal';
  } else if (isWithAdmin) {
    headerBadgeLabel = 'Awaiting Payout';
    headerBadgeTone = 'sky';
  } else if (isCompleted) {
    headerBadgeLabel = 'Paid';
    headerBadgeTone = 'emerald';
  } else if (isRejected) {
    headerBadgeLabel = isSmRejection
      ? 'Cancelled by Sales Manager'
      : isAcctRejection
      ? 'Rejected by Accountant'
      : 'Rejected';
    headerBadgeTone = 'rose';
  }

  const docs: RcLedgerDocument[] = Array.isArray(r.documents) ? r.documents : [];
  const hasQr = r.payment_mode === 'UPI_QR' || docs.some((d) => d.field_name === 'qr_upload');
  const hasUpi = Boolean(r.upi_link) || r.payment_mode === 'UPI_LINK';
  const payeeName = r.payee_name || r.account_holder_name || r.account_bank_name || null;
  const methodLabel = hasQr
    ? 'UPI QR'
    : hasUpi
      ? r.upi_link
        ? `UPI (${r.upi_link})`
        : 'UPI Link'
      : maskAccountNumber(r.account_number);

  const nameMatchScore = hasUpi
    ? null
    : r.name_match_score !== null && r.name_match_score !== undefined
      ? Number(r.name_match_score)
      : computeNameMatchScore(payeeName, r.account_holder_name || r.qr_payee_name);

  const stages: RcPipelineStage[] = [
    { key: 'raised', title: stage1Title, status: 'completed', actor: stage1Actor, timestamp: r.created_at || null, dueAt: null, subtitle: null },
    { key: 'sales_manager', title: 'Sales Manager', status: smStatus, actor: smActor, timestamp: smTimestamp, dueAt: smDue, subtitle: null },
    { key: 'accountant', title: 'Accountant', status: acctStatus, actor: acctActor, timestamp: acctTimestamp, dueAt: null, subtitle: null },
    { key: 'admin', title: 'Admin', status: adminStatus, actor: adminActor, timestamp: adminTimestamp, dueAt: null, subtitle: null },
  ];

  const shortRole = formatShortRole(r.created_by_role);
  return {
    id: r.id,
    requestCode: formatPrefixedRequestId(r, false),
    purpose: r.purpose || 'PAYMENT',
    purposeTag: formatPurposeCategoryTag(r.purpose),
    purposeTitle: formatPurposeTitle(r.purpose),
    amount: parseFloat(r.payout_amount || r.amount || 0),
    createdAt: r.created_at,
    initiatorName: isSelf ? 'you' : initiatorName,
    initiatorShortLabel: isSelf
      ? 'raised by you'
      : `raised by ${initiatorName}${shortRole ? ` (${shortRole})` : ''}`,
    payeeName,
    maskedAccount: maskAccountNumber(r.account_number),
    accountNumber: r.account_number || null,
    bankName: r.account_bank_name || r.bank_name || null,
    accountHolderName: r.account_holder_name || payeeName || null,
    paymentMode: r.payment_mode || null,
    alternateCustomerName: r.alternate_customer_name || null,
    customerRelationship: r.customer_relationship || null,
    consentRemark: r.consent_remark || null,
    rawItem: r,
    methodLabel,
    nameMatchScore,
    ifscCode: r.ifsc_code || null,
    upiLink: r.upi_link || null,
    utrReference: r.utr_reference || null,
    status: r.status,
    headerBadgeLabel,
    headerBadgeTone,
    isOpen: OPEN_PAYMENT_STATUSES.has(r.status),
    documents: docs,
    remarks: {
      sm: r.sales_manager_remarks || r.sm_remarks || null,
      accountant: r.accountant_remarks || null,
      admin: r.admin_remarks || null,
      general: r.remarks || null,
    },
    stages,
  };
}

/**
 * Fallback builder used when connecting to an older backend that has not yet deployed
 * `GET /api/accountant/loans/:loanId/rc-ledger`.
 */
export async function fetchAndBuildFallbackRcLedger(
  loanId: string,
  currentUserId?: number | string | null
): Promise<LoanRcLedgerResponse> {
  const apiBase = API_URL;
  const authHeader = getAuthHeaders();

  const [loanRes, paymentsRes, foliosRes] = await Promise.all([
    api.get(`/loans/${loanId}`).catch(() => null),
    fetch(`${apiBase}/accountant/payments?status=all&loanId=${loanId}`, { headers: authHeader })
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => []),
    fetch(`${apiBase}/accountant/folio-accounts`, { headers: authHeader })
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => []),
  ]);

  const loan = loanRes || {};
  const payments: any[] = Array.isArray(paymentsRes) ? paymentsRes : [];
  const foliosAll: any[] = Array.isArray(foliosRes) ? foliosRes : [];

  const loanBill = String(loan?.bill_number || '').trim();
  const matchedFolios = foliosAll.filter((f: any) => {
    if (f.loan_id && String(f.loan_id) === String(loanId)) return true;
    if (f.linked_loan_id && String(f.linked_loan_id) === String(loanId)) return true;
    const fBill = String(f.bill_number || '').trim().toLowerCase();
    if (loanBill && fBill && fBill === loanBill.toLowerCase()) return true;
    return payments.some((p) => p.bill_number && fBill && fBill === String(p.bill_number).trim().toLowerCase());
  });

  const ledgerEntryLists = await Promise.all(
    matchedFolios.map((f: any) =>
      fetch(`${apiBase}/accountant/folio-ledger/${f.id}`, { headers: authHeader })
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => [])
    )
  );
  const ledgerEntries = ledgerEntryLists.flat().filter(Boolean);

  if (!loan?.id && payments.length === 0 && matchedFolios.length === 0) {
    throw new Error('Loan record not found');
  }

  const creditFolios = matchedFolios.filter((f) => !EXPENSE_PURPOSES.has(String(f.purpose || '').trim().toUpperCase()));
  const primaryFolio = creditFolios[0] || matchedFolios[0] || null;
  const billNumber = loanBill || primaryFolio?.bill_number || payments.find((p) => p.bill_number)?.bill_number || '';

  const mappingRows = payments.filter(isBillMappingRow);
  const folioSeedRows = payments.filter(isFolioSeedRow);
  const paymentRequestsRaw = payments.filter((p) => !isBillMappingRow(p) && !isFolioSeedRow(p));

  const customerName =
    loan?.customer_name ||
    loan?.applicant_name ||
    primaryFolio?.mapped_customer_name ||
    primaryFolio?.customer_name ||
    payments[0]?.customer_name ||
    '-';
  const rawMobile = loan?.mobile || loan?.phone || primaryFolio?.mapped_mobile || primaryFolio?.mobile || '';
  const lenderName =
    loan?.lender_name ||
    loan?.bank_nbfc ||
    loan?.financier_name ||
    loan?.selected_financier ||
    primaryFolio?.mapped_bank_nbfc ||
    primaryFolio?.lender_name ||
    payments[0]?.bank_nbfc ||
    'N/A';

  const dsaName =
    loan?.sourcing_person_name ||
    primaryFolio?.mapped_branch_manager_name ||
    primaryFolio?.mapped_created_by_name ||
    loan?.created_by_name ||
    '-';
  const salesManagerName =
    loan?.sales_manager ||
    loan?.sales_manager_name ||
    primaryFolio?.mapped_senior_manager_name ||
    '-';

  const genuineCredits = ledgerEntries.filter(isGenuineCreditEntry);
  const creditEntriesNormalized: Array<{
    id: string;
    date: string | null;
    amount: number;
    utr: string | null;
    billNumber: string;
    lenderName: string;
    pfAmount: number;
    insuranceAmount: number;
    docCharges: number;
    mappedByName: string | null;
    mappedAt: string | null;
  }> = [];

  let creditsMapped = 0;
  if (genuineCredits.length > 0) {
    for (const ce of genuineCredits) {
      const amt = parseFloat(ce.amount || 0);
      if (amt <= 0) continue;
      creditsMapped += amt;
      const mf = matchedFolios.find((f) => f.id === ce.folio_id) || primaryFolio;
      creditEntriesNormalized.push({
        id: `credit-entry-${ce.id}`,
        date: mf?.mapped_disbursement_date || loan?.disbursement_date || ce.created_at,
        amount: amt,
        utr: ce.utr_reference || ce.utr_number || mf?.utr_reference || mf?.transaction_id || null,
        billNumber: mf?.bill_number || billNumber,
        lenderName,
        pfAmount: parseFloat(mf?.pf_amount || loan?.processing_fee || 0),
        insuranceAmount: parseFloat(mf?.insurance_amount || loan?.premium_amount || 0),
        docCharges: parseFloat(mf?.doc_charges || 0),
        mappedByName: mf?.mapped_by_name || ce.created_by_name || null,
        mappedAt: mf?.mapped_at || ce.created_at,
      });
    }
  } else if (creditFolios.length > 0) {
    for (const cf of creditFolios) {
      const amt = parseFloat(cf.amount || cf.opening_balance || 0);
      if (amt <= 0) continue;
      creditsMapped += amt;
      creditEntriesNormalized.push({
        id: `credit-folio-${cf.id}`,
        date: cf.mapped_disbursement_date || loan?.disbursement_date || cf.created_at,
        amount: amt,
        utr: cf.utr_reference || cf.transaction_id || null,
        billNumber: cf.bill_number || billNumber,
        lenderName,
        pfAmount: parseFloat(cf.pf_amount || loan?.processing_fee || 0),
        insuranceAmount: parseFloat(cf.insurance_amount || loan?.premium_amount || 0),
        docCharges: parseFloat(cf.doc_charges || 0),
        mappedByName: cf.mapped_by_name || null,
        mappedAt: cf.mapped_at || cf.created_at,
      });
    }
  } else {
    for (const s of folioSeedRows.filter((x) => x.status === 'completed' && String(x.purpose || '').toLowerCase().includes('payment_received'))) {
      const amt = parseFloat(s.payout_amount || 0);
      if (amt <= 0) continue;
      creditsMapped += amt;
      creditEntriesNormalized.push({
        id: `credit-seed-${s.id}`,
        date: loan?.disbursement_date || s.created_at,
        amount: amt,
        utr: s.utr_reference || null,
        billNumber: s.bill_number || billNumber,
        lenderName,
        pfAmount: parseFloat(loan?.processing_fee || 0),
        insuranceAmount: parseFloat(loan?.premium_amount || 0),
        docCharges: 0,
        mappedByName: s.accountant_approved_by_name || s.admin_approved_by_name || null,
        mappedAt: s.bill_number_mapped_at || s.admin_approved_at || s.created_at,
      });
    }
  }

  const completedRequests = paymentRequestsRaw.filter((p) => p.status === 'completed');
  const openRequests = paymentRequestsRaw.filter((p) => OPEN_PAYMENT_STATUSES.has(p.status));

  const manualDebits = ledgerEntries.filter((le) => {
    if (String(le.transaction_type || '').toLowerCase() !== 'debit') return false;
    const amt = parseFloat(le.amount || 0);
    if (amt <= 0) return false;
    const pUp = String(le.purpose || le.payment_purpose || '').trim().toUpperCase();
    return !completedRequests.some(
      (cp) =>
        Math.abs(parseFloat(cp.payout_amount || 0) - amt) < 0.01 &&
        String(cp.purpose || '').trim().toUpperCase() === pUp
    );
  });

  const paidOut = Number(
    (
      completedRequests.reduce((s, p) => s + parseFloat(p.payout_amount || 0), 0) +
      manualDebits.reduce((s, le) => s + parseFloat(le.amount || 0), 0)
    ).toFixed(2)
  );
  const lockedInRequests = Number(
    openRequests.reduce((s, p) => s + parseFloat(p.payout_amount || 0), 0).toFixed(2)
  );

  const pddRaw = String(loan?.pdd_status || primaryFolio?.mapped_pdd_status || '').trim();
  const pddCompleted = ['completed', 'yes'].includes(pddRaw.toLowerCase());
  const reservedHoldback = 0;
  // Payment limit = loan amount (bank credits no longer set the limit).
  const loanLimit = Number((parseFloat(loan?.loan_amount || primaryFolio?.mapped_loan_amount || 0) || 0).toFixed(2));
  const availableForNewRequest = Number((loanLimit - paidOut - lockedInRequests).toFixed(2));

  const pipelines = paymentRequestsRaw.map((raw) => ({
    raw,
    pipeline: buildClientPipeline(raw, { salesManagerName }, currentUserId),
  }));

  const mappingDocs: RcLedgerDocument[] = mappingRows.flatMap((m) => (Array.isArray(m.documents) ? m.documents : []));
  const completedMapping = mappingRows.find((m) => m.status === 'completed');
  const fallbackMappedBy =
    completedMapping?.accountant_approved_by_name || completedMapping?.admin_approved_by_name || null;

  const ledgerRows: RcBillLedgerRow[] = [];
  let runningBalance = 0;

  for (const ce of creditEntriesNormalized) {
    runningBalance = Number((runningBalance + ce.amount).toFixed(2));
    const parts: string[] = [];
    if (ce.pfAmount > 0) parts.push(`PF ₹${ce.pfAmount.toLocaleString('en-IN')}`);
    if (ce.insuranceAmount > 0) parts.push(`insurance ₹${ce.insuranceAmount.toLocaleString('en-IN')}`);
    if (ce.docCharges > 0) parts.push(`docs ₹${ce.docCharges.toLocaleString('en-IN')}`);
    const totalDeduction = parseFloat(loan?.total_deduction || 0);
    const particularSubtitle =
      parts.length > 0
        ? `Net of ${parts.join(' · ')} (per DM)`
        : totalDeduction > 0
          ? `Net of ₹${totalDeduction.toLocaleString('en-IN')} deductions (per DM)`
          : 'Mapped disbursement credit';

    ledgerRows.push({
      id: ce.id,
      rowType: 'credit',
      date: ce.date,
      particularTitle: `Disbursement credit — ${ce.lenderName}`,
      particularSubtitle,
      referenceTitle: ce.billNumber ? `Bill ${ce.billNumber}` : billNumber ? `Bill ${billNumber}` : 'Mapped Bill',
      referenceSubtitle: ce.utr ? `UTR ${ce.utr}` : null,
      dr: null,
      cr: ce.amount,
      isLocked: false,
      runningBalance,
      statusLabel: 'Mapped',
      statusTone: 'emerald',
      statusActor: formatUserShortName(ce.mappedByName || fallbackMappedBy),
      statusDate: ce.mappedAt || ce.date,
      documents: mappingDocs,
    });
  }

  for (const { raw, pipeline } of pipelines) {
    if (pipeline.status === 'rejected') continue;
    const isWithdrawn = raw.status === 'withdrawn' || pipeline.status === 'withdrawn';

    if (isWithdrawn) {
      const actorName = raw.withdrawn_by_name || 'User';
      const actorRole = formatShortRole(raw.withdrawn_by_role || raw.initiator_role || 'DSA');
      const remark = raw.withdrawal_remarks || raw.remarks || 'Request withdrawn';
      const stageLabel = raw.withdrawal_stage === 'after_admin_approval'
        ? 'Post-Admin Approval'
        : raw.withdrawal_stage === 'after_accountant_approval'
        ? 'Post-Accountant Approval'
        : raw.withdrawal_stage === 'after_sm_approval'
        ? 'Post-SM Approval'
        : 'Prior to Approval';

      ledgerRows.push({
        id: `withdrawn-${raw.id}`,
        requestId: raw.id,
        rowType: 'withdrawn_request',
        date: raw.withdrawn_at || raw.created_at,
        particularTitle: `${pipeline.purposeTitle} → ${pipeline.payeeName || pipeline.methodLabel || 'Payee'} (CANCELLED)`,
        particularSubtitle: `Cancelled by ${actorName} (${actorRole}) [${stageLabel}] · Remark: "${remark}"`,
        referenceTitle: pipeline.requestCode,
        referenceSubtitle: 'Limit Restored',
        dr: pipeline.amount,
        cr: null,
        isLocked: false,
        isWithdrawn: true,
        runningBalance,
        statusLabel: `Cancelled by ${actorRole}`,
        statusTone: 'amber',
        statusActor: `${actorName} (${actorRole})`,
        statusDate: raw.withdrawn_at || raw.created_at,
        withdrawalRemark: remark,
        withdrawnByName: actorName,
        withdrawnByRole: actorRole,
        withdrawalStage: stageLabel,
        documents: pipeline.documents,
      });
      continue;
    }

    runningBalance = Number((runningBalance - pipeline.amount).toFixed(2));
    const isPaid = pipeline.status === 'completed';
    const tableStatusLabel =
      pipeline.headerBadgeLabel === 'With Sales Manager' ? 'With SM' : pipeline.headerBadgeLabel;

    ledgerRows.push({
      id: `req-${raw.id}`,
      requestId: raw.id,
      rowType: isPaid ? 'paid_request' : 'locked_request',
      date: raw.payment_date || raw.created_at,
      particularTitle: `${pipeline.purposeTitle} → ${pipeline.payeeName || pipeline.methodLabel || 'Payee'}`,
      particularSubtitle: isPaid
        ? pipeline.utrReference
          ? `paid · UTR ${pipeline.utrReference}`
          : 'paid · released'
        : 'locked · not yet paid',
      referenceTitle: pipeline.requestCode,
      referenceSubtitle: pipeline.initiatorShortLabel,
      dr: pipeline.amount,
      cr: null,
      isLocked: !isPaid,
      runningBalance,
      statusLabel: isPaid ? 'Paid' : tableStatusLabel,
      statusTone: isPaid ? 'emerald' : pipeline.headerBadgeTone,
      statusActor: isPaid ? formatUserShortName(raw.admin_approved_by_name) : null,
      statusDate: isPaid ? raw.admin_approved_at || raw.payment_date || raw.created_at : null,
      documents: pipeline.documents,
    });
  }

  for (const le of manualDebits) {
    const amt = parseFloat(le.amount || 0);
    runningBalance = Number((runningBalance - amt).toFixed(2));
    const utr = le.utr_reference || le.utr_number || null;
    ledgerRows.push({
      id: `manual-${le.id}`,
      requestId: null,
      rowType: 'paid_manual',
      date: le.approval_date || le.created_at,
      particularTitle: `${formatPurposeTitle(le.purpose || le.payment_purpose || 'Payment')} → Settled Entry`,
      particularSubtitle: utr ? `paid · UTR ${utr}` : le.description || 'settled · manual entry',
      referenceTitle: le.account_number ? `A/C ${maskAccountNumber(le.account_number)}` : `ENT-${le.id}`,
      referenceSubtitle: le.created_by_name ? `by ${le.created_by_name}` : null,
      dr: amt,
      cr: null,
      isLocked: false,
      runningBalance,
      statusLabel: 'Paid',
      statusTone: 'emerald',
      statusActor: formatUserShortName(le.created_by_name),
      statusDate: le.approval_date || le.created_at,
      documents: [],
    });
  }

  const mappingHistory: RcMappingHistoryItem[] = mappingRows.map((m) => {
    const isSelf = currentUserId !== null && currentUserId !== undefined && Number(m.user_id) === Number(currentUserId);
    const mappedByName = m.accountant_approved_by_name || m.admin_approved_by_name || null;
    const mappedByLabel = m.accountant_approved_by_name ? 'Accountant' : m.admin_approved_by_name ? 'Admin' : 'Accountant';
    return {
      id: m.id,
      requestCode: formatPrefixedRequestId(m, true),
      raisedByName: isSelf ? 'you' : m.created_by_name || m.user_name || 'User',
      raisedAt: m.created_at,
      lenderName,
      billNumber: m.bill_number || billNumber || null,
      status: m.status,
      mappedByLabel: m.status === 'completed' ? mappedByLabel : null,
      mappedByName,
      mappedAt: m.bill_number_mapped_at || m.accountant_approved_at || m.admin_approved_at || null,
      documents: Array.isArray(m.documents) ? m.documents : [],
      remarks: m.accountant_remarks || m.admin_remarks || m.remarks || null,
    };
  });

  const makerModel =
    loan?.maker_model ||
    [loan?.maker_name, loan?.model_variant_name].filter(Boolean).join(' ') ||
    primaryFolio?.mapped_maker_model ||
    '';

  return {
    loanHeader: {
      loanId: Number(loan?.id || loanId),
      loanNumber: loan?.loan_number || null,
      customerName,
      billNumber: billNumber || null,
      lenderName,
      caseType: loan?.case_type || loan?.loan_type_vehicle || 'Used car loan · Purchase',
      vehicleType: loan?.loan_type_vehicle || null,
      loanStatus: loan?.status || null,
    },
    contextCards: {
      customer: {
        name: customerName,
        mobileRaw: rawMobile,
        maskedMobile: maskMobileNumber(rawMobile),
        pddStatus: pddCompleted ? 'Completed' : pddRaw || 'Pending',
        pddCompleted,
      },
      vehicleAndLoan: {
        vehicleNumber: loan?.vehicle_number || primaryFolio?.mapped_vehicle_number || '-',
        makerModel,
        lenderName,
        loanAmount: parseFloat(loan?.loan_amount || primaryFolio?.mapped_loan_amount || 0),
        roi: loan?.roi || loan?.interest_rate || primaryFolio?.mapped_roi || null,
        tenure: loan?.tenure || primaryFolio?.mapped_tenure || null,
      },
      team: {
        dsaName,
        salesManagerName,
        disbursedDate: loan?.disbursement_date || primaryFolio?.mapped_disbursement_date || null,
      },
    },
    summary: {
      creditsMapped: Number(creditsMapped.toFixed(2)),
      loanLimit,
      paidOut,
      paidCount: completedRequests.length + manualDebits.length,
      lockedInRequests,
      openRequestsCount: openRequests.length,
      reservedHoldback,
      holdbackPercentage: 20,
      pddCompleted,
      pddStatusLabel: pddCompleted ? 'Completed' : pddRaw || 'Pending',
      availableForNewRequest,
      billNumber: billNumber || null,
      primaryUtr: creditEntriesNormalized[0]?.utr || null,
    },
    ledgerRows,
    mappingHistory,
    paymentRequests: pipelines
      .map((p) => p.pipeline)
      .sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        if (timeB !== timeA) return timeB - timeA;
        return (Number(b.id) || 0) - (Number(a.id) || 0);
      }),
    rawLoan: loan,
  };
}

