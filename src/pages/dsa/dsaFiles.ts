// Business documents are private: they cannot be opened from a plain link. The browser asks for the file with the
// user's login token, and the backend decides whether this user may see it (the applicant, or a reviewer of that application).
// Fired by openDsaFile; the DsaFileViewerHost mounted in the app shows the file inside the page.
export const DSA_FILE_EVENT = 'dsa:open-file';
export type DsaFileEventDetail = { id: number | string; label?: string };

// The file with the user's login token, as a blob: URL plus its type (image/..., application/pdf).
export async function fetchDsaFileBlob(fileId: number | string): Promise<{ url: string; type: string }> {
  const base = import.meta.env.VITE_API_URL || '/api';
  const res = await fetch(`${base}/dsa-applications/files/${fileId}`, {
    headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` },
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

export type DsaFileKind = 'registration' | 'authority' | 'office_photo' | 'gst_udyam_doc' | 'aadhaar_front' | 'aadhaar_back' | 'pan_front' | 'pan_back';
// extra: more form fields sent with the file, such as the place an office photo was taken.
export async function uploadDsaFile(path: string, kind: DsaFileKind, file: File, extra: Record<string, string | number> = {}): Promise<{ id: number; name: string; size: number }> {
  const base = import.meta.env.VITE_API_URL || '/api';
  const fd = new FormData();
  fd.append('kind', kind);
  for (const [k, v] of Object.entries(extra)) fd.append(k, String(v));
  fd.append('document', file);
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` },
    body: fd,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.file) throw new Error(data?.error || data?.message || 'Upload failed');
  return data.file;
}

// A private file as an object URL (for a thumbnail), fetched with the user's login. The caller revokes it.
export async function fetchDsaFileUrl(fileId: number | string): Promise<string> {
  const base = import.meta.env.VITE_API_URL || '/api';
  const res = await fetch(`${base}/dsa-applications/files/${fileId}`, { headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` } });
  if (!res.ok) throw new Error('Could not load the photo');
  return URL.createObjectURL(await res.blob());
}

// The applicant removes an office photo they uploaded.
export async function deleteDsaFile(fileId: number | string): Promise<void> {
  const base = import.meta.env.VITE_API_URL || '/api';
  const res = await fetch(`${base}/dsa-applications/me/files/${fileId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` } });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.error || 'Could not remove the photo');
  }
}

// Opens the agreement PDF (preview or signed) in a new tab
// The agreement PDF as a blob: URL, for showing it inside the page (no pop-up, so no pop-up blocker).
// The signed copy when there is one (fileId), otherwise a fresh preview.
export async function fetchAgreementPdfUrl(appId?: number | string, fileId?: number | string): Promise<string> {
  const base = import.meta.env.VITE_API_URL || '/api';
  const url = fileId
    ? `${base}/dsa-applications/files/${fileId}`
    : appId && appId !== 'me'
    ? `${base}/dsa-applications/${appId}/agreement/preview`
    : `${base}/dsa-applications/me/agreement/preview`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` } });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Could not open the agreement' }));
    throw new Error(err.error || err.message || 'Could not open the agreement');
  }
  // Typed as PDF so the browser's PDF viewer shows it even if the server sent another type.
  return URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: 'application/pdf' }));
}

export async function openAgreementPdf(appId?: number | string, isSigned?: boolean, fileId?: number | string): Promise<void> {
  const base = import.meta.env.VITE_API_URL || '/api';
  const url = fileId
    ? `${base}/dsa-applications/files/${fileId}`
    : appId && appId !== 'me'
    ? `${base}/dsa-applications/${appId}/agreement/preview`
    : `${base}/dsa-applications/me/agreement/preview`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Could not open the agreement' }));
    throw new Error(err.error || err.message || 'Could not open the agreement');
  }
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  window.open(blobUrl, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}

// Downloads the signed agreement PDF directly to device
export async function downloadAgreementPdf(appId?: number | string, fileId?: number | string, filename = 'Finonest_Channel_Partner_Agreement.pdf'): Promise<void> {
  const base = import.meta.env.VITE_API_URL || '/api';
  const url = fileId
    ? `${base}/dsa-applications/files/${fileId}`
    : appId && appId !== 'me'
    ? `${base}/dsa-applications/${appId}/agreement/download`
    : `${base}/dsa-applications/me/agreement/download`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` },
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

