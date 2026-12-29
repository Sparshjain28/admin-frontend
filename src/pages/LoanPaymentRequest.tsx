import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { isNotFoundError } from '@/lib/resourceUrl';
import NotFound from './NotFound';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, getAuthHeaders } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { fetchAndBuildFallbackRcLedger } from '@/utils/rcLedgerFallback';
import DraggableDocumentViewer from '@/components/DraggableDocumentViewer';
import RcHeaderAndContext from '@/components/rc-ledger/RcHeaderAndContext';
import RcKpiStrip from '@/components/rc-ledger/RcKpiStrip';
import RcBillLedgerTable from '@/components/rc-ledger/RcBillLedgerTable';
import RcPaymentRequestsSection from '@/components/rc-ledger/RcPaymentRequestsSection';
import RaisePaymentRequestModal from '@/components/rc-ledger/RaisePaymentRequestModal';
import RaiseBillMappingModal from '@/components/rc-ledger/RaiseBillMappingModal';
import { getApiBase } from '@/components/rc-ledger/rcLedgerFormatters';
import type { LoanRcLedgerResponse, RcLedgerDocument } from '@/types/rcLedger';

function resolveDocumentUrl(filePath: string): string {
  if (!filePath) return '';
  if (filePath.startsWith('http://') || filePath.startsWith('https://')) {
    return filePath;
  }
  const apiBase = getApiBase();
  const normalized = filePath.startsWith('/') ? filePath : `/${filePath}`;
  if (normalized.startsWith('/api/')) {
    return `${apiBase.replace(/\/api$/, '')}${normalized}`;
  }
  return `${apiBase}${normalized}`;
}

export default function LoanPaymentRequest() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showMappingModal, setShowMappingModal] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ url: string; fileName?: string } | null>(null);

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<LoanRcLedgerResponse>({
    queryKey: ['loan-rc-ledger', id],
    queryFn: async () => {
      try {
        return await api.get(`/accountant/loans/${id}/rc-ledger`);
      } catch (err: any) {
        const msg = String(err?.message || '').toLowerCase();
        if (
          err?.status === 404 ||
          err?.status === 405 ||
          err?.status === 501 ||
          msg.includes('not found') ||
          msg.includes('cannot get')
        ) {
          return await fetchAndBuildFallbackRcLedger(String(id), user?.id);
        }
        throw err;
      }
    },
    enabled: Boolean(id),
    retry: (count, err) => !isNotFoundError(err) && count < 1,
  });

  useEffect(() => {
    if (searchParams.get('openForm') === 'true' && data?.loanHeader?.billNumber) {
      setShowPaymentModal(true);
    }
  }, [searchParams, data?.loanHeader?.billNumber]);

  const invalidateLedgerQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['loan-rc-ledger', id] });
    queryClient.invalidateQueries({ queryKey: ['loan-payments', id] });
    queryClient.invalidateQueries({ queryKey: ['loan', id] });
    queryClient.invalidateQueries({ queryKey: ['folio-accounts'] });
    queryClient.invalidateQueries({ queryKey: ['account-payments'] });
    queryClient.invalidateQueries({ queryKey: ['accountant-dashboard'] });
  };

  const pendingMappingRequest = data?.mappingHistory?.find(
    (m) => m.status !== 'completed' && m.status !== 'rejected' && m.status !== 'withdrawn'
  );

  const normalizedSummary = data?.summary
    ? {
        ...data.summary,
        reservedHoldback: 0,
        holdbackPercentage: 0,
        availableForNewRequest: Math.max(
          0,
          Number(
            (
              data.summary.creditsMapped -
              data.summary.paidOut -
              data.summary.lockedInRequests
            ).toFixed(2)
          )
        ),
      }
    : undefined;

  const smDecisionMutation = useMutation({
    mutationFn: async ({
      requestId,
      action,
      remark,
    }: {
      requestId: number;
      action: 'approve' | 'reject';
      remark: string;
    }) => {
      const payload =
        action === 'approve'
          ? {
              status: 'sales_manager_approval',
              sales_manager_remarks: remark || undefined,
            }
          : {
              status: 'rejected',
              sales_manager_remarks: remark,
              remarks: remark,
            };
      const res = await fetch(`${getApiBase()}/accountant/payments/${requestId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || json.message || 'Failed to update payment status');
      }
      return { action, json };
    },
    onSuccess: ({ action }) => {
      toast.success(
        action === 'approve'
          ? 'Approved and forwarded to Accountant'
          : 'Payment request rejected'
      );
      invalidateLedgerQueries();
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Action could not be completed');
    },
  });

  const handleViewDocument = (doc: RcLedgerDocument) => {
    const url = resolveDocumentUrl(doc.file_path);
    if (!url) {
      toast.error('Document file path unavailable');
      return;
    }
    setPreviewDoc({ url, fileName: doc.file_name });
  };

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-10 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-teal-700" />
          <p className="text-sm font-medium">Loading RC limit ledger…</p>
        </div>
      </div>
    );
  }

  if (isError && isNotFoundError(error)) {
    return <NotFound />;
  }

  if (isError || !data) {
    return (
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-8">
        <div className="bg-white border border-rose-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">Unable to load RC ledger</h2>
              <p className="text-xs text-slate-500 mt-1">
                {(error as Error)?.message || 'Loan record could not be fetched.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Go back
            </button>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-3.5 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-medium hover:bg-teal-800"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto -mt-3 sm:-mt-4 space-y-2.5">
      {/* Back to Bills / Payments Hub */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/rc-limits/bills?tab=payments')}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
          <span>Back to Payments Hub</span>
        </button>
      </div>

      {/* Page Header & 3 Context Cards */}
      <RcHeaderAndContext
        loanHeader={data.loanHeader}
        contextCards={data.contextCards}
        onOpenMappingModal={() => setShowMappingModal(true)}
        onOpenPaymentModal={() => setShowPaymentModal(true)}
        pendingMappingCode={pendingMappingRequest?.requestCode || null}
        pendingMappingBill={pendingMappingRequest?.billNumber || null}
      />

      {/* Pending Bill Mapping Notice */}
      {pendingMappingRequest && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-900">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              {pendingMappingRequest.billNumber ? (
                <>
                  <span className="font-semibold">Bill {String(pendingMappingRequest.billNumber).toUpperCase()}</span>{' '}
                  DM upload is
                </>
              ) : (
                'Your DM upload is'
              )}{' '}
              currently awaiting Accountant / Admin bill mapping. Once mapped, credits &amp; payment
              requests unlock automatically.
            </span>
          </div>
          {pendingMappingRequest.documents && pendingMappingRequest.documents.length > 0 && (
            <button
              type="button"
              onClick={() => handleViewDocument(pendingMappingRequest.documents[0])}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-800 font-medium hover:bg-amber-100/60 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>View Uploaded DM</span>
            </button>
          )}
        </div>
      )}

      {/* 4 Financial Summary KPI Cards */}
      <RcKpiStrip summary={normalizedSummary || data.summary} />

      {/* 7-Column Bill Ledger Table */}
      <RcBillLedgerTable
        rows={data.ledgerRows || []}
        summary={normalizedSummary || data.summary}
        onViewDocument={handleViewDocument}
      />

      {/* Mapping History & 5-Stage Pipeline Cards */}
      <RcPaymentRequestsSection
        requests={data.paymentRequests || []}
        mappingHistory={data.mappingHistory || []}
        currentUserRole={user?.role}
        actioningRequestId={
          smDecisionMutation.isPending
            ? smDecisionMutation.variables?.requestId ?? null
            : null
        }
        onViewDocument={handleViewDocument}
        onSmAction={(requestId, action, remark) =>
          smDecisionMutation.mutate({ requestId, action, remark })
        }
      />

      {/* Raise Payment Request Modal */}
      {showPaymentModal && (
        <RaisePaymentRequestModal
          loanHeader={data.loanHeader}
          contextCards={data.contextCards}
          summary={normalizedSummary || data.summary}
          rawLoan={data.rawLoan}
          openRequests={data.paymentRequests.filter((r) => r.isOpen)}
          initialPurpose={searchParams.get('purpose') || undefined}
          onClose={() => setShowPaymentModal(false)}
          onSuccess={() => {
            setShowPaymentModal(false);
            invalidateLedgerQueries();
          }}
        />
      )}

      {/* Upload DM / Bill Mapping Request Modal */}
      {showMappingModal && (
        <RaiseBillMappingModal
          loanHeader={data.loanHeader}
          contextCards={data.contextCards}
          rawLoan={data.rawLoan}
          pendingMappingRequest={pendingMappingRequest}
          onClose={() => setShowMappingModal(false)}
          onSuccess={() => {
            setShowMappingModal(false);
            invalidateLedgerQueries();
          }}
        />
      )}

      {/* Floating Document Previewer */}
      {previewDoc &&
        createPortal(
          <DraggableDocumentViewer
            url={previewDoc.url}
            fileName={previewDoc.fileName}
            onClose={() => setPreviewDoc(null)}
          />,
          document.body
        )}
    </div>
  );
}
