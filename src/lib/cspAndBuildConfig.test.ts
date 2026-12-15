import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { enforceStrictProductionBuildConfig, validateBuildApiUrl } from '../../vite.config';

describe('FE-006 build-time API URL & strict CSP configuration', () => {
  it('allows https and relative /api URLs and rejects cleartext external http URLs', () => {
    expect(() => validateBuildApiUrl('https://staging-api.finonest.org/api', 'VITE_API_URL')).not.toThrow();
    expect(() => validateBuildApiUrl('/api', 'VITE_API_URL')).not.toThrow();
    expect(() => validateBuildApiUrl('/api/v1', 'VITE_API_URL')).not.toThrow();
    expect(() => validateBuildApiUrl('//evil.example/api', 'VITE_API_URL')).toThrow(/Invalid VITE_API_URL/);
    expect(() => validateBuildApiUrl('/not-api', 'VITE_API_URL')).toThrow(/Invalid VITE_API_URL/);
    expect(() => validateBuildApiUrl('/api-evil', 'VITE_API_URL')).toThrow(/Invalid VITE_API_URL/);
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

  it('enforces strict HTTPS/relative API URL by default on production builds and sets STRICT_PROD_API_URL in Dockerfile', () => {
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'finonest-fe006-int-'));
    try {
      expect(() =>
        enforceStrictProductionBuildConfig('build', 'production', { VITE_API_URL: '' }, emptyDir)
      ).toThrow(/Missing VITE_API_URL/);
      expect(() =>
        enforceStrictProductionBuildConfig('build', 'production', { VITE_API_URL: 'http://localhost:5000/api' }, emptyDir)
      ).toThrow(/Insecure VITE_API_URL/);
      expect(() =>
        enforceStrictProductionBuildConfig('build', 'production', { VITE_API_URL: 'https://staging-api.finonest.org/api' }, emptyDir)
      ).not.toThrow();
      expect(() =>
        enforceStrictProductionBuildConfig('build', 'production', { VITE_API_URL: '/api' }, emptyDir)
      ).not.toThrow();
      expect(() =>
        enforceStrictProductionBuildConfig('build', 'production', {
          VITE_API_URL: '/api', VITE_WEB_COOKIE_AUTH_ENABLED: 'yes',
        }, emptyDir)
      ).toThrow(/VITE_WEB_COOKIE_AUTH_ENABLED must be true or false/);
      expect(() =>
        enforceStrictProductionBuildConfig('serve', 'development', { VITE_API_URL: 'http://localhost:5000/api' }, emptyDir)
      ).not.toThrow();
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }

    const dockerfile = fs.readFileSync(path.resolve(__dirname, '../../Dockerfile'), 'utf8');
    expect(dockerfile).toMatch(/ENV\s+STRICT_PROD_API_URL=true/);
    expect(dockerfile).toMatch(/ARG VITE_WEB_COOKIE_AUTH_ENABLED=false/);
    expect(dockerfile).toMatch(/ENV VITE_WEB_COOKIE_AUTH_ENABLED=\$\{VITE_WEB_COOKIE_AUTH_ENABLED\}/);
  });
});
