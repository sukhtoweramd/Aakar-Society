// Screen colour themes (28 Nov 2026). Pure helpers (no database import), so tests can load them.
// The society owner picks one theme in ADMIN -> FLAT SETUP -> COLOUR THEME (society_profile.theme, MT_21).
// A theme changes ONLY what is on the screen: it sets the CSS variables the screens already read (app/globals.css).
// Printed papers (bills, receipts, letters, notices, directories, stamp, PDFs) never read these variables: they keep their own
// navy and gold, exactly as before. Screens never type a brand colour: they use var(--navy), var(--gold), var(--on-navy) ...
// (tests/themes.test.ts fails if a hex colour comes back into a screen).

export type ThemeVars = {
  "--bg": string; "--bg-soft": string; "--surface": string; "--border": string; "--border-strong": string;
  "--ink": string; "--muted": string;
  "--navy": string; "--navy-light": string; "--on-navy": string;
  "--gold": string; "--gold-soft": string; "--gold-hover": string; "--gold-ink": string;
  "--tint": string; "--tint-2": string; "--tint-3": string;
};
export type Theme = { id: string; label: string; vars: ThemeVars };

// Colours that are the same in every theme (text, white cards, the pale highlight boxes). Navy & Gold = exactly the colours the app has always had.
const COMMON = {
  "--surface": "#ffffff", "--ink": "#1a1a18", "--muted": "#7a7568",
  "--on-navy": "#fdfcf5", "--gold-ink": "#8a6d1e",
  "--tint": "#fffdf5", "--tint-2": "#fffbea", "--tint-3": "#fff8d6", "--gold-hover": "#fef3c7",
};

export const DEFAULT_THEME = "navy-gold";

export const THEMES: Theme[] = [
  { id: "navy-gold", label: "Navy & Gold", vars: { ...COMMON, "--bg": "#fdfcf5", "--bg-soft": "#f7f2e4", "--border": "#e8e2d1", "--border-strong": "#d9cfb4",
      "--navy": "#0f1d3d", "--navy-light": "#1b2d5a", "--gold": "#d4af37", "--gold-soft": "#f1e6b8" } },
  { id: "forest-green", label: "Forest Green", vars: { ...COMMON, "--bg": "#f8fbf6", "--bg-soft": "#eaf2e5", "--border": "#d8e4d1", "--border-strong": "#bfd1b5",
      "--navy": "#12392a", "--navy-light": "#1d5139", "--gold": "#d4af37", "--gold-soft": "#efe6b5" } },
  { id: "royal-purple", label: "Royal Purple", vars: { ...COMMON, "--bg": "#fbf9fe", "--bg-soft": "#f1ecf8", "--border": "#e1d8ee", "--border-strong": "#cbbde0",
      "--navy": "#3a1f6b", "--navy-light": "#54318f", "--gold": "#d4af37", "--gold-soft": "#f1e6b8" } },
  { id: "teal", label: "Teal", vars: { ...COMMON, "--bg": "#f6fbfb", "--bg-soft": "#e6f2f2", "--border": "#d1e5e6", "--border-strong": "#b4d3d5",
      "--navy": "#0b4a52", "--navy-light": "#136670", "--gold": "#f0a830", "--gold-soft": "#fbe4b4" } },
  { id: "maroon", label: "Maroon", vars: { ...COMMON, "--bg": "#fdf9f8", "--bg-soft": "#f7ece9", "--border": "#ead9d5", "--border-strong": "#d9bfb8",
      "--navy": "#5a1424", "--navy-light": "#7a1f35", "--gold": "#d4af37", "--gold-soft": "#f1e6b8" } },
];

export const THEME_IDS = THEMES.map((t) => t.id);

/** A known theme id, else the default (an empty, missing or unknown value never breaks a screen). */
export function safeTheme(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  return THEME_IDS.includes(s) ? s : DEFAULT_THEME;
}

export const themeOf = (id: unknown): Theme => THEMES.find((t) => t.id === safeTheme(id)) || THEMES[0];

/** The :root block of one theme, for globals.css / tests (declarations only, no braces). */
export const themeDeclarations = (id: unknown): string =>
  Object.entries(themeOf(id).vars).map(([k, v]) => `${k}: ${v};`).join(" ");

/** Puts a theme on the page (browser only; anywhere else it does nothing). Also colours the phone's browser bar. */
export function applyThemeToDocument(id: unknown) {
  if (typeof document === "undefined") return;
  try {
    const t = themeOf(id);
    const root = document.documentElement;
    for (const [k, v] of Object.entries(t.vars)) root.style.setProperty(k, v);
    root.setAttribute("data-theme", t.id);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t.vars["--navy"]);
  } catch { /* a page without a document: nothing to colour */ }
}

// ---- contrast (for the tests and for a future custom-colour screen) ----
const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
export function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
