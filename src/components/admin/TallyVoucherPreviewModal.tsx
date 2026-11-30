import React from 'react';
import { X, Download, ShieldCheck, Check } from 'lucide-react';
import { toast } from 'sonner';

interface QueueItemLike {
  id: string;
  code: string;
  type: string;
  payee: string;
  payeeMask: string;
  amount: number;
  vchNumber?: string;
  leadInfo?: string;
}

interface TallyVoucherPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDone?: () => void;
  selectedItems?: QueueItemLike[];
  batchAmount?: number;
}

export default function TallyVoucherPreviewModal({
  isOpen,
  onClose,
  onDone,
  selectedItems = [],
  batchAmount = 0,
}: TallyVoucherPreviewModalProps) {
  if (!isOpen) return null;

  const handleDownload = () => {
    toast.success('Tally vouchers XML/PDF downloaded successfully');
  };

  const handleFinish = () => {
    if (onDone) onDone();
    onClose();
    toast.success('Batch released and Tally vouchers synced');
  };

  const hasSelectedItems = selectedItems && selectedItems.length > 0;
  const totalAmount = batchAmount > 0 
    ? batchAmount 
    : hasSelectedItems 
    ? selectedItems.reduce((acc, curr) => acc + (curr.amount || 0), 0)
    : 0;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150"
    >
      <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[88vh] flex flex-col animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-slate-50/90 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight">Tally Voucher Preview</h2>
            <p className="text-[11px] text-slate-500 mt-0.5">Posted automatically on release · Read-only preview</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition cursor-pointer"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1 text-xs">
          {hasSelectedItems ? (
            /* Dynamic Selected Items Preview */
            selectedItems.map((item, idx) => {
              const isWallet = item.type?.toLowerCase().includes('wallet');
              const voucherNumber = item.vchNumber || (item.code ? `VCH-${item.code}` : 'Pending Release');
              const badgeBg = isWallet ? 'bg-purple-50/70 border-purple-100 text-purple-900' : 'bg-teal-50/70 border-teal-100 text-teal-900';
              const pillBg = isWallet ? 'bg-purple-200 text-purple-800' : 'bg-teal-200 text-teal-800';
              const bankLedgerName = item.payeeMask || 'Company Payout Account';

              return (
                <div key={item.id || idx} className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                  <div className={`${badgeBg} px-3.5 py-2 border-b flex items-center justify-between`}>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                      <span className={`rounded ${pillBg} px-1.5 py-0.5 text-[9px] uppercase tracking-wider font-bold`}>
                        ON RELEASE
                      </span>
                      <span>
                        {voucherNumber} · {item.code} · {item.payee}
                      </span>
                    </span>
                    <span className="font-bold text-slate-900 text-xs">
                      ₹{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="p-3">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          <th className="pb-1.5 font-semibold">LEDGER</th>
                          <th className="pb-1.5 text-right font-semibold">DR</th>
                          <th className="pb-1.5 text-right font-semibold">CR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-[11px]">
                        <tr>
                          <td className="py-1.5 font-medium text-slate-800">
                            {item.payee} – payable
                          </td>
                          <td className="py-1.5 text-right text-slate-900 font-bold">
                            ₹{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-1.5 text-right text-slate-400">—</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 font-medium text-slate-800">{bankLedgerName}</td>
                          <td className="py-1.5 text-right text-slate-400">—</td>
                          <td className="py-1.5 text-right text-slate-900 font-bold">
                            ₹{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="py-12 text-center text-slate-500">
              <p className="font-semibold text-slate-700">No payment items selected</p>
              <p className="text-slate-400 text-xs mt-1">
                Select one or more verified payments from the Release Desk to preview their double-entry Tally journal vouchers.
              </p>
            </div>
          )}

          {/* Sync Information Banner */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#0d7489]" />
                <span>Batch Release Authorization</span>
              </span>
              <span className="text-slate-900 font-bold">
                Total: ₹{totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Upon confirming release with PIN 282828, vouchers are synchronized automatically into Tally Prime via the cloud sync tunnel.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 px-5 py-3 bg-slate-50 shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition shadow-2xs cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download vouchers</span>
          </button>
          <button
            type="button"
            onClick={handleFinish}
            className="rounded-lg bg-[#0d7489] hover:bg-[#0b6375] px-5 py-1.5 text-xs font-semibold text-white shadow-xs transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
