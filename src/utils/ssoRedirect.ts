export function safeSsoRedirect(raw: string | null, origin = window.location.origin): string {
  const value = raw?.trim();
  if (!value?.startsWith("/") || /^[/\\]{2}/.test(value)) return "/";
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
