// Screen styles (26 Dec 2026). A STYLE is the shape of the screens (corners, shadows); a COLOUR THEME (lib/themes.ts) is the palette.
// The two are separate choices. The society owner picks the style in ADMIN -> FLAT SETUP -> STYLE (society_profile.ui_style, MT_23).
// Pure helpers (no database import), so tests can load them. A style changes ONLY how a screen looks: it never changes what is saved or shown.
// Printed papers (bills, receipts, letters, notices, directories, stamp, PDFs) never read the style. Classic = the look the app has always had.

export type StyleDef = { id: string; label: string; note: string };

export const DEFAULT_STYLE = "classic";

export const STYLES: StyleDef[] = [
  { id: "classic", label: "Classic", note: "Square corners and thin lines: the look the app has always had." },
  { id: "soft", label: "Soft", note: "Rounded, raised cards and tiles on a softly tinted background. Same screens, same words." },
  { id: "glass", label: "Glass", note: "Frosted glass over a deep colour background, with a glass left menu on computers. Same screens, same words. Needs MT_24 in the database." },
];

export const STYLE_IDS = STYLES.map((s) => s.id);

/** A known style id, else Classic (an empty, missing or unknown value never breaks a screen). */
export function safeStyle(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  return STYLE_IDS.includes(s) ? s : DEFAULT_STYLE;
}

/** Puts a style on the page as data-style on <html> (browser only; anywhere else it does nothing). Classic removes the marker. */
export function applyStyleToDocument(id: unknown) {
  if (typeof document === "undefined") return;
  try {
    const s = safeStyle(id);
    const root = document.documentElement;
    if (s === DEFAULT_STYLE) root.removeAttribute("data-style"); else root.setAttribute("data-style", s);
  } catch { /* a page without a document: nothing to style */ }
}
