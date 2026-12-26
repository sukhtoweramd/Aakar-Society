// Screen styles (26 Dec 2026): Classic is the default and the fallback, Soft is opt-in, the database rule matches the app,
// and Soft CSS only applies under the Soft marker (Classic must never be touched).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_STYLE, STYLES, STYLE_IDS, safeStyle } from "../lib/styles";
import { profileFromRow, readCachedProfile, writeCachedProfile } from "../lib/societySetup";
import { SOCIETY } from "../lib/society";

const root = join(__dirname, "..");
const read = (f: string) => readFileSync(join(root, f), "utf8");

test("classic is the default and every unknown value falls back to it", () => {
  assert.equal(DEFAULT_STYLE, "classic");
  assert.deepEqual(STYLE_IDS, ["classic", "soft", "glass"]);
  for (const v of [null, undefined, "", "  ", "neon", 5, {}]) assert.equal(safeStyle(v), "classic");
  assert.equal(safeStyle("soft"), "soft");
  assert.equal(safeStyle(" soft "), "soft");
  assert.ok(STYLES.every((s) => s.label && s.note));
});

test("the profile carries the style; a row without the column is classic", () => {
  assert.equal(SOCIETY.style, "classic");
  assert.equal(profileFromRow({ name: "X", full_name: "X LTD" } as any).style, "classic");
  assert.equal(profileFromRow({ name: "X", full_name: "X LTD", ui_style: "soft" } as any).style, "soft");
  assert.equal(profileFromRow({ name: "X", full_name: "X LTD", ui_style: "bogus" } as any).style, "classic");
});

test("the device cache keeps the style", () => {
  const mem: Record<string, string> = {};
  const store = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } };
  writeCachedProfile(store, profileFromRow({ name: "X", full_name: "X LTD", ui_style: "soft" } as any), "test-park");
  assert.equal(readCachedProfile(store, "test-park")?.style, "soft");
});

test("MT_23 allows the first two styles (MT_24 adds glass)", () => {
  const m = read("multitenant/MT_23_STYLE.sql").match(/ui_style in \(([^)]*)\)/);
  assert.ok(m, "check list not found in MT_23");
  assert.deepEqual(Array.from(m![1].matchAll(/'([a-z-]+)'/g), (x) => x[1]), ["classic", "soft"]);
  assert.ok(read("multitenant/MT_23_UNDO.sql").includes("drop column if exists ui_style"));
  assert.ok(read("multitenant/MT_23_TEST.sql").includes("overall"));
});

// splits a selector list on commas that are not inside brackets
function splitTop(sel: string): string[] {
  const out: string[] = []; let depth = 0, cur = "";
  for (const ch of sel) {
    if (ch === "(" || ch === "[") depth++; else if (ch === ")" || ch === "]") depth--;
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur); return out;
}

test("every Soft rule in globals.css sits under the Soft marker (Classic is untouched)", () => {
  const css = read("app/globals.css");
  const soft = css.slice(css.indexOf("/* Soft style"), css.indexOf("/* end of Soft style */")).replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors = Array.from(soft.matchAll(/(^|\})\s*([^{}@/][^{}]*)\{/g), (m) => m[2].trim()).filter(Boolean);
  assert.ok(selectors.length > 10);
  for (const sel of selectors.filter((x) => x !== "@media print")) assert.ok(splitTop(sel).every((p) => p.trim().startsWith('html[data-style="soft"]')), `not under the Soft marker: ${sel}`);
});

test("MT_24 allows exactly the styles the app has (classic, soft, glass)", () => {
  const m = read("multitenant/MT_24_STYLE_GLASS.sql").match(/ui_style in \(([^)]*)\)/);
  assert.ok(m, "check list not found in MT_24");
  assert.deepEqual(Array.from(m![1].matchAll(/'([a-z-]+)'/g), (x) => x[1]), STYLE_IDS);
  assert.ok(read("multitenant/MT_24_UNDO.sql").includes("'classic', 'soft'"));
  assert.ok(read("multitenant/MT_24_TEST.sql").includes("overall"));
});

test("every Glass rule in globals.css sits under the Glass marker (Classic and Soft are untouched)", () => {
  const css = read("app/globals.css");
  const a = css.indexOf("/* Glass style"), b = css.indexOf("/* end of Glass style */");
  assert.ok(a > 0 && b > a, "Glass block not found");
  const glass = css.slice(a, b).replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors = Array.from(glass.matchAll(/(^|\})\s*([^{}@/][^{}]*)\{/g), (m) => m[2].trim()).filter(Boolean);
  assert.ok(selectors.length > 10);
  // the @supports wrapper only opens a block; its rules inside are checked like the others
  const inner = glass.replace(/@supports[^{]*\{/, "").replace(/\}\s*\}/g, "}");
  const sels = Array.from(inner.matchAll(/(^|\})\s*([^{}@/][^{}]*)\{/g), (m) => m[2].trim()).filter(Boolean);
  assert.ok(sels.length >= selectors.length - 1);
  for (const sel of sels.filter((x) => x !== "@media print")) assert.ok(splitTop(sel).every((p) => p.trim().startsWith('html[data-style="glass"]')), `not under the Glass marker: ${sel}`);
});

test("Glass is chosen like Soft: the database rule and the screen offer it, and a missing script is explained", () => {
  assert.ok(STYLE_IDS.includes("glass"));
  assert.match(read("app/ledger/SetupEditors.tsx"), /MT_24/);
  assert.match(read("app/ledger/DeskNav.tsx"), /glass-nav/);
});
