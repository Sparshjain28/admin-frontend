import { useEffect, useRef, useState } from 'react';
import { Loader2, ShieldCheck, X } from 'lucide-react';
import { API_URL, getAuthHeaders } from '@/lib/api';
import OtpVerification, { type OtpResult } from '@/components/OtpVerification';

// The guarantor's own consent for their credit report: an OTP to the guarantor's phone, typed in by the agent.
// No link. The consent is recorded against the guarantor's mobile and PAN, so the bureau pull that follows is theirs.

type Props = {
  isOpen: boolean;
  name: string;
  mobile: string;
  pan: string;
  onClose: () => void;
  /** skipped: the agent went on without the guarantor's report. */
  onSuccess: (skipped?: boolean) => void;
};

export default function GuarantorConsentOtp({ isOpen, name, mobile, pan, onClose, onSuccess }: Props) {
  const [verificationId, setVerificationId] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [busy, setBusy] = useState(false);
  const tried = useRef(false);

  const send = async (): Promise<boolean> => {
    setSending(true);
    setSendError('');
    try {
      const res = await fetch(`${API_URL}/consent/otp/trigger`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        // The server finds or makes the consent subject for this mobile.
        body: JSON.stringify({ subjectId: '00000000-0000-0000-0000-000000000000', mobileNumber: mobile, purposeIds: ['BUREAU_PULL'], fallbackReason: 'AGENT_OVERRIDE' }),
      });
      if (!res.ok) throw new Error('send');
      const data = await res.json();
      setVerificationId(data.otpVerificationId || '');
      return true;
    } catch {
      setSendError('We could not send the OTP to the guarantor. Please try again.');
      return false;
    } finally {
      setSending(false);
    }
  };

  // The OTP goes as soon as the popup opens, once per opening.
  useEffect(() => {
    if (!isOpen) { tried.current = false; setVerificationId(''); setSendError(''); return; }
    if (tried.current) return;
    tried.current = true;
    void send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const verify = async (otp: string): Promise<OtpResult> => {
    try {
      const res = await fetch(`${API_URL}/consent/otp/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ otpVerificationId: verificationId, otp, mobileNumber: mobile, pan, decisions: [{ purposeId: 'BUREAU_PULL', status: 'APPROVED' }] }),
      });
      if (res.ok) return 'verified';
      // The server answers in text only; it is read to pick our own message, never shown.
      const reason = String((await res.json().catch(() => null))?.error || '');
      if (/invalid otp/i.test(reason)) return 'wrong';
      if (/expired|already used|not found/i.test(reason)) return 'expired';
      if (/max otp attempts/i.test(reason)) return 'locked';
      return 'error';
    } catch {
      return 'error';
    }
  };

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[100] !mt-0 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-label="Guarantor consent" className="relative max-h-full w-full max-w-[400px] overflow-y-auto rounded-[28px] bg-white shadow-xl">
        {!busy && (
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 z-10 rounded-full p-1.5 text-[#696A67] hover:bg-[#F7F7F5]">
            <X size={18} />
          </button>
        )}
        <div className="px-6 pt-6">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#DFF6FA] text-[#126878]"><ShieldCheck size={20} /></span>
          <p className="mt-3 text-sm text-[#696A67]">Guarantor consent</p>
          <h3 className="mt-0.5 text-[20px] font-medium leading-tight text-[#191816]">{name || 'Guarantor'}</h3>
          <p className="mt-1 text-[13px] text-[#696A67]">The guarantor&rsquo;s credit report needs their own OTP. Ask them for the code sent to their phone.</p>
        </div>
        {sending && !verificationId && (
          <div role="status" className="mx-6 mt-4 flex items-center gap-3 rounded-[18px] bg-[#DFF6FA] p-4 text-sm text-[#126878]"><Loader2 size={17} className="animate-spin" />Sending OTP to the guarantor...</div>
        )}
        {sendError && (
          <div role="alert" className="mx-6 mt-4 space-y-3 rounded-[18px] bg-[#FEECEA] p-4 text-sm text-[#B42318]">
            <p>{sendError}</p>
            <button type="button" onClick={() => void send()} className="h-10 rounded-full bg-[#161514] px-5 text-[13px] font-medium text-white">Try again</button>
          </div>
        )}
        {verificationId && (
          <OtpVerification mobile={mobile} person="guarantor" onVerify={verify} onVerified={() => { setBusy(false); onSuccess(); }} onResend={send} onStatusChange={setBusy} />
        )}
        {!busy && (
          <div className="flex justify-center px-6 pb-6 pt-2">
            <button type="button" onClick={() => onSuccess(true)} className="rounded-full px-3 py-1.5 text-sm font-medium text-[#696A67] hover:bg-[#F7F7F5] hover:text-[#191816]">
              Go on without the guarantor&rsquo;s report
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
