import { describe, it, expect } from 'vitest';
import { buildCompressedJpegFileName } from './rcLedgerFormatters';

describe('buildCompressedJpegFileName', () => {
  it('replaces png and webp extensions with .jpg after JPEG compression', () => {
    expect(buildCompressedJpegFileName('receipt.png')).toBe('receipt.jpg');
    expect(buildCompressedJpegFileName('payment.proof.webp')).toBe('payment.proof.jpg');
    expect(buildCompressedJpegFileName('photo.JPEG')).toBe('photo.jpg');
  });

  it('appends .jpg safely when no standard extension is present', () => {
    expect(buildCompressedJpegFileName('scan')).toBe('scan.jpg');
    expect(buildCompressedJpegFileName('')).toBe('upload.jpg');
  });
});
