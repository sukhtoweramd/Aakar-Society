// Colour themes (28 Nov 2026): the five themes, the database rule, the default = the colours the app always had,
// readable text in every theme, and no brand colour typed into a screen (printed papers keep their own colours).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_THEME, THEMES, THEME_IDS, contrast, safeTheme, themeDeclarations, themeOf } from "../lib/themes";
import { profileFromRow, readCachedProfile, writeCachedProfile } from "../lib/societySetup";

const root = join(__dirname, "..");
const read = (f: string) => readFileSync(join(root, f), "utf8");
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(join(root, dir))) {
    const rel = `${dir}/${n}`;
    if (n === "node_modules" || n === ".next") continue;
    if (statSync(join(root, rel)).isDirectory()) walk(rel, out); else out.push(rel);
  }
  return out;
}

test("five themes, each with every colour, ids unique", () => {
  assert.equal(THEMES.length, 5);
  assert.equal(new Set(THEME_IDS).size, 5);
  assert.equal(THEME_IDS[0], DEFAULT_THEME);
  const keys = Object.keys(THEMES[0].vars).sort();
  for (const t of THEMES) {
    assert.deepEqual(Object.keys(t.vars).sort(), keys, t.id);
    for (const v of Object.values(t.vars)) assert.match(v, /^#[0-9a-f]{6}$/i, t.id);
  }
});

test("an empty, missing or unknown theme is Navy & Gold", () => {
  for (const v of [null, undefined, "", "  ", "hot-pink", 42, {}]) assert.equal(safeTheme(v), "navy-gold");
  assert.equal(safeTheme(" teal "), "teal");
  assert.equal(themeOf("nope").id, "navy-gold");
});

test("MT_21 allows exactly the themes the app has", () => {
  const sql = read("multitenant/MT_21_THEME.sql");
  const m = sql.match(/theme in \(([^)]*)\)/);
  assert.ok(m, "check list not found in MT_21");
  const ids = Array.from(m![1].matchAll(/'([a-z-]+)'/g), (x) => x[1]);
  assert.deepEqual(ids, THEME_IDS);
  assert.ok(read("multitenant/MT_21_UNDO.sql").includes("drop column if exists theme"));
  assert.ok(read("multitenant/MT_21_TEST.sql").includes("overall"));
});

test("the default theme is exactly the :root colours in globals.css (nothing changes for a society that picks nothing)", () => {
  const css = read("app/globals.css");
  const root_ = css.match(/:root\s*\{([\s\S]*?)\}/);
  assert.ok(root_);
  const def = themeOf(DEFAULT_THEME).vars as Record<string, string>;
  for (const [k, v] of Object.entries(def)) {
    const m: RegExpMatchArray | null = root_![1].match(new RegExp(`${k}:\\s*(#[0-9a-fA-F]{3,6})`));
    assert.ok(m, `${k} missing in globals.css`);
    const full = (h: string) => (h.length === 4 ? "#" + h.slice(1).split("").map((c) => c + c).join("") : h).toLowerCase();
    assert.equal(full(m![1]), v.toLowerCase(), k);
  }
  assert.match(themeDeclarations("teal"), /--navy: #0b4a52;/);
});

test("text stays readable in every theme", () => {
  for (const t of THEMES) {
    const v = t.vars;
    assert.ok(contrast(v["--on-navy"], v["--navy"]) >= 7, `${t.id}: cream text on the dark colour`);
    assert.ok(contrast(v["--gold"], v["--navy"]) >= 4.5, `${t.id}: accent on the dark colour`);
    assert.ok(contrast(v["--on-navy"], v["--navy-light"]) >= 4.5, `${t.id}: cream text on the lighter dark colour`);
    assert.ok(contrast(v["--ink"], v["--bg"]) >= 12, `${t.id}: text on the page`);
    assert.ok(contrast(v["--ink"], v["--bg-soft"]) >= 10, `${t.id}: text on the soft page`);
    assert.ok(contrast(v["--navy"], v["--bg"]) >= 7, `${t.id}: dark colour as text on the page`);
    assert.ok(contrast(v["--muted"], v["--bg"]) >= 4, `${t.id}: grey text on the page`);
    assert.ok(contrast(v["--gold-ink"], v["--tint-3"]) >= 4, `${t.id}: dark gold text on the highlight`);
  }
});

test("the theme travels with the society profile and is cached for the login screen", () => {
  const row = { name: "Test Park", full_name: "TEST PARK HOUSING SOCIETY", theme: "maroon" };
  assert.equal(profileFromRow(row).theme, "maroon");
  assert.equal(profileFromRow({ ...row, theme: "junk" }).theme, "navy-gold");
  assert.equal(profileFromRow({ ...row, theme: null }).theme, "navy-gold");
  assert.equal(profileFromRow(null).theme, "navy-gold");
  const mem: Record<string, string> = {};
  const store = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } };
  writeCachedProfile(store, profileFromRow(row), "test-park");
  assert.equal(readCachedProfile(store, "test-park")?.theme, "maroon");
});

// No brand colour typed into a screen: use var(--navy) / var(--gold) / var(--on-navy) / var(--tint) ... (print windows are plain CSS text and keep their own colours).
test("screens do not type hex colours into class names", () => {
  const allowed: Record<string, string[]> = {
    "app/ledger/TestDataPanel.tsx": ["#fff8f0"],          // warning box of GO LIVE, not a brand colour
    "app/ledger/billing/BillingTab.tsx": ["#128c48"],     // WhatsApp green
  };
  const bad: string[] = [];
  for (const f of walk("app").filter((x) => x.endsWith(".tsx"))) {
    if (f.startsWith("app/platform/") || f.endsWith("route.tsx")) continue;   // product owner page and generated icons have their own colours
    for (const m of Array.from(read(f).matchAll(/(?:bg|text|border|ring|from|to|fill|stroke|shadow|divide|outline|decoration)-\[(#[0-9a-fA-F]{3,8})\]/g))) {
      if (!(allowed[f] || []).includes(m[1].toLowerCase())) bad.push(`${f}: ${m[0]}`);
    }
  }
  assert.deepEqual(bad, []);
});

// Printed papers are their own pages: they define their own colours (:root{--navy:...}) inside the print window, so a theme on the screen never reaches them.
test("printed papers keep their own colours", () => {
  assert.match(read("lib/billing.ts"), /:root\{--navy:#0f1d3d;/);
  for (const f of ["lib/stampDesign.ts"]) assert.ok(!/applyTheme|themeOf|lib\/themes/.test(read(f)), `${f} reads the theme`);
  for (const f of walk("lib").filter((x) => x.endsWith(".ts") && x !== "lib/themes.ts" && x !== "lib/societySetup.ts")) {
    assert.ok(!/from "\.\/themes"/.test(read(f)), `${f} imports the theme`);
  }
});
