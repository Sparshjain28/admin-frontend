import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { API_URL, authAPI, getAuthHeaders } from '@/lib/api';

const API_BASE = API_URL;

interface KycDocUploadFieldProps {
  label: string;
  hint?: string;
  filePath: string;
  onUploaded: (path: string) => void;
  signup?: { kind: 'pan' | 'aadhaar'; proof: string; onProofExpired: () => void };
}

export function KycDocUploadField({ label, hint, filePath, onUploaded, signup }: KycDocUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const signupRequest = useRef<AbortController | null>(null);

  useEffect(() => () => signupRequest.current?.abort(), []);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const okType = ['image/jpeg', 'image/png'].includes(file.type);
    if (!okType) {
      toast.error('Please upload a JPG or PNG image');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('File size must be under 5 MB');
      return;
    }

    if (signup && !signup.proof) {
      toast.error('Please verify your mobile number again.');
      signup.onProofExpired();
      return;
    }
    const controller = signup ? new AbortController() : null;
    signupRequest.current?.abort();
    signupRequest.current = controller;
    setUploading(true);
    try {
      if (signup && controller) {
        const { upload_id } = await authAPI.uploadSignupKycPhoto(signup.kind, signup.proof, file, controller.signal);
        if (!upload_id) throw new Error('Upload failed');
        if (!controller.signal.aborted) onUploaded(upload_id);
        return;
      }
      const formData = new FormData();
      formData.append('photo', file);
      const res = await fetch(`${API_BASE}/auth/upload-photo`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.photo_path) {
        throw new Error(data?.error || 'Upload failed');
      }
      onUploaded(data.photo_path);
    } catch (err: any) {
      if (controller?.signal.aborted) return;
      toast.error(err?.message || 'Could not upload document. Please try again.');
      if (err?.code === 'SIGNUP_KYC_PROOF_REQUIRED') signup?.onProofExpired();
    } finally {
      if (!controller?.signal.aborted) setUploading(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-800">{label}</p>
          {hint && <p className="text-[10px] text-slate-500 mt-0.5">{hint}</p>}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,image/jpeg,image/png"
          onChange={handleFile}
          className="hidden"
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-[#7D9BFF] bg-white px-3 py-1.5 text-[11px] font-bold text-[#4F6AF5] hover:bg-blue-50 disabled:opacity-50"
        >
          {uploading ? (
            <>
              <Loader2 size={13} className="animate-spin" />
              Uploading…
            </>
          ) : filePath ? (
            <>
              <CheckCircle2 size={13} className="text-green-600" />
              Uploaded (Change)
            </>
          ) : (
            <>
              <Upload size={13} />
              Upload Photo
            </>
          )}
        </button>
      </div>
    </div>
  );
}
