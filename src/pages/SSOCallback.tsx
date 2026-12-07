import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { replaceSsoLocation, safeSsoRedirect } from '@/utils/ssoRedirect';
import { AlertCircle, ArrowRight } from 'lucide-react';

export default function SSOCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { exchangeSso } = useAuth();
  const ticket = searchParams.get('ticket');
  const redirect = safeSsoRedirect(searchParams.get('redirect') || searchParams.get('target'));
  const exchange = useRef<{ ticket: string; result: Promise<void> }>();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<'exchanging' | 'success' | 'error'>('exchanging');

  useEffect(() => {
    if (!ticket) {
      setStatus('error');
      setError('No SSO ticket was provided. Please open this link directly from the Finonest App.');
      return;
    }

    setStatus('exchanging');
    setError(null);
    // Reuse the request when React re-runs effects. A second exchange would burn the ticket.
    if (exchange.current?.ticket !== ticket) {
      exchange.current = { ticket, result: exchangeSso(ticket) };
    }
    let active = true;
    void exchange.current.result.then(() => {
      if (!active) return;
      setStatus('success');
      replaceSsoLocation(redirect);
    }).catch((error: unknown) => {
      if (!active) return;
      setStatus('error');
      setError(error instanceof Error && error.name !== 'AbortError'
        ? error.message : 'Could not complete sign-in. Please open a new link or sign in with your MPIN.');
    });
    return () => { active = false; };
  }, [ticket, redirect, exchangeSso]);

  // Exchanging and success are invisible: the redirect lands within a few
  // hundred ms, so a "Signing you in..." card would only flash. Hold the same
  // background so there is no white frame, and show the card for errors only.
  if (status !== 'error') {
    return <div className="min-h-screen bg-slate-950" />;
  }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 text-white">
      <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-3xl p-8 shadow-2xl backdrop-blur-xl text-center">
        <div className="flex justify-center mb-6">
          <img
            src="/Finonest%20logo.png"
            alt="Finonest"
            className="h-10 object-contain"
            onError={(e) => {
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
        </div>

        {status === 'error' && (
          <div className="flex flex-col items-center py-4 space-y-4">
            <div className="w-14 h-14 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center">
              <AlertCircle size={28} />
            </div>
            <h2 className="text-lg font-bold text-slate-100">Unable to Sign In</h2>
            <p className="text-xs text-red-400/90 leading-relaxed bg-red-950/40 p-3 rounded-xl border border-red-800/40">
              {error}
            </p>
            <button
              onClick={() => navigate('/login')}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-semibold py-3 px-6 rounded-xl transition-all shadow-lg text-sm"
            >
              Go to Standard Login <ArrowRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
