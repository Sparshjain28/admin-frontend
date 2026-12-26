// Design tokens for the mobile home redesign (same values as Flutter
// Finonest-connect-2 `lib/core/theme/ds_tokens.dart`). Kept in one place so the
// mobile-home pieces never carry one-off colours.
export const ds = {
  band: "#E2ECF8",
  page: "#F4F7FB",
  surface: "#FFFFFF",
  ink: "#0B1E36",
  slate: "#64748B",
  slateDark: "#475569",
  teal: "#2CC0D8",
  tealLight: "#7FD6E6",
  tealDark: "#0E7490",
  inkBorder: "#BAE6FD",
  line: "#E2E8F0",
  asphalt: "#334155",
  asphaltDark: "#1E293B",
  asphaltLine: "#475569",
  gold: "#F0B442",
  avatar: "#F38560",
  avatarRing: "#F26A2E",
} as const;

// Plus Jakarta Sans has no ₹ glyph, so Inter fills it in.
export const dsFont = "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif";

// "PICK A RIDE TO FINANCE" style section titles.
export const sectionTitleStyle = {
  fontFamily: dsFont,
  fontSize: "20.8px",
  fontWeight: 800,
  letterSpacing: "0.1px",
  color: ds.ink,
  lineHeight: 1.2,
} as const;

export const formatInr = (n: number) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatInrCompact = (n: number) =>
  new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 2 }).format(n);
