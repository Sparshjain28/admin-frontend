export function safeSsoRedirect(raw: string | null, origin = window.location.origin): string {
  // Strip control whitespace (\t, \r, \n and encoded %09/%0a/%0d) before checking so URL normalization cannot turn /\t/evil.com into //evil.com (M-07)
  const value = raw?.replace(/[\t\r\n]/g, '').replace(/%0[9ad]/gi, '').trim();
  if (!value?.startsWith("/") || /^[/\\]{2}/.test(value) || value.includes("\\") || /^\/[a-z][a-z0-9+.-]*:/i.test(value)) return "/";
  try {
    const route = new URL(value, origin);
    if (route.origin !== origin || route.pathname.startsWith("//") || /^\/sso\/?$/i.test(route.pathname)) return "/";
    return route.pathname + route.search + route.hash;
  } catch {
    return "/";
  }
}

export function replaceSsoLocation(path: string) {
  window.location.replace(path);
}
