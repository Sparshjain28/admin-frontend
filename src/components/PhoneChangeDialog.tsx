import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { authAPI } from '@/lib/api';

export function PhoneChangeDialog({ currentPhone, onChanged }: { currentPhone: string; onChanged: (phone: string) => void }) {
  const { changeLoginPhone } = useAuth();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [currentMpin, setCurrentMpin] = useState('');
  const [sent, setSent] = useState(false);
  const [proof, setProof] = useState('');
  const [pending, setPending] = useState<'send' | 'save' | null>(null);
  const [error, setError] = useState('');

  const validPhone = /^[6-9]\d{9}$/.test(phone) && phone !== currentPhone.replace(/\D/g, '').slice(-10);
  const readyToSave = !!proof || /^\d{6}$/.test(otp);

  const clearVerification = () => {
    setOtp('');
    setProof('');
    setCurrentMpin('');
  };

  const close = () => {
    setOpen(false);
    setPhone('');
    setSent(false);
    setError('');
    clearVerification();
  };

  const sendOtp = async () => {
    if (pending || !validPhone) return;
    setPending('send');
    setError('');
    setSent(false);
    clearVerification();
    try {
      const result = await authAPI.sendMobileOtp(phone);
      if (!result?.success) throw new Error('Could not send OTP.');
      setSent(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not send OTP.');
    } finally {
      setPending(null);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || !validPhone) return;
    if (!sent) return sendOtp();
    if (!readyToSave || !/^\d{4}$/.test(currentMpin)) return;

    setPending('save');
    setError('');
    try {
      let verifiedProof = proof;
      if (!verifiedProof) {
        const result = await authAPI.verifyMobileOtp(phone, otp);
        if (!result?.success || result.token || typeof result.otp_proof !== 'string' || !result.otp_proof) {
          throw new Error('Could not verify the new number. Request another OTP and try again.');
        }
        verifiedProof = result.otp_proof;
        setProof(verifiedProof);
        setOtp('');
      }
      await changeLoginPhone(phone, verifiedProof, currentMpin);
      onChanged(phone);
      close();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not update the mobile number.');
    } finally {
      setCurrentMpin('');
      setPending(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={next => {
      if (pending) return;
      if (next) setOpen(true);
      else close();
    }}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm">Change</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change login mobile number</DialogTitle>
          <DialogDescription>Verify the new number by SMS and confirm your current MPIN.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={id + '-phone'}>New mobile number</Label>
            <Input
              id={id + '-phone'}
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={10}
              value={phone}
              disabled={!!pending}
              onChange={event => {
                setPhone(event.target.value.replace(/\D/g, '').slice(0, 10));
                setSent(false);
                setError('');
                clearVerification();
              }}
            />
          </div>
          {sent && (
            <>
              {proof ? <p className="text-sm">New mobile number verified.</p> : (
                <div className="space-y-2">
                  <Label htmlFor={id + '-otp'}>SMS verification code</Label>
                  <Input
                    id={id + '-otp'}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otp}
                    disabled={!!pending}
                    onChange={event => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor={id + '-mpin'}>Current MPIN</Label>
                <Input
                  id={id + '-mpin'}
                  type="password"
                  inputMode="numeric"
                  autoComplete="current-password"
                  maxLength={4}
                  value={currentMpin}
                  disabled={!!pending}
                  onChange={event => setCurrentMpin(event.target.value.replace(/\D/g, '').slice(0, 4))}
                />
              </div>
              <Button type="button" variant="link" className="h-auto p-0" disabled={!!pending} onClick={sendOtp}>Resend OTP</Button>
            </>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close} disabled={!!pending}>Cancel</Button>
            <Button type="submit" disabled={!!pending || !validPhone || (sent && (!readyToSave || currentMpin.length !== 4))}>
              {pending === 'send' ? 'Sending OTP…' : pending === 'save' ? 'Saving…' : sent ? 'Verify and save' : 'Send OTP'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
