import type { RcBadgeTone } from '../../types/rcLedger';

/** Formats a numeric amount as ₹X,XX,XXX.XX (or ₹X,XX,XXX.XX wrapped in parentheses if locked). */
export function formatInrExact(amount: number | string | null | undefined): string {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '₹0.00';
  const sign = num < 0 ? '-' : '';
  return `${sign}₹${Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Formats a date string into `30 Oct 2026`. */
export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/** Formats a date string into `05 Nov`. */
export function formatDayMonth(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
  });
}

/** Formats a timestamp into `05 Nov 11:25`. */
export function formatDayMonthTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dm = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  const tm = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${dm} ${tm}`;
}

/** Formats an ISO SLA deadline into `HH:mm`. */
export function formatTime24(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
}

const BADGE_CLASSES: Record<RcBadgeTone, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  sky: 'bg-sky-50 text-sky-700 border-sky-200',
  teal: 'bg-teal-50 text-teal-700 border-teal-200',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-300',
};

export function getToneBadgeClasses(tone: RcBadgeTone): string {
  return BADGE_CLASSES[tone] || BADGE_CLASSES.slate;
}

export function formatShortRole(role?: string | null): string {
  const r = String(role || '').toLowerCase();
  if (r === 'sales_manager' || r === 'senior_manager') return 'SM';
  if (r === 'branch_manager' || r === 'bm') return 'BM';
  if (r === 'team_leader' || r === 'tl') return 'TL';
  if (r === 'dsa') return 'DSA';
  if (r.includes('account')) return 'Accountant';
  if (r.includes('admin')) return 'Admin';
  if (r === 'executive') return 'Executive';
  return role ? String(role).toUpperCase() : '';
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 1; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function computeNameMatchScore(expectedName?: string | null, holderName?: string | null): number | null {
  if (!expectedName || !holderName) return null;
  const normalize = (str: string) =>
    str
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, ' ')
      .replace(/\b(LTD|LIMITED|PVT|PRIVATE|MR|MRS|MS|SHRI|SMT|M\/S)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const a = normalize(expectedName);
  const b = normalize(holderName);
  if (!a || !b) return null;
  if (a === b) return 100;
  const maxLen = Math.max(a.length, b.length);
  const charSim = maxLen > 0 ? ((maxLen - levenshtein(a, b)) / maxLen) * 100 : 0;
  const setA = new Set(a.split(' ').filter(Boolean));
  const setB = new Set(b.split(' ').filter(Boolean));
  let inter = 0;
  setA.forEach((t) => {
    if (setB.has(t)) inter++;
  });
  const unionSize = new Set([...setA, ...setB]).size;
  const tokenSim = unionSize > 0 ? (inter / unionSize) * 100 : 0;
  return Math.round(Math.max(charSim, tokenSim));
}

/** Replaces an uploaded image's extension with `.jpg` after JPEG canvas re-encoding. */
export function buildCompressedJpegFileName(originalName: string): string {
  const trimmed = String(originalName || '').trim() || 'upload';
  const dotIdx = trimmed.lastIndexOf('.');
  const baseName = dotIdx > 0 ? trimmed.slice(0, dotIdx) : trimmed;
  return `${baseName}.jpg`;
}

/** Compresses oversized raster images before upload while leaving PDFs/docs untouched. */
export async function compressImageIfNeeded(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= 350 * 1024) {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(
            new File([blob], buildCompressedJpegFileName(file.name), {
              type: 'image/jpeg',
              lastModified: Date.now(),
            })
          );
        },
        'image/jpeg',
        0.8
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

/** Normalizes any API date string to YYYY-MM-DD for HTML date inputs. */
export function toIsoDateInput(value?: string | null): string {
  if (!value) return '';
  const trimmed = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** Normalized API base URL without trailing slashes. */
export function getApiBase(): string {
  return (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
}

/** Sanitizes free-form rupee input to at most 2 decimal places; returns null if invalid. */
export function parseMoneyDraft(raw: string): string | null {
  const cleaned = raw.replace(/[^\d.]/g, '');
  return /^\d*(\.\d{0,2})?$/.test(cleaned) ? cleaned : null;
}

