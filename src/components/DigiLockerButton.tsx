import { Loader2 } from 'lucide-react';
import type { useSigncareDigilocker } from '@/hooks/useSigncareDigilocker';

// The DigiLocker button used by signup, profile setup, profile and the DSA onboarding: the waiting state, a link when the
// browser blocked the new tab, and "I have finished" to check at once.
export default function DigiLockerButton({ dl, className = '' }: { dl: ReturnType<typeof useSigncareDigilocker>; className?: string }) {
  return (
    <div className={`space-y-2 ${className}`}>
      <button
        type="button"
        onClick={dl.start}
        disabled={dl.working && !dl.linkUrl}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-blue-700 disabled:opacity-70"
      >
        {dl.working ? <><Loader2 size={16} className="animate-spin" />Waiting for DigiLocker…</> : 'Verify with DigiLocker'}
      </button>
      {dl.linkUrl && (
        <a href={dl.linkUrl} target="_blank" rel="opener" className="block text-center text-sm font-semibold text-blue-600 underline">Open DigiLocker</a>
      )}
      {dl.status && <div className="text-center text-xs font-medium text-blue-600" role="status" aria-live="polite">{dl.status}</div>}
      {dl.working && (
        <button type="button" className="w-full text-center text-xs font-semibold text-blue-600 underline" onClick={() => dl.checkNow()}>
          I have finished in DigiLocker
        </button>
      )}
    </div>
  );
}
