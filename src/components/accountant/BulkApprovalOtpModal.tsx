import React, { useState, useRef, useEffect } from 'react';
import { X, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { PaymentsHubItem } from './paymentsHubTypes';

interface BulkApprovalOtpModalProps {
  items?: PaymentsHubItem[];
  onClose: () => void;
  onConfirm: (items: PaymentsHubItem[], remark: string, otp: string) => Promise<void>;
}

export default function BulkApprovalOtpModal({
  items = [],
  onClose,
  onConfirm,
}: BulkApprovalOtpModalProps) {
  const [pin, setPin] = useState(['', '', '', '', '', '']);
  const pinInputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Auto-focus first digit on open
  useEffect(() => {
    const timer = setTimeout(() => {
      pinInputsRef.current[0]?.focus();
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  const totalAmount = (items || []).reduce(
    (sum, item) => sum + (Number(item?.amount) || 0),
    0
  );

  const handlePinChange = (index: number, val: string) => {
    // Handle paste or typing multiple digits
    if (val.length > 1) {
      const digits = val.replace(/\D/g, '').slice(0, 6).split('');
      if (digits.length > 0) {
        const nextPin = [...pin];
        digits.forEach((d, i) => {
          if (index + i < 6) nextPin[index + i] = d;
        });
        setPin(nextPin);
        const nextFocus = Math.min(index + digits.length, 5);
        pinInputsRef.current[nextFocus]?.focus();
        return;
      }
    }

    const digit = val.slice(-1).replace(/\D/g, '');
    const newPin = [...pin];
    newPin[index] = digit;
    setPin(newPin);
    if (digit && index < 5) {
      pinInputsRef.current[index + 1]?.focus();
    }
  };

  const handlePinKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!pin[index] && index > 0) {
        const newPin = [...pin];
        newPin[index - 1] = '';
        setPin(newPin);
        pinInputsRef.current[index - 1]?.focus();
      } else {
        const newPin = [...pin];
        newPin[index] = '';
        setPin(newPin);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      pinInputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      pinInputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const digits = pasted.split('');
    const nextPin = ['', '', '', '', '', ''];
    digits.forEach((d, i) => {
      nextPin[i] = d;
    });
    setPin(nextPin);
    const focusIdx = Math.min(digits.length, 5);
    pinInputsRef.current[focusIdx]?.focus();
  };

  const handleConfirm = async () => {
    if (items.length === 0) {
      toast.error('No requests selected for batch approval.');
      return;
    }

    const fullPin = pin.join('');
    if (fullPin.length !== 4 && fullPin.length !== 6) {
      toast.error('Enter your 6-digit transaction PIN (or your 4-digit MPIN if you have not set one).');
      pinInputsRef.current[fullPin.length]?.focus();
      return;
    }

    try {
      setSubmitting(true);
      await onConfirm(
        items,
        'L2 checklist verified and batch forwarded to Admin.',
        fullPin
      );
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Failed to push requests to Admin');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 p-3 sm:p-5 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-md sm:max-w-lg md:max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 transition-all">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 relative bg-white">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>

          <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            Push {items.length} Verified {items.length === 1 ? 'Request' : 'Requests'} to Admin
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Total Batch Amount:{' '}
            <span className="font-bold text-emerald-700 font-mono">
              ₹
              {totalAmount.toLocaleString('en-IN', {
                minimumFractionDigits: 2,
              })}
            </span>
          </p>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 text-xs">
          {/* Items in this Batch */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 max-h-44 overflow-y-auto space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              <span>Items in this Batch</span>
              <span className="font-mono text-slate-400 font-normal">{items.length} items</span>
            </div>

            {items.length === 0 ? (
              <div className="py-3 text-center text-slate-400 text-xs">
                No requests selected from table
              </div>
            ) : (
              items.map((it) => (
                <div
                  key={it.id}
                  className="flex justify-between items-center text-xs py-1 border-b border-slate-100 last:border-none"
                >
                  <div className="flex items-center gap-1.5 truncate max-w-[240px]">
                    <span className="font-mono font-bold text-slate-800">
                      {it.requestCode || 'REQ'}
                    </span>
                    <span className="text-slate-500 truncate">
                      ({it.beneficiaryName || 'Beneficiary'})
                    </span>
                  </div>
                  <span className="font-mono text-slate-900 font-semibold shrink-0">
                    ₹
                    {(Number(it.amount) || 0).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
              ))
            )}
          </div>

          {/* Accountant MPIN Confirmation */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
              <span>Approval PIN <span className="text-rose-500">*</span> <span className="font-normal text-slate-500">(6-digit transaction PIN, or 4-digit MPIN if you have not set one)</span></span>
            </div>
            <div className="flex items-center gap-2.5">
              {pin.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => (pinInputsRef.current[idx] = el)}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  data-lpignore="true"
                  data-form-type="other"
                  name={`bulk-mpin-digit-${idx}`}
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handlePinChange(idx, e.target.value)}
                  onKeyDown={(e) => handlePinKeyDown(idx, e)}
                  onPaste={handlePaste}
                  style={{ WebkitTextSecurity: 'disc' } as React.CSSProperties}
                  className="w-11 h-12 text-center font-mono text-lg font-bold rounded-xl border-2 border-slate-300 focus:border-[#0d7489] focus:outline-none bg-white text-slate-900 shadow-2xs transition-colors"
                />
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 bg-white flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={![4, 6].includes(pin.join('').length) || submitting || items.length === 0}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0d7489] hover:bg-[#0b6173] text-white text-xs font-bold shadow-sm transition disabled:opacity-50 cursor-pointer"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Push to Admin</span>
          </button>
        </div>
      </div>
    </div>
  );
}
