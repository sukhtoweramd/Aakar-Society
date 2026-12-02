// Public consent pages (LG_06 PR 2): nothing private is kept or passed on, and they use no login.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanWord, wordFromPath } from "../lib/societyWord";

const read = (f: string) => readFileSync(f, "utf8");

test("/consent is never a society word", () => {
  assert.equal(cleanWord("consent"), null);
  assert.equal(wordFromPath("/consent/abc"), null);
});
test("consent pages are not cached, not indexed, send no referrer", () => {
  const c = read("next.config.js");
  assert.match(c, /\/consent\/:path\*/);
  assert.match(c, /no-store/); assert.match(c, /noindex/); assert.match(c, /no-referrer/);
  for (const f of ["app/consent/[secret]/page.tsx", "app/consent/withdraw/[secret]/page.tsx"]) assert.match(read(f), /robots/);
});
test("the public pages use the public client only (no session, no server key)", () => {
  const files = ["app/consent/[secret]/ConsentAnswer.tsx", "app/consent/withdraw/[secret]/WithdrawConsent.tsx", "lib/consentClient.ts"];
  for (const f of files) { const t = read(f); assert.ok(!/SECRET_KEY|SERVICE_ROLE|getAdminClient/.test(t), f); }
  assert.match(read("lib/consentClient.ts"), /persistSession: false/);
  for (const f of files.slice(0, 2)) assert.ok(!/from "@\/lib\/supabaseClient"/.test(read(f)), f);
});
test("the link text never says what is asked", () => {
  assert.ok(!/whatsapp[^\n]*mobile/i.test(read("lib/consentRules.ts").split("askMessage")[1].split("}")[0]));
});
