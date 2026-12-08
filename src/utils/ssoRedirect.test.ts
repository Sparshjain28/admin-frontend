import { describe, it, expect } from 'vitest';
import { safeSsoRedirect } from './ssoRedirect';

describe('M-07 safeSsoRedirect', () => {
  const origin = 'https://admin.finonest.com';

  it('blocks tab/newline/backslash open-redirect bypasses', () => {
    expect(safeSsoRedirect('/\t/evil.com', origin)).toBe('/');
    expect(safeSsoRedirect('/%09/evil.com', origin)).toBe('/');
    expect(safeSsoRedirect('/\r\n/evil.com', origin)).toBe('/');
    expect(safeSsoRedirect('/\\evil.com', origin)).toBe('/');
    expect(safeSsoRedirect('//evil.com', origin)).toBe('/');
    expect(safeSsoRedirect('/javascript:alert(1)', origin)).toBe('/');
    expect(safeSsoRedirect('https://evil.com/path', origin)).toBe('/');
  });

  it('allows valid same-origin relative routes', () => {
    expect(safeSsoRedirect('/loans?id=123#top', origin)).toBe('/loans?id=123#top');
    expect(safeSsoRedirect('/dashboard', origin)).toBe('/dashboard');
  });
});
