import { API_URL, getAuthHeaders } from '@/lib/api';
import React, { useState } from 'react';
import { Loader2, X, Link as LinkIcon, Smartphone, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import OtpVerification, { type OtpResult } from '@/components/OtpVerification';
import ConsentModalBefore from '@/design-before/ConsentModal';
import { isDesktopScreen } from '@/hooks/use-mobile';

const choice = 'flex w-full items-center gap-3 rounded-[18px] p-3 text-left text-sm font-medium transition-colors disabled:opacity-60';

interface ConsentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (skipped?: boolean) => void;
  mobile: string;
  pan?: string;
  associateName?: string;
  customerName?: string;
  hideSkipButton?: boolean;
}

// Phones and tablets keep the earlier popup. Decided once, so turning the device
// does not restart a verification that is already running.
export default function ConsentModal(props: ConsentModalProps) {
  const [isDesktop] = useState(isDesktopScreen);
  return isDesktop ? <PartnerConsentModal {...props} /> : <ConsentModalBefore {...props} />;
}

function PartnerConsentModal({ isOpen, onClose, onSuccess, mobile, pan, associateName, customerName, hideSkipButton }: ConsentModalProps) {
  const [consentMode, setConsentMode] = useState<'SELECTION' | 'LINK' | 'OTP'>('SELECTION');
  const [loading, setLoading] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpVerificationId, setOtpVerificationId] = useState('');
  const [linkAttemptId, setLinkAttemptId] = useState('');

  const onSuccessCalled = React.useRef(false);
  // Desktop goes straight to the OTP: it is sent as soon as the popup opens. If sending fails,
  // the choice screen (WhatsApp link, OTP, skip) shows as before.
  const [autoSending, setAutoSending] = useState(false);
  const autoOtpTried = React.useRef(false);
  React.useEffect(() => {
    if (!isOpen) {
      autoOtpTried.current = false;
      setConsentMode('SELECTION');
      return;
    }
    if (autoOtpTried.current) return;
    autoOtpTried.current = true;
    setAutoSending(true);
    handleTriggerOtp().finally(() => setAutoSending(false));
    // Runs once per opening; handleTriggerOtp reads the current props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  React.useEffect(() => {
    let intervalId: NodeJS.Timeout;

    if (consentMode === 'LINK' && linkAttemptId) {
      intervalId = setInterval(async () => {
        try {
          const res = await fetch(`${API_URL}/consent/link/status/${linkAttemptId}`, {
            headers: getAuthHeaders()
          });
          if (res.ok) {
            const data = await res.json();
            if (data.status === 'COMPLETED') {
              clearInterval(intervalId);
              if (!onSuccessCalled.current) {
                onSuccessCalled.current = true;
                if (data.bureauPullDecision === 'DENIED') {
                  toast.error('Customer DENIED consent for CIBIL check!');
                  onSuccess(true); // skip CIBIL
                } else {
                  toast.success('Customer approved consent successfully!');
                  onSuccess(false);
                }
              }
            }
          }
        } catch (err) {
          console.error('Error checking link status', err);
        }
      }, 3000);
    }

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [consentMode, linkAttemptId, onSuccess]);

  if (!isOpen) return null;

  const handleSendLink = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/consent/link/initiate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({
          mobileNumber: mobile,
          purposeIds: ['BUREAU_PULL'],
          deliveryChannel: 'WHATSAPP',
          associateName: associateName || 'Our Associate',
          customerName: customerName || 'Customer'
        })
      });
      if (!res.ok) throw new Error('Failed to send consent link');
      const data = await res.json();
      setLinkAttemptId(data.attemptId);
      setConsentMode('LINK');
      toast.success('Consent link sent via WhatsApp!');
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };
  const handleTriggerOtp = async (): Promise<boolean> => {
    setLoading(true);
    try {
      // Create a dummy subject if needed or rely on backend fallback logic
      const res = await fetch(`${API_URL}/consent/otp/trigger`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({
          subjectId: '00000000-0000-0000-0000-000000000000', // Typically fetched, but the backend handles it or we need to pass a real one. Let's assume the backend handles it or we pass a generic one for now.
          mobileNumber: mobile,
          purposeIds: ['BUREAU_PULL'],
          fallbackReason: 'LINK_NOT_OPENED',
          primaryAttemptId: linkAttemptId || undefined
        })
      });
      if (!res.ok) throw new Error('We could not send the OTP. Please try again.');
      const data = await res.json();
      setOtpVerificationId(data.otpVerificationId);
      setConsentMode('OTP');
      toast.success('OTP sent to customer!');
      return true;
    } catch (error: any) {
      toast.error(error.message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitOtp = async (otp: string): Promise<OtpResult> => {
    try {
      const res = await fetch(`${API_URL}/consent/otp/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({
          otpVerificationId,
          otp,
          mobileNumber: mobile,
          ...(pan ? { pan } : {}),
          decisions: [
            { purposeId: 'BUREAU_PULL', status: 'APPROVED' }
          ]
        })
      });
      if (res.ok) return 'verified';
      // The server has no error codes here, only text; it is read to pick our own message, never shown.
      const reason = String((await res.json().catch(() => null))?.error || '');
      if (/invalid otp/i.test(reason)) return 'wrong';
      if (/expired|already used|not found/i.test(reason)) return 'expired';
      if (/max otp attempts/i.test(reason)) return 'locked';
      return 'error';
    } catch {
      return 'error';
    }
  };

  if (consentMode === 'OTP') {
    return (
      <div className="fixed inset-0 z-[100] !mt-0 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
        <div role="dialog" aria-modal="true" aria-label="Customer verification code" className="relative w-full max-w-[400px] rounded-[28px] bg-white shadow-xl animate-in fade-in zoom-in duration-200">
          {!otpBusy && (
            <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 z-10 rounded-full p-1.5 text-[#696A67] hover:bg-[#F7F7F5]">
              <X size={18} />
            </button>
          )}
          <OtpVerification
            mobile={mobile}
            onVerify={handleSubmitOtp}
            onVerified={() => { setOtpBusy(false); onSuccess(); }}
            onResend={handleTriggerOtp}
            onStatusChange={setOtpBusy}
          />
          {!otpBusy && !hideSkipButton && (
            <div className="flex justify-center px-6 pb-6 -mt-2 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    toast.info('OTP Skipped. Please fill CIBIL details manually.');
                    onSuccess(true);
                  }}
                  disabled={loading}
                  className="rounded-full px-2 py-1.5 font-medium text-[#696A67] hover:bg-[#F7F7F5] hover:text-[#191816] disabled:opacity-50"
                >
                  Skip OTP &amp; Fill Manually
                </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] !mt-0 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div role="dialog" aria-modal="true" aria-label="Customer consent" className="relative max-h-full w-full max-w-md overflow-y-auto rounded-[28px] bg-white p-7 shadow-xl animate-in fade-in zoom-in duration-200">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full p-1.5 text-[#696A67] hover:bg-[#F7F7F5]">
          <X size={18} />
        </button>
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#DFF6FA] text-[#126878]"><ShieldCheck size={20} /></span>
        <p className="mt-4 text-sm text-[#696A67]">Customer consent</p>
        <h3 className="mt-1 text-[24px] leading-tight tracking-[-0.5px] text-[#191816]">Customer consent required</h3>

        <div className="mt-3">
          {consentMode === 'SELECTION' && autoSending && (
            <div role="status" className="mt-3 flex items-center gap-3 rounded-[18px] bg-[#DFF6FA] p-4">
              <Loader2 size={17} className="animate-spin text-[#126878]" />
              <p className="text-sm text-[#126878]">Sending OTP to {mobile}…</p>
            </div>
          )}
          {consentMode === 'SELECTION' && !autoSending && (
            <div>
              <p className="text-sm text-[#696A67]">
                Please collect consent from the customer before fetching their CIBIL report.
              </p>
              <div className="mt-6 space-y-2">
                <button type="button" onClick={handleSendLink} disabled={loading} className={`${choice} bg-[#161514] text-white hover:bg-[#2B2A28]`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10">{loading ? <Loader2 size={17} className="animate-spin" /> : <LinkIcon size={17} />}</span>
                  Send Consent Link via WhatsApp
                </button>
                <button type="button" onClick={handleTriggerOtp} disabled={loading} className={`${choice} bg-[#F7F7F5] text-[#191816] hover:bg-[#EDEDEA]`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white">{loading ? <Loader2 size={17} className="animate-spin" /> : <Smartphone size={17} />}</span>
                  Use OTP Fallback (Customer Present)
                </button>
              </div>
              {!hideSkipButton && (
                <button
                  type="button"
                  onClick={() => {
                    toast.info('OTP Skipped. Please fill CIBIL details manually.');
                    onSuccess(true);
                  }}
                  disabled={loading}
                  className="mt-4 h-11 w-full rounded-full text-sm font-medium text-[#696A67] hover:bg-[#F7F7F5] hover:text-[#191816] disabled:opacity-50"
                >
                  Skip OTP & Fill Manually
                </button>
              )}
            </div>
          )}

          {consentMode === 'LINK' && (
            <div>
              <div role="status" className="mt-3 flex gap-3 rounded-[18px] bg-[#DFF6FA] p-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#126878]"><Loader2 size={17} className="animate-spin" /></span>
                <div>
                  <h4 className="text-[15px] font-medium text-[#191816]">Waiting for Approval...</h4>
                  <p className="mt-1 text-[13px] text-[#126878]">
                    A consent link has been sent to {mobile}. Please ask the customer to open the link and approve.
                    The form will automatically continue once approved.
                  </p>
                </div>
              </div>
              <button type="button" onClick={handleTriggerOtp} disabled={loading} className="mt-5 h-12 w-full rounded-full bg-[#F7F7F5] text-sm font-medium text-[#191816] hover:bg-[#EDEDEA] disabled:opacity-50">
                Link not working? Use OTP Fallback
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
