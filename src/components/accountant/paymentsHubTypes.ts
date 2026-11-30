export type PaymentsHubTab =
  | 'with_me'
  | 'waiting_sm'
  | 'with_admin'
  | 'sent_back'
  | 'paid_today'
  | 'exceptions'
  | 'all';

export type PaymentTypeFilter =
  | 'all'
  | 'wallet'
  | 'rc_loan_closure'
  | 'rc_rto'
  | 'rc_customer_payment'
  | 'rc_insurance'
  | 'rc_other';

export type QueueItemType =
  | 'WALLET_PAYOUT'
  | 'RC_LOAN_CLOSURE'
  | 'RC_RTO_CHARGES'
  | 'RC_CUSTOMER_PAYMENT'
  | 'RC_INSURANCE'
  | 'RC_PAYMENT';

export interface PaymentsHubItem {
  id: number | string;
  rawId: number;
  requestCode: string;
  type: QueueItemType;
  typeBadgeLabel: string;
  typeBadgeClass: string;
  typeSubLabel: string;
  requestDate: string;
  requestTime: string;

  // Beneficiary
  beneficiaryName: string;
  bankName: string;
  accountMask: string;
  ifscCode: string;
  verificationBadge: string;
  verificationText: string;
  nameMatchScore: number;
  pennyDropDate?: string;
  bankDetailsChanged?: string;

  // Source & Context
  sourceTitle: string;
  sourceSubtitle: string;
  dsaCode?: string;
  dsaName?: string;
  customerName?: string;
  loanId?: number | string;
  billNumber?: string;
  lenderName?: string;

  // Amount
  amount: number;
  amountMetaText: string;

  // Checks & Status
  checksCount: string;
  checksTone: 'emerald' | 'amber' | 'teal';
  stageStatus: string;
  slaLeftText: string;
  slaDurationText?: string;
  isSlaBreached?: boolean;
  slaProgressPercent: number; // 0 - 100

  // Queue status
  status: 'with_me' | 'waiting_sm' | 'with_admin' | 'sent_back' | 'paid_today' | 'exception';

  // Specific for Wallet Payout
  walletDetails?: {
    earningRef: string;
    grossEarning: number;
    tdsRate: number;
    tdsAmount: number;
    tdsJv: string;
    netCredited: number;
    netCreditedDate: string;
    verifiedBy: string;
    pddStatus: string;
    availableBefore: number;
    lockedAmount: number;
    availableAfter: number;
    pan: string;
    panStatus: string;
    gst: string;
    tallyPartyLedger: string;
    voucherAccount: string;
  };

  // Specific for RC Loan Payment
  rcDetails?: {
    billNumber: string;
    billTotalCredit: number;
    paidSoFar: number;
    otherOpenAmount: number;
    otherOpenCode: string;
    availableAfter: number;
    isWithinLimit: boolean;
    nameAtBank: string;
    samePayeeAmount24h: string;
    fcLetterValidTill: string;
    financerOnRc: string;
    loanAccountNumber: string;
    documents: Array<{
      id: number;
      name: string;
      url: string;
    }>;
    trail: Array<{
      title: string;
      time: string;
      meta: string;
    }>;
  };

  // L2 Checklist pre-state
  checklist: Array<{
    key: string;
    label: string;
    checked: boolean;
  }>;

  defaultRemark: string;
}

