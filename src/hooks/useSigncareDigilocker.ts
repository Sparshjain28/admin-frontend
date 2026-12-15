import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';

/**
 * DigiLocker through SignCare (signup, profile setup, profile, DSA onboarding).
 *
 * A click asks the server for a DigiLocker link and opens it in a new tab; the person logs in to DigiLocker there and allows
 * sharing. Meanwhile this page asks the server every few seconds whether the details are ready (the server reads them from
 * SignCare, never from this page). DigiLocker then sends the tab to /digilocker-done.html, which tells this page to check at once.
 *
 * Each link costs credits when it is made, so a link is made only on a click, and a second click while one is still open opens
 * the same link again.
 */

const POLL_MS = 4000;
const GIVE_UP_MS = 15 * 60 * 1000;

type Options = {
  initPath: string;
  /** Where to ask for the details; a function when it depends on state read at that moment. */
  fetchPath: string | (() => string);
  /** Extra body for the init call (e.g. the mobile number on signup). */
  initBody?: () => Record<string, unknown>;
  /** The fetch answer once DigiLocker has shared the details. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each page reads its own fields from the answer
  onResult: (res: any) => void | Promise<void>;
  onError?: (message: string) => void;
  anonymous?: boolean;
};

export function useSigncareDigilocker({ initPath, fetchPath, initBody, onResult, onError, anonymous = false }: Options) {
  const [status, setStatus] = useState('');
  const [working, setWorking] = useState(false); // waiting for the person to finish in DigiLocker
  const [linkUrl, setLinkUrl] = useState(''); // shown as a link when the browser blocked the new tab
  const link = useRef<{ url: string; session?: string; until: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const checking = useRef(false);
  const startedAt = useRef(0);
  const mounted = useRef(true);
  const cb = useRef({ onResult, onError, initBody, fetchPath });
  cb.current = { onResult, onError, initBody, fetchPath };

  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const fail = useCallback((message: string) => {
    stop();
    if (!mounted.current) return;
    setWorking(false);
    setStatus(message);
    cb.current.onError?.(message);
  }, [stop]);

  const check = useCallback(async () => {
    if (checking.current || !link.current) return;
    checking.current = true;
    stop();
    try {
      const path = typeof cb.current.fetchPath === 'function' ? cb.current.fetchPath() : cb.current.fetchPath;
      const res = await api.post(path, link.current.session ? { session: link.current.session } : {}, { anonymous });
      if (!mounted.current) return;
      if (res?.pending) {
        if (Date.now() - startedAt.current > GIVE_UP_MS) { link.current = null; fail('DigiLocker took too long. Please try again.'); return; }
        timer.current = setTimeout(check, POLL_MS);
        return;
      }
      link.current = null;
      setWorking(false);
      setLinkUrl('');
      setStatus('');
      await cb.current.onResult(res);
    } catch (e) {
      link.current = null;
      fail(e instanceof Error && e.message ? e.message : 'DigiLocker verification failed');
    } finally {
      checking.current = false;
    }
  }, [fail, stop]);

  const start = useCallback(async () => {
    // Opened at once, in the click itself, so the browser does not block it; the link is put in when it comes.
    const tab = window.open('', '_blank');
    const open = (url: string) => {
      if (tab && !tab.closed) { tab.location.href = url; setLinkUrl(''); } else setLinkUrl(url);
    };
    setWorking(true);
    setStatus('Complete the DigiLocker login in the new tab, then come back here.');
    startedAt.current = Date.now();
    if (link.current && link.current.until > Date.now()) {
      open(link.current.url);
      stop();
      timer.current = setTimeout(check, POLL_MS);
      return;
    }
    try {
      const res = await api.post(initPath, cb.current.initBody?.() || {}, { anonymous });
      if (!res?.url) throw new Error(res?.error || 'DigiLocker is not available right now. Try again later.');
      const exp = Date.parse(res.expires_at);
      link.current = { url: res.url, session: res.session, until: Number.isFinite(exp) ? exp - 60_000 : Date.now() + 20 * 60_000 };
      if (!mounted.current) { tab?.close(); return; }
      open(res.url);
      stop();
      timer.current = setTimeout(check, POLL_MS);
    } catch (e) {
      tab?.close();
      fail(e instanceof Error && e.message ? e.message : 'Could not start DigiLocker');
    }
  }, [initPath, check, fail, stop]);

  // The done page in the DigiLocker tab says "finished": check straight away instead of waiting for the next poll.
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.origin === window.location.origin && ev.data === 'digilocker-done' && link.current) check();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [check]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; stop(); };
  }, [stop]);

  return { start, checkNow: check, status, working, linkUrl };
}
