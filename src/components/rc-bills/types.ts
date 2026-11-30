export interface AllocationEntry {
  id: number;
  loan_id: number;
  payment_request_id?: number | null;
  allocated_amount: number | string;
  variance_amount?: number | string;
  remark?: string | null;
  allocated_at?: string;
  customer_name?: string | null;
}

export interface BankInflowFolio {
  id: number;
  billNumber: string;
  creditDate: string | null;
  utrReference: string | null;
  lenderName: string;
  remitterName: string | null;
  receivingAccount: string;
  creditAmount: number;
  mappedAmount: number;
  unmappedAmount: number;
  agingDays: number | null;
  status: string;
  statusKey: 'unmapped' | 'partly_mapped' | 'awaiting_admin' | 'mapped' | 'reversed';
  isAwaitingAdmin: boolean;
  isReversed: boolean;
  isBulk: boolean;
  leadsCount: number;
  allocations: AllocationEntry[];
  loanId: number | null;
  mappedLoanId: number | null;
  mappedCustomerName: string | null;
  mappedAt: string | null;
  createdById: number | null;
  createdByName: string | null;
  createdAt: string | null;
  statementDocPath: string | null;
  statementDocName: string | null;
  tallySynced: boolean;
  tallySyncStatus: string;
  tallySyncedAt: string | null;
  adminRemarks: string | null;
  reversedByName: string | null;
  reversedAt: string | null;
  reversalReason: string | null;
}

export interface BankInflowKpi {
  suspense0to3Amount: number;
  suspense0to3Count: number;
  suspense4to7Amount: number;
  suspense4to7Count: number;
  suspenseOver7Amount: number;
  suspenseOver7Count: number;
  awaitingAdminAmount: number;
  awaitingAdminCount: number;
}

export interface BankInflowCounts {
  unmapped: number;
  partly_mapped: number;
  awaiting_admin: number;
  mapped: number;
  reversed: number;
  all: number;
}

export interface BankInflowResponse {
  kpi: BankInflowKpi;
  counts: BankInflowCounts;
  folios: BankInflowFolio[];
  bankAccounts: string[];
  lastSyncedAt: string | null;
}

export interface MappingDocumentItem {
  id: number;
  file_name: string;
  file_path: string;
  file_type?: string | null;
  field_name?: string | null;
  uploaded_at?: string | null;
}

export interface BillMappingRequestItem {
  id: number;
  requestDisplayId: string;
  loanId: number;
  status: string;
  isPending: boolean;
  isCompleted: boolean;
  isSentBack: boolean;
  isMappedToday: boolean;
  agingDays: number;
  createdAt: string;
  mappedAt: string | null;
  initiatorName: string;
  customerName: string;
  lenderName: string;
  caseType: string;
  loanAccount: string;
  sanctionedAmount: number;
  pfAmount: number;
  insuranceAmount: number;
  docCharges: number;
  netDisbursed: number;
  expectedNet: number;
  reconDiff: number;
  hasVariance: boolean;
  varianceAmount: number;
  utrReference: string | null;
  valueDate: string | null;
  billNumber: string | null;
  allocatedFolioId: number | null;
  allocatedAmount: number | null;
  accountantRemarks: string | null;
  sentBackReason: string | null;
  remarks: string | null;
  documents: MappingDocumentItem[];
}

export interface BillMappingWorkbenchResponse {
  counts: {
    pending: number;
    variance: number;
    mappedToday: number;
    all: number;
  };
  requests: BillMappingRequestItem[];
}

export interface SuggestedBillSignals {
  amount: boolean;
  lender: boolean;
  utr: boolean;
  date: boolean;
  name: boolean;
}

export interface SuggestedBillItem extends BankInflowFolio {
  matchScore: number;
  signals: SuggestedBillSignals;
}

export interface TallyStatusInfo {
  tallyConnected: boolean;
  reason?: string;
  productsSynced?: number;
  productSyncDetails?: {
    total?: number;
    synced?: number;
    pendingApproval?: number;
    unsynced?: number;
    lastSyncedAt?: string | null;
  };
}

export interface TallyConfigInfo {
  success: boolean;
  config: {
    tallyUrl: string;
    companyName: string;
    port: string;
    host: string;
  };
  connected: boolean;
  isStopped?: boolean;
  connectionReason?: string;
  companyFound?: string;
  pendingBillsCount?: number;
  syncOverview?: {
    total?: number;
    synced?: number;
    pendingApproval?: number;
    unsynced?: number;
    lastSyncedAt?: string | null;
  };
}

export interface TallyBillItem {
  id: number;
  requestId: string;
  billNumber: string | null;
  amount: number;
  status: string;
  purpose: string | null;
  txnType: string | null;
  loanId: number | null;
  loanNumber: string | null;
  customerName: string;
  customerMobile?: string | null;
  lenderName: string;
  payeeName: string | null;
  accountNumber: string | null;
  ifscCode: string | null;
  paymentMode?: string | null;
  bankName?: string | null;
  utrReference: string | null;
  accountantApprovedByName: string | null;
  accountantApprovedAt: string | null;
  adminApprovedByName: string | null;
  adminApprovedAt: string | null;
  tallySynced: boolean;
  tallyStatus: string;
  tallySyncedAt: string | null;
  vchNumber: string | null;
  tallyGuid: string | null;
  accountantRemarks: string | null;
  createdAt: string | null;
  paymentDate: string | null;
}

export interface TallyBillsResponse {
  success: boolean;
  bills: TallyBillItem[];
  stats: {
    total: number;
    synced: number;
    pending: number;
    totalAmount: number;
  };
}

