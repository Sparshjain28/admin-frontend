/**
 * Type definitions for the Loan RC Limit Ledger API response and UI components.
 */

export interface RcLedgerDocument {
  id: number;
  file_name: string;
  file_path: string;
  field_name?: string;
}

export interface RcLoanHeader {
  loanId: number;
  loanNumber: string | null;
  customerName: string;
  billNumber: string | null;
  billMappingUnlocked?: boolean;
  lenderName: string;
  caseType: string;
  vehicleType: string | null;
  loanStatus: string | null;
}

export interface RcContextCards {
  customer: {
    name: string;
    mobileRaw: string;
    maskedMobile: string;
    pddStatus: string;
    pddCompleted: boolean;
  };
  vehicleAndLoan: {
    vehicleNumber: string;
    makerModel: string;
    lenderName: string;
    loanAmount: number;
    roi: string | number | null;
    tenure: number | null;
  };
  team: {
    dsaName: string;
    salesManagerName: string;
    disbursedDate: string | null;
  };
}

export interface RcLedgerSummary {
  creditsMapped: number;
  /** Payment limit for the loan: the loan amount (bank credits no longer set the limit). */
  loanLimit?: number;
  paidOut: number;
  paidCount: number;
  lockedInRequests: number;
  openRequestsCount: number;
  reservedHoldback: number;
  holdbackPercentage: number;
  pddCompleted: boolean;
  pddStatusLabel: string;
  availableForNewRequest: number;
  billNumber: string | null;
  primaryUtr: string | null;
}

export type RcBadgeTone = 'emerald' | 'sky' | 'teal' | 'indigo' | 'rose' | 'slate' | 'amber';

export interface RcBillLedgerRow {
  id: string;
  requestId?: number | null;
  rowType: 'credit' | 'locked_request' | 'paid_request' | 'paid_manual' | 'withdrawn_request';
  date: string | null;
  particularTitle: string;
  particularSubtitle: string;
  referenceTitle: string;
  referenceSubtitle: string | null;
  dr: number | null;
  cr: number | null;
  isLocked: boolean;
  isWithdrawn?: boolean;
  withdrawalRemark?: string;
  withdrawnByName?: string;
  withdrawnByRole?: string;
  withdrawalStage?: string;
  runningBalance: number;
  statusLabel: string;
  statusTone: RcBadgeTone;
  statusActor: string | null;
  statusDate: string | null;
  documents: RcLedgerDocument[];
}

export interface RcMappingHistoryItem {
  id: number;
  requestCode: string;
  raisedByName: string;
  raisedAt: string;
  lenderName: string;
  billNumber: string | null;
  status: string;
  mappedByLabel: string | null;
  mappedByName: string | null;
  mappedAt: string | null;
  documents: RcLedgerDocument[];
  remarks: string | null;
}

export type RcPipelineStageStatus = 'completed' | 'active' | 'skipped' | 'rejected' | 'pending';

export interface RcPipelineStage {
  key: 'raised' | 'sales_manager' | 'accountant' | 'admin_tally' | 'paid_utr';
  title: string;
  status: RcPipelineStageStatus;
  actor: string;
  timestamp: string | null;
  dueAt: string | null;
  subtitle: string | null;
}

export interface RcPaymentRequestItem {
  id: number;
  requestCode: string;
  purpose: string;
  purposeTag: string;
  purposeTitle: string;
  amount: number;
  createdAt: string;
  initiatorName: string;
  initiatorShortLabel: string;
  payeeName: string | null;
  maskedAccount: string | null;
  accountNumber?: string | null;
  bankName?: string | null;
  accountHolderName?: string | null;
  paymentMode?: string | null;
  alternateCustomerName?: string | null;
  customerRelationship?: string | null;
  consentRemark?: string | null;
  consentRequestId?: number | null;
  consentStatus?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | string | null;
  consentApprovedAt?: string | null;
  consentCustomerMobile?: string | null;
  consentCustomerName?: string | null;
  consentRelationship?: string | null;
  rawItem?: any;
  methodLabel: string | null;
  nameMatchScore: number | null;
  paidToRole?: string | null;
  qrPayeeName?: string | null;
  ifscCode: string | null;
  upiLink: string | null;
  utrReference: string | null;
  status: string;
  headerBadgeLabel: string;
  headerBadgeTone: RcBadgeTone;
  isOpen: boolean;
  documents: RcLedgerDocument[];
  remarks: {
    sm: string | null;
    accountant: string | null;
    admin: string | null;
    general: string | null;
  };
  stages: RcPipelineStage[];
}

export interface LoanRcLedgerResponse {
  loanHeader: RcLoanHeader;
  contextCards: RcContextCards;
  summary: RcLedgerSummary;
  ledgerRows: RcBillLedgerRow[];
  mappingHistory: RcMappingHistoryItem[];
  paymentRequests: RcPaymentRequestItem[];
  rawLoan: any;
}

