import { useEffect, useState } from 'react';
import { API_BASE_URL, getAuthHeaders, resolvePortalUploadUrl } from './api';

const PUBLIC_UPLOAD_PREFIXES = [
  '/uploads/bank-logos/',
  '/uploads/card-variants/',
  '/uploads/temp/',
];

export function resolveUploadUrl(rawPath: string | null | undefined): string | null {
  if (!rawPath || rawPath === 'null') return null;
  const trimmed = rawPath.trim();
  if (!trimmed) return null;
  if (/^(https?:|blob:|data:)/i.test(trimmed)) return resolvePortalUploadUrl(trimmed);
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${API_BASE_URL}${normalized}`;
}

export function isProtectedUploadPath(urlOrPath: string | null | undefined): boolean {
  if (!urlOrPath) return false;
  const trimmed = resolvePortalUploadUrl(urlOrPath.trim());
  if (!trimmed || trimmed.startsWith('//') || /^(blob:|data:)/i.test(trimmed)) return false;

  const isAbsoluteHttp = /^https?:\/\//i.test(trimmed);
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';

  try {
    const parsed = new URL(trimmed, currentOrigin);
    if (isAbsoluteHttp) {
      const apiOrigin = API_BASE_URL ? new URL(API_BASE_URL, currentOrigin).origin : currentOrigin;
      if (parsed.origin !== apiOrigin && parsed.origin !== currentOrigin) {
        return false;
      }
    }

    const pathname = parsed.pathname.toLowerCase();
    const uploadPath = pathname.startsWith('/api/uploads/')
      ? pathname.slice(4)
      : pathname;

    if (!uploadPath.startsWith('/uploads/')) return false;
    return !PUBLIC_UPLOAD_PREFIXES.some((prefix) => uploadPath.startsWith(prefix));
  } catch {
    return false;
  }
}

export async function fetchProtectedUploadBlob(urlOrPath: string): Promise<Blob> {
  const fetchUrl = resolveUploadUrl(urlOrPath);
  if (!fetchUrl) {
    throw new Error('Invalid upload path');
  }
  if (!isProtectedUploadPath(fetchUrl)) {
    throw new Error('Blocked untrusted upload fetch');
  }
  const response = await fetch(fetchUrl, {
    headers: getAuthHeaders(),
    redirect: 'error',
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch file (${response.status})`);
  }
  return response.blob();
}

export function isSafeOpenUrl(urlOrPath: string | null | undefined): boolean {
  if (!urlOrPath) return false;
  const trimmed = urlOrPath.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:')) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    const isLocalHost = host === 'localhost' || host === '127.0.0.1';
    if (parsed.protocol === 'http:' && !isLocalHost) return false;
    const apiHost = (() => {
      try {
        return API_BASE_URL ? new URL(API_BASE_URL).hostname.toLowerCase() : '';
      } catch {
        return '';
      }
    })();
    const currentHost =
      typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';

    return (
      host === apiHost ||
      host === currentHost ||
      isLocalHost ||
      host === 'finonest.com' ||
      host.endsWith('.finonest.com') ||
      host === 'finonest.org' ||
      host.endsWith('.finonest.org')
    );
  } catch {
    return false;
  }
}

export async function openProtectedUpload(urlOrPath: string): Promise<void> {
  const resolved = resolveUploadUrl(urlOrPath);
  if (!resolved) return;
  if (!isSafeOpenUrl(resolved)) {
    throw new Error('Blocked unsafe document URL');
  }

  if (!isProtectedUploadPath(resolved)) {
    window.open(resolved, '_blank', 'noopener,noreferrer');
    return;
  }

  // Open blank window synchronously inside click handler to avoid popup blockers
  const previewWindow = window.open('', '_blank');
  if (previewWindow) {
    previewWindow.opener = null;
  }

  try {
    const blob = await fetchProtectedUploadBlob(resolved);
    const blobUrl = URL.createObjectURL(blob);
    if (previewWindow) {
      previewWindow.location.href = blobUrl;
    } else {
      const a = document.createElement('a');
      a.href = blobUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  } catch (error) {
    previewWindow?.close();
    throw error;
  }
}

export async function downloadProtectedUpload(
  urlOrPath: string,
  filename: string
): Promise<void> {
  const resolved = resolveUploadUrl(urlOrPath);
  if (!resolved) return;
  if (!isSafeOpenUrl(resolved)) {
    throw new Error('Blocked unsafe document URL');
  }

  if (!isProtectedUploadPath(resolved)) {
    const a = document.createElement('a');
    a.href = resolved;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  const blob = await fetchProtectedUploadBlob(resolved);
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
}

export function useProtectedUploadUrl(rawPath: string | null | undefined) {
  const resolved = resolveUploadUrl(rawPath);
  const isRenderableUrl =
    !!resolved && (resolved.startsWith('data:image/') || isSafeOpenUrl(resolved));
  const safeResolved = isRenderableUrl ? resolved : null;
  const needsAuthFetch = !!safeResolved && isProtectedUploadPath(safeResolved);

  const [state, setState] = useState<{
    url: string | null;
    isLoading: boolean;
    error: boolean;
    mimeType: string | null;
  }>(() => ({
    url: needsAuthFetch ? null : safeResolved,
    isLoading: needsAuthFetch,
    error: !!resolved && !safeResolved,
    mimeType: null,
  }));

  useEffect(() => {
    if (!safeResolved) {
      setState({ url: null, isLoading: false, error: !!resolved, mimeType: null });
      return;
    }

    if (!needsAuthFetch) {
      setState({ url: safeResolved, isLoading: false, error: false, mimeType: null });
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    const controller = new AbortController();

    setState({ url: null, isLoading: true, error: false, mimeType: null });

    fetch(safeResolved, { headers: getAuthHeaders(), signal: controller.signal, redirect: 'error' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setState({
          url: objectUrl,
          isLoading: false,
          error: false,
          mimeType: blob.type || null,
        });
      })
      .catch((err) => {
        if (cancelled || err?.name === 'AbortError') return;
        setState({ url: null, isLoading: false, error: true, mimeType: null });
      });

    return () => {
      cancelled = true;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [resolved, safeResolved, needsAuthFetch]);

  return state;
}
