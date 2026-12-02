import type React from 'react';
import { toast } from 'sonner';

export const DEFAULT_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export const DEFAULT_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
];

export const DEFAULT_ALLOWED_EXTENSIONS = [
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
];

export const IMAGE_ONLY_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
];

export const IMAGE_ONLY_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
];

export const IMAGE_ONLY_VALIDATION_OPTIONS: FileValidationOptions = {
  allowedMimeTypes: IMAGE_ONLY_MIME_TYPES,
  allowedExtensions: IMAGE_ONLY_EXTENSIONS,
};

const BLOCKED_EXTENSIONS = new Set([
  '.svg',
  '.html',
  '.htm',
  '.xhtml',
  '.js',
  '.mjs',
  '.cjs',
  '.exe',
  '.bat',
  '.cmd',
  '.sh',
  '.php',
  '.jsp',
  '.asp',
  '.aspx',
]);

export interface FileValidationOptions {
  maxSizeBytes?: number;
  allowedMimeTypes?: string[];
  allowedExtensions?: string[];
}

export function validateUploadFile(
  file: File | null | undefined,
  options: FileValidationOptions = {}
): { valid: boolean; error?: string } {
  if (!file) return { valid: false, error: 'No file selected' };

  const maxSizeBytes = options.maxSizeBytes ?? DEFAULT_MAX_FILE_SIZE_BYTES;
  const allowedMimeTypes = options.allowedMimeTypes ?? DEFAULT_ALLOWED_MIME_TYPES;
  const allowedExtensions = options.allowedExtensions ?? DEFAULT_ALLOWED_EXTENSIONS;

  const lowerName = (file.name || '').toLowerCase();
  const dotIdx = lowerName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : '';

  if (ext && BLOCKED_EXTENSIONS.has(ext)) {
    return { valid: false, error: `Unsupported or unsafe file type (${ext})` };
  }

  if (file.size > maxSizeBytes) {
    const maxMb = Math.round(maxSizeBytes / (1024 * 1024));
    return { valid: false, error: `File size must be less than ${maxMb}MB` };
  }

  const mime = (file.type || '').toLowerCase().trim();
  if (mime) {
    if (!allowedMimeTypes.includes(mime)) {
      return { valid: false, error: 'Only PDF, JPG, PNG, WEBP, and GIF files are allowed' };
    }
  } else if (!ext || !allowedExtensions.includes(ext)) {
    return { valid: false, error: 'Only PDF, JPG, PNG, WEBP, and GIF files are allowed' };
  }

  if (ext && !allowedExtensions.includes(ext)) {
    return { valid: false, error: 'Only PDF, JPG, PNG, WEBP, and GIF files are allowed' };
  }

  return { valid: true };
}

export function pickValidatedFile(
  e: React.ChangeEvent<HTMLInputElement>,
  options: FileValidationOptions = {}
): File | null {
  const file = e.target.files?.[0] || null;
  if (!file) return null;

  const check = validateUploadFile(file, options);
  if (!check.valid) {
    toast.error(check.error || 'Invalid file');
    e.target.value = '';
    return null;
  }
  return file;
}

export function pickValidatedFiles(
  e: React.ChangeEvent<HTMLInputElement>,
  options: FileValidationOptions = {}
): File[] {
  const list = e.target.files ? Array.from(e.target.files) : [];
  if (list.length === 0) return [];

  const accepted: File[] = [];
  let firstError: string | undefined;

  for (const file of list) {
    const check = validateUploadFile(file, options);
    if (check.valid) {
      accepted.push(file);
    } else if (!firstError) {
      firstError = check.error;
    }
  }

  if (firstError) {
    toast.error(firstError);
  }
  if (accepted.length === 0) {
    e.target.value = '';
  }

  return accepted;
}

export async function validateUploadFileMagicBytes(
  file: Blob | File | null | undefined,
  options: FileValidationOptions = {}
): Promise<{ valid: boolean; error?: string }> {
  if (!file) return { valid: false, error: 'No file selected' };

  if (file instanceof File) {
    const basic = validateUploadFile(file, options);
    if (!basic.valid) return basic;
  }

  let bytes: Uint8Array;
  try {
    const headerBuf = await file.slice(0, 12).arrayBuffer();
    bytes = new Uint8Array(headerBuf);
  } catch {
    return { valid: false, error: 'Unable to read file contents' };
  }

  if (bytes.length === 0) {
    return { valid: false, error: 'File is empty' };
  }

  const name = file instanceof File ? (file.name || '').toLowerCase() : '';
  const dotIdx = name.lastIndexOf('.');
  const ext = dotIdx >= 0 ? name.slice(dotIdx) : '';
  const mime = (file.type || '').toLowerCase().trim();

  const isPdf = bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  const isWebp =
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  const isGif =
    bytes.length >= 6 &&
    bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61;

  const expected =
    ext === '.pdf' || mime === 'application/pdf'
      ? isPdf
      : ext === '.jpg' || ext === '.jpeg' || mime === 'image/jpeg' || mime === 'image/jpg'
        ? isJpeg
        : ext === '.png' || mime === 'image/png'
          ? isPng
          : ext === '.webp' || mime === 'image/webp'
            ? isWebp
            : ext === '.gif' || mime === 'image/gif'
              ? isGif
              : false;

  if (!expected) {
    return { valid: false, error: 'File contents do not match the declared file type' };
  }
  return { valid: true };
}
