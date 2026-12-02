import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { validateBuildApiUrl } from '../../vite.config';

describe('FE-006 build-time API URL & strict CSP configuration', () => {
  it('allows https and relative /api URLs and rejects cleartext external http URLs', () => {
    expect(() => validateBuildApiUrl('https://staging-api.finonest.org/api', 'VITE_API_URL')).not.toThrow();
    expect(() => validateBuildApiUrl('/api', 'VITE_API_URL')).not.toThrow();
    expect(() => validateBuildApiUrl('', 'VITE_API_URL')).not.toThrow();
    expect(() =>
      validateBuildApiUrl('', 'VITE_API_URL', { allowLocalhostHttp: false, requireNonEmpty: true })
    ).toThrow(/Missing VITE_API_URL/);

    expect(() => validateBuildApiUrl('http://staging-api.finonest.org/api', 'VITE_API_URL')).toThrow(
      /Insecure VITE_API_URL/
    );
    expect(() =>
      validateBuildApiUrl('http://localhost:5000/api', 'VITE_API_URL', { allowLocalhostHttp: false })
    ).toThrow(/Insecure VITE_API_URL/);
    expect(() => validateBuildApiUrl('not-a-url', 'VITE_API_URL')).toThrow(/Invalid VITE_API_URL/);
  });

  it('keeps index.html free of inline scripts and removes unsafe-inline from nginx script-src', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
    const scriptTags = [...html.matchAll(/<script\b([^>]*)>/gi)];
    expect(scriptTags.length).toBeGreaterThan(0);
    for (const [, attrs] of scriptTags) {
      expect(/\bsrc\s*=/.test(attrs)).toBe(true);
    }

    const nginx = fs.readFileSync(path.resolve(__dirname, '../../nginx.conf'), 'utf8');
    const scriptSrcMatch = nginx.match(/script-src\s+([^;]+);/);
    expect(scriptSrcMatch).not.toBeNull();
    expect(scriptSrcMatch![1]).not.toContain("'unsafe-inline'");
    expect(scriptSrcMatch![1]).toContain("'wasm-unsafe-eval'");
    expect(nginx).toMatch(/client_max_body_size\s+15M;/);
    expect(nginx).toMatch(/location\s+\/api\/loan-drafts\s*\{[\s\S]*client_max_body_size\s+50M;/);
  });
});
