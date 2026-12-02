import { describe, it, expect } from 'vitest';
import {
  validateUploadFile,
  validateUploadFileMagicBytes,
  IMAGE_ONLY_VALIDATION_OPTIONS,
} from './fileValidation';

describe('fileValidation', () => {
  it('accepts valid PDF and image files and blocks SVG/HTML/executables', () => {
    const pdf = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'rc.pdf', {
      type: 'application/pdf',
    });
    const svg = new File(['<svg></svg>'], 'xss.svg', { type: 'image/svg+xml' });
    const spoofedHtml = new File(['<html></html>'], 'evil.html', { type: 'image/jpeg' });

    expect(validateUploadFile(pdf).valid).toBe(true);
    expect(validateUploadFile(svg).valid).toBe(false);
    expect(validateUploadFile(spoofedHtml).valid).toBe(false);
    expect(validateUploadFile(pdf, IMAGE_ONLY_VALIDATION_OPTIONS).valid).toBe(false);
  });

  it('verifies magic-byte signatures for binary uploads', async () => {
    const validPdf = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], 'doc.pdf', {
      type: 'application/pdf',
    });
    const validJpeg = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'photo.jpg', {
      type: 'image/jpeg',
    });
    const fakePdf = new File(['<script>alert(1)</script>'], 'fake.pdf', {
      type: 'application/pdf',
    });

    expect((await validateUploadFileMagicBytes(validPdf)).valid).toBe(true);
    expect((await validateUploadFileMagicBytes(validJpeg)).valid).toBe(true);
    expect((await validateUploadFileMagicBytes(fakePdf)).valid).toBe(false);
  });
});
