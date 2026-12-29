import { API_URL, getAuthHeaders } from '@/lib/api';

// No answer at all (no internet, server restarting): the browser's own text ("Failed to fetch") says nothing to the user.
const ask = (url: string, init: RequestInit) => fetch(url, init)
  .catch(() => { throw new Error('Could not connect. Please check your internet connection and try again.'); });

// Business documents are private: they cannot be opened from a plain link. The browser asks for the file with the
// user's portal session, and the backend decides whether the user may see it.
// Fired by openDsaFile; the DsaFileViewerHost mounted in the app shows the file inside the page.
export const DSA_FILE_EVENT = 'dsa:open-file';
export type DsaFileEventDetail = { id: number | string; label?: string };

// The file as a blob: URL plus its type (image/..., application/pdf).
export async function fetchDsaFileBlob(fileId: number | string): Promise<{ url: string; type: string }> {
  const base = API_URL;
  const res = await ask(`${base}/dsa-applications/files/${fileId}`, {
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Could not open the file' }));
    throw new Error(err.error || err.message || 'Could not open the file');
  }
  const blob = await res.blob();
  return { url: URL.createObjectURL(blob), type: blob.type || res.headers.get('Content-Type') || '' };
}

// Opens a DSA file inside the page (DsaFileViewerHost). Without a viewer on the page, it opens a new tab;
// that tab is opened inside the click, before the download, so the browser does not block it as a pop-up.
export async function openDsaFile(fileId: number | string, label?: string): Promise<void> {
  const ev = new CustomEvent<DsaFileEventDetail>(DSA_FILE_EVENT, { detail: { id: fileId, label }, cancelable: true });
  if (!window.dispatchEvent(ev)) return; // a viewer took it
  const w = window.open('', '_blank');
  if (w) w.opener = null;
  try {
    const { url } = await fetchDsaFileBlob(fileId);
    if (w && !w.closed) w.location.href = url; else window.location.assign(url);
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    w?.close();
    throw e;
  }
}

export type DsaFileKind = 'registration' | 'authority' | 'office_photo' | 'gst_udyam_doc' | 'business_pan_card' | 'aadhaar_front' | 'aadhaar_back' | 'pan_front' | 'pan_back';
// extra: more form fields sent with the file, such as the place an office photo was taken.
export async function uploadDsaFile(path: string, kind: DsaFileKind, file: File, extra: Record<string, string | number> = {}): Promise<{ id: number; name: string; size: number }> {
  const base = API_URL;
  const fd = new FormData();
  fd.append('kind', kind);
  for (const [k, v] of Object.entries(extra)) fd.append(k, String(v));
  fd.append('document', file);
  const res = await ask(`${base}${path}`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: fd,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.file) throw new Error(data?.error || data?.message || 'Upload failed');
  return data.file;
}

// What the signed copy says (Schedule 1 and the signatures), to fill the form: of the given file, or else of the copy already saved. `locked` names the values that need no correction.
export type SignedCopyReading = { source: 'text' | 'scan' | null; values: { signed_on?: string; place?: string; signer_name?: string; finonest_name?: string; finonest_role?: string }; locked: string[] };
export async function readSignedCopy(appId: number | string, signedCopy: File | null): Promise<SignedCopyReading> {
  const fd = new FormData();
  if (signedCopy) fd.append('document', signedCopy);
  const res = await ask(`${API_URL}/dsa-applications/${appId}/agreement/offline/read`, { method: 'POST', headers: getAuthHeaders(), body: fd });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new Error(data?.error || data?.message || 'Could not read the signed copy');
  return { source: data.source ?? null, values: data.values || {}, locked: data.locked || [] };
}

// The agreement signed on paper: the signed copy and the typed details. On a change the file can be left out. An error carries `fields` (one message per wrong field) when the server names them.
export async function saveOfflineAgreement(appId: number | string, details: Record<string, string>, signedCopy: File | null): Promise<void> {
  const fd = new FormData();
  for (const [k, v] of Object.entries(details)) fd.append(k, v);
  if (signedCopy) fd.append('document', signedCopy);
  const res = await ask(`${API_URL}/dsa-applications/${appId}/agreement/offline`, { method: 'POST', headers: getAuthHeaders(), body: fd });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw Object.assign(new Error(data?.error || data?.message || 'Could not save the agreement'), { fields: data?.fields });
}

// A private file as an object URL (for a thumbnail), fetched with the user's login. The caller revokes it.
export async function fetchDsaFileUrl(fileId: number | string): Promise<string> {
  const base = API_URL;
  const res = await ask(`${base}/dsa-applications/files/${fileId}`, { headers: getAuthHeaders() });
  if (!res.ok) throw new Error('Could not load the photo');
  return URL.createObjectURL(await res.blob());
}

function reviewerAgreementPath(appId: number | string, fileId: number | string | null | undefined, action: 'preview' | 'download') {
  if (!/^[1-9]\d*$/.test(String(appId)) || (fileId != null && !/^[1-9]\d*$/.test(String(fileId)))) {
    throw new Error('A valid application or file ID is required.');
  }
  return fileId == null
    ? `/dsa-applications/${appId}/agreement/${action}`
    : `/dsa-applications/files/${fileId}`;
}

// Show the signed file when available, or request a preview for this application.
export async function fetchAgreementPdfUrl(appId: number | string, fileId?: number | string | null): Promise<string> {
  const url = `${API_URL}${reviewerAgreementPath(appId, fileId, 'preview')}`;
  const res = await ask(url, { headers: getAuthHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Could not open the agreement' }));
    throw new Error(err.error || err.message || 'Could not open the agreement');
  }
  // Typed as PDF so the browser's PDF viewer shows it even if the server sent another type.
  return URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: 'application/pdf' }));
}

// Downloads the signed agreement PDF directly to device
export async function downloadAgreementPdf(appId: number | string, fileId?: number | string | null, filename = 'Finonest_Channel_Partner_Agreement.pdf'): Promise<void> {
  const url = `${API_URL}${reviewerAgreementPath(appId, fileId, 'download')}`;

  const res = await ask(url, {
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Could not download the agreement' }));
    throw new Error(err.error || err.message || 'Could not download the agreement');
  }
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}

