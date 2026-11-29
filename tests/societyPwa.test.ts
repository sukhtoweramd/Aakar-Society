import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { authStorageKey, wrongAddressRedirect } from "../lib/societyWord";
import { ICON_SIZES, fallbackSociety, iconLetter, iconPlan, isIconSize, ownFilesWord, pwaWord, shortNameOf, societyManifest } from "../lib/societyPwa";

const read = (f: string) => readFileSync(f, "utf8");

test("home-screen label: the society name, short enough", () => {
  assert.equal(shortNameOf("Test Park"), "Test Park");
  assert.equal(shortNameOf("Green View Residency Apartments"), "Green View");
  assert.equal(shortNameOf("Supercalifragilistic"), "Supercalifra");
  assert.equal(shortNameOf("   "), "Society"); assert.equal(shortNameOf(null), "Society");
});

test("icon letter: Latin or digit only (the icon font has no Indian scripts)", () => {
  assert.equal(iconLetter("test park"), "T"); assert.equal(iconLetter("9 Elms"), "9");
  assert.equal(iconLetter("આકાર Aakar"), "A"); assert.equal(iconLetter("आकार"), "S"); assert.equal(iconLetter(""), "S");
});

test("manifest: own name, address, scope and icons; start page inside the scope", () => {
  const m = societyManifest({ slug: "test-park", name: "Test Park" });
  assert.equal(m.name, "Test Park"); assert.equal(m.short_name, "Test Park");
  assert.equal(m.start_url, "/test-park"); assert.equal(m.scope, "/test-park"); assert.equal(m.id, "/test-park");
  assert.ok(m.start_url.startsWith(m.scope));
  assert.deepEqual(m.icons.map((i) => i.purpose), ["any", "any", "maskable"]);
  for (const i of m.icons) assert.match(i.src, /^\/api\/society-icon\/test-park\/(192|512|maskable-512)$/);
  assert.doesNotMatch(JSON.stringify(m), /aakar/i);
});

test("the first society and reserved words keep the static files", () => {
  assert.equal(ownFilesWord("aakar"), null); assert.equal(ownFilesWord("api"), null); assert.equal(ownFilesWord("platform"), null);
  assert.equal(ownFilesWord("Test-Park"), "test-park"); assert.equal(ownFilesWord("x"), null);
  assert.ok(isIconSize("180") && isIconSize("maskable-512") && !isIconSize("64"));
  assert.equal(ICON_SIZES.length, 4);
});

test("a maskable icon keeps a safe margin", () => {
  assert.ok(iconPlan("maskable-512").inner < iconPlan("512").inner);
  assert.equal(iconPlan("512").px, 512); assert.equal(iconPlan("180").px, 180);
});

test("routes read public facts only: publishable key, no server key, no society data", () => {
  for (const f of ["app/api/society-manifest/[word]/route.ts", "app/api/society-icon/[word]/[size]/route.tsx", "lib/societyPublicServer.ts", "lib/iconLogo.ts", "app/[society]/layout.tsx"]) {
    assert.doesNotMatch(read(f), /getAdminClient|SECRET_KEY|SERVICE_ROLE|auth\.admin/, f);
  }
  assert.match(read("lib/societyPublicServer.ts"), /rpc\("society_public"/);
  assert.match(read("lib/societyPublicServer.ts"), /first\.failed \? once\(word\)/);   // one retry
  assert.doesNotMatch(read("lib/societyPublicServer.ts"), /\.from\(/);
  assert.match(read("app/api/society-icon/[word]/[size]/route.tsx"), /iconReadyLogo\(safeLogo\(/);   // a logo is checked, and WEBP is converted, before it is drawn
});

test("the first society's static manifest and layout are unchanged", () => {
  const m = JSON.parse(read("public/manifest.webmanifest"));
  assert.equal(m.name, "Aakar Co-op • Sukh Tower"); assert.equal(m.start_url, "/");
  assert.match(read("app/layout.tsx"), /manifest: "\/manifest\.webmanifest"/);
  assert.match(read("app/[society]/layout.tsx"), /if \(!society && !failed\) return \{\};/);   // only "no such society" keeps the default head
});

test("offline page: society name from the saved profile, Aakar only as the first society's fallback", () => {
  const h = read("public/offline.html");
  assert.match(h, /society_profile_v1/); assert.doesNotMatch(h, /<title>[^<]*Aakar/); assert.doesNotMatch(h, /<p>Aakar/);
});

test("a failed lookup never becomes the first society's identity", () => {
  assert.deepEqual(fallbackSociety("sample-gardens"), { slug: "sample-gardens", name: "Sample Gardens", logo: null });
  assert.equal(fallbackSociety("test-park").name, "Test Park");
  assert.doesNotMatch(JSON.stringify(societyManifest(fallbackSociety("sample-gardens"))), /aakar/i);
  for (const f of ["app/api/society-manifest/[word]/route.ts", "app/api/society-icon/[word]/[size]/route.tsx", "app/[society]/layout.tsx"]) {
    const c = read(f);
    assert.match(c, /lookupSociety\(/, f); assert.match(c, /fallbackSociety\(/, f);
    assert.match(c, /!society && !failed/, f);        // only a lookup that WORKED and found nothing falls back to the static files
  }
  assert.match(read("app/api/society-manifest/[word]/route.ts"), /"no-store"/);
  assert.match(read("app/api/society-icon/[word]/[size]/route.tsx"), /"no-store"/);
});

test("/aakar has its own tab title, manifest and icon like every society; the bare address and the Om icons stay (29 Nov 2026)", () => {
  assert.equal(pwaWord("aakar"), "aakar"); assert.equal(pwaWord("sample-gardens"), "sample-gardens");
  assert.equal(pwaWord("api"), null); assert.equal(pwaWord("platform"), null); assert.equal(pwaWord("x"), null);
  const m = societyManifest({ slug: "aakar", name: "Aakar Sukh Tower" });
  assert.equal(m.start_url, "/aakar"); assert.equal(m.scope, "/aakar"); assert.equal(m.id, "/aakar");
  for (const f of ["app/[society]/layout.tsx", "app/api/society-manifest/[word]/route.ts", "app/api/society-icon/[word]/[size]/route.tsx"]) {
    assert.match(read(f), /pwaWord\(raw\)/, f); assert.doesNotMatch(read(f), /ownFilesWord/, f);
  }
  const icon = read("app/api/society-icon/[word]/[size]/route.tsx");
  assert.match(icon, /usesLegacyAddress\(word\) && \(!society \|\| !safeLogo\(society\.logo\)\)/);   // first society without a logo: its static Om icons
  // the bare address keeps the static manifest and head
  assert.match(read("app/layout.tsx"), /manifest: "\/manifest\.webmanifest"/);
  assert.equal(JSON.parse(read("public/manifest.webmanifest")).start_url, "/");
});

test("another society's login page never shows the first society's city and registration number (29 Nov 2026)", () => {
  const src = read("app/ledger/Login.tsx");
  const i = src.indexOf("SOCIETY.city.toUpperCase()");
  assert.ok(i > 0);
  assert.match(src.slice(Math.max(0, i - 260), i), /\{!otherSociety && <>/);   // the strip's city / registration sit behind the "not another society" check
});

test("a member who opens another society's address is shown their own society login screen, not the other society (29 Nov 2026)", () => {
  assert.equal(wrongAddressRedirect("sample-gardens", "aakar"), "/aakar");
  assert.equal(wrongAddressRedirect("aakar", "sample-gardens"), "/sample-gardens");
  assert.equal(wrongAddressRedirect(null, "sample-gardens"), null);   // the bare address has no society of its own: members log in there with their society word
  assert.equal(wrongAddressRedirect("aakar", "aakar"), null);
  assert.equal(wrongAddressRedirect(null, "aakar"), null);                         // bare address and /aakar are both the first society
  assert.equal(wrongAddressRedirect("aakar", null), null);                         // no society (platform owner) or unknown: nothing to do
  assert.equal(wrongAddressRedirect("sample-gardens", "sample-gardens"), null);
  const page = read("app/page.tsx");
  assert.match(page, /wrongAddressRedirect\(wordFromPath/);
  assert.doesNotMatch(page.split("wrongAddressRedirect(wordFromPath")[1].slice(0, 300), /signOut|location\.replace/);   // the other tab keeps its login; this tab does not move
  assert.match(page, /if \(foreignLogin\) return <Login foreignLogin \/>;/);   // the other society's app is never drawn under this address
});

test("each society's address keeps its own login in the browser; the first society keeps the old place (29 Nov 2026)", () => {
  assert.equal(authStorageKey("/sample-gardens"), "sb-society-sample-gardens-auth-token");
  assert.equal(authStorageKey("/sample-gardens/x"), "sb-society-sample-gardens-auth-token");
  assert.equal(authStorageKey("/aakar"), undefined); assert.equal(authStorageKey("/"), undefined);
  assert.equal(authStorageKey("/platform"), undefined); assert.equal(authStorageKey(null), undefined);
  assert.notEqual(authStorageKey("/a-park"), authStorageKey("/b-park"));
  assert.match(read("lib/supabaseClient.ts"), /authStorageKey\(window\.location\.pathname\)/);
  assert.match(read("lib/supabaseClient.ts"), /\{ auth: \{ storageKey \} \}/);
});

test("a saved profile is cached under its own society, never in the first society's slot (29 Nov 2026)", () => {
  const src = read("app/ledger/SetupEditors.tsx");
  assert.doesNotMatch(src, /writeCachedProfile\(window\.localStorage, prof\)/);   // no word = Aakar's slot
  assert.match(src, /writeCachedProfile\(window\.localStorage, prof, slug\)/);
  assert.match(read("app/page.tsx"), /if \(!ms\.error && slug\) writeCachedProfile\(window\.localStorage, prof, slug\)/);
});
