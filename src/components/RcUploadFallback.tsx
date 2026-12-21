import React, { useState } from 'react';
import { AlertTriangle, Loader2, PencilLine, ScanLine, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { API_URL, getAuthHeaders } from '@/lib/api';

// Shown on the Offline Disbursement form when the RC API lookup fails: the user uploads the RC
// (front and/or back) and whatever the OCR can read is filled in; everything else is typed manually.
// Uses the existing POST /link-loan/rc-extract-ocr endpoint (same one Add Lead uses).

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export type RcOcrDetails = Record<string, unknown>;

export interface RcOcrResult {
  details: RcOcrDetails;
  readRegistrationNumber: string | null;
  numberMismatch: boolean;
}

interface Props {
  rcNumber: string;
  onExtracted: (result: RcOcrResult) => void;
  onManual: () => void;
  onClose: () => void;
}

const fileProblem = (file: File) => {
  if (!ALLOWED_TYPES.includes(file.type)) return 'Only JPG, PNG, WEBP or PDF files are allowed.';
  if (file.size > MAX_FILE_BYTES) return 'File must be 10 MB or smaller.';
  return null;
};

function FilePick({ label, file, onPick }: { label: string; file: File | null; onPick: (f: File | null) => void }) {
  return (
    <label className="flex-1 min-w-[180px] cursor-pointer rounded-lg border border-dashed border-amber-300 bg-white dark:bg-gray-900 px-3 py-2 text-xs hover:border-amber-500">
      <span className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">{label}</span>
      <span className="flex items-center gap-2 text-gray-500 truncate">
        <Upload size={14} className="shrink-0" />
        {file ? file.name : 'Choose photo or PDF'}
      </span>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0] || null;
          e.target.value = '';
          if (picked) {
            const problem = fileProblem(picked);
            if (problem) { toast.error(problem); return; }
          }
          onPick(picked);
        }}
      />
    </label>
  );
}

export default function RcUploadFallback({ rcNumber, onExtracted, onManual, onClose }: Props) {
  const [front, setFront] = useState<File | null>(null);
  const [back, setBack] = useState<File | null>(null);
  const [extracting, setExtracting] = useState(false);

  const extract = async () => {
    const files = [front, back].filter((f): f is File => !!f);
    if (files.length === 0) return toast.error('Upload the RC front and/or back first.');
    if (!rcNumber.trim()) return toast.error('Enter the RC Number first.');

    const body = new FormData();
    body.append('rc_number', rcNumber.trim().toUpperCase());
    files.forEach((f) => body.append('documents', f));

    setExtracting(true);
    try {
      // No Content-Type header: the browser sets the multipart boundary itself.
      const res = await fetch(`${API_URL}/link-loan/rc-extract-ocr`, { method: 'POST', headers: getAuthHeaders(), body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.rcData) {
        toast.error(json?.error || 'Could not read the RC. Please fill the details manually.');
        return;
      }
      const rc = json.rcData;
      onExtracted({
        details: rc.full_rc_data || {},
        readRegistrationNumber: rc.extracted_registration_number || null,
        numberMismatch: !!rc.vehicle_number_mismatch,
      });
    } catch {
      toast.error('Could not reach the RC reader. Please fill the details manually.');
    } finally {
      setExtracting(false);
    }
  };

  return (
    <div className="col-span-full rounded-xl border border-amber-200 bg-amber-50/70 dark:bg-amber-900/10 dark:border-amber-800 p-3 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <AlertTriangle size={16} className="text-amber-600 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-bold text-gray-800 dark:text-gray-100">RC details not found from the API</p>
            <p className="text-xs text-gray-600 dark:text-gray-400">
              Upload the RC to fill whatever can be read from it, then fill the rest manually. Or enter everything manually.
            </p>
          </div>
        </div>
        <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close">
          <X size={16} />
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <FilePick label="RC Front" file={front} onPick={setFront} />
        <FilePick label="RC Back (optional)" file={back} onPick={setBack} />
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={extract}
          disabled={extracting || (!front && !back)}
          className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[13px] font-bold flex items-center gap-2 disabled:opacity-50"
        >
          {extracting ? <Loader2 size={16} className="animate-spin" /> : <ScanLine size={16} />}
          {extracting ? 'Reading RC...' : 'Fill from RC'}
        </button>
        <button
          type="button"
          onClick={onManual}
          disabled={extracting}
          className="px-4 py-2 rounded-lg border border-gray-300 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-[13px] font-bold flex items-center gap-2 hover:bg-gray-50"
        >
          <PencilLine size={16} />
          Fill Manually
        </button>
      </div>
    </div>
  );
}
