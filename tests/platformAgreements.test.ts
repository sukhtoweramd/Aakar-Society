// Platform agreements (PR 5, 29 Nov 2026): Society Service Agreement and Data Processing Agreement. Sample data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LEGAL_DOCS, canonicalText } from "../lib/legalDocs";
import { dueOnboardingDocs, onboardingState, pendingOnboarding } from "../lib/onboarding";

const read = (f: string) => readFileSync(f, "utf8");
const doc = (k: string) => LEGAL_DOCS.find((d) => d.key === k)!;
const SVC = "society-service-agreement", DPA = "data-processing-agreement", ONB = "society-onboarding-agreement";

test("the two platform agreements are published for the society owner and due at onboarding, with the onboarding agreement", () => {
  for (const k of [SVC, DPA, ONB]) assert.deepEqual([doc(k).version, doc(k).status, doc(k).requiredAt, doc(k).audience.join()], [1, "published", "onboarding", "society_admin"], k);
});

test("the owner must accept all three before the society counts as onboarded", () => {
  const rows = LEGAL_DOCS.map((d) => ({ doc_key: d.key, version: d.version, title: d.title, status: d.status, required_at: d.requiredAt }));
  const due = dueOnboardingDocs(rows);
  assert.deepEqual(due.map((d) => d.doc_key).sort(), [DPA, ONB, SVC]);
  const one = [{ doc_key: ONB, version: 1, accepted_at: "2026-11-29T10:00:00Z" }];
  assert.equal(pendingOnboarding(due, one).length, 2);
  assert.equal(onboardingState(due, one).state, "pending");
  const all = due.map((d) => ({ doc_key: d.doc_key, version: d.version, accepted_at: "2026-11-29T10:00:00Z" }));
  assert.equal(onboardingState(due, all).state, "accepted");
});

test("the Service Agreement covers what is provided, the Society's duties, how records are treated, availability, charges, ending and law", () => {
  const t = canonicalText(doc(SVC));
  for (const re of [/What \{\{platform\}\} provides/, /What the Society does/, /does not use the Society's records for its own purposes/, /does not routinely open or browse them/, /technically reach the database/, /provided as it is/, /agreed separately and in writing/, /download a full backup/, /Indian law applies/, /Supabase/, /Cloudflare/, /Vercel/])
    assert.match(t, re, String(re));
});

test("the Data Processing Agreement covers roles, purpose limits, separation of societies, confidentiality, security, breach, requests, return and deletion", () => {
  const t = canonicalText(doc(DPA));
  for (const re of [/1\. Roles/, /Not for advertising, not sold/, /Keeping societies apart/, /counts only/, /Confidentiality and access/, /access log/, /Security/, /without undue delay/, /Data Protection Board of India/, /Helping with people's requests/, /Return and deletion/, /written request/, /has not been checked by a lawyer/])
    assert.match(t, re, String(re));
});

test("neither agreement claims compliance, a guarantee or an invented time limit, and both say they were prepared without a lawyer", () => {
  for (const k of [SVC, DPA]) {
    const t = canonicalText(doc(k));
    assert.match(t, /prepared without review by a lawyer/, k);
    assert.doesNotMatch(t, /fully compliant|guarantee[sd]? compliance|certified|\b\d+ (hours|days)\b|within \d+/i, k);
    assert.doesNotMatch(t, /aakar|sukh tower|ahmedabad/i, k);
  }
});

test("what the agreements say about the product owner's page is true in the code: counts only, no resident tables or columns", () => {
  const r = read("app/api/platform/route.ts").replace(/\/\/.*$/gm, "");
  const tables = Array.from(new Set((r.match(/\.from\("[a-z_]+"\)/g) || []).map((m) => m.slice(7, -2)))).sort();
  assert.deepEqual(tables, ["app_settings", "billing_settings", "flats", "legal_acceptances", "legal_documents", "societies", "society_memberships", "society_profile"]);
  for (const bad of ["members", "payments", "bills", "complaints", "bookings", "vehicles", "emergency_contacts", "flat_docs", "letters", "notices", "events"]) assert.ok(!tables.includes(bad), bad);
  assert.match(r, /from\("flats"\)\.select\("id", \{ count: "exact", head: true \}\)/, "flats are only counted");
  assert.ok(!/owner_name|mobile|login_label|\bemail\b.*legal_acceptances/.test(r.replace(/owner_email|ownerEmail/g, "")), "no resident data or acceptor in the platform route");
  const p = read("app/platform/page.tsx");
  assert.doesNotMatch(p, /from\("(members|flats|payments|bills|complaints)"\)/);
});

test("the onboarding gate that holds logins and GO LIVE is generic: a published onboarding document is enough, so the new agreements need no route change", () => {
  const s = read("lib/onboardingServer.ts");
  assert.match(s, /eq\("required_at", "onboarding"\)/);
  assert.doesNotMatch(s, /society-service-agreement|data-processing-agreement/);
});

test("LG_02 seed lists the documents: three for the owner at onboarding, and the privacy notice (v1, v2, v3) and terms at first login", () => {
  const s = read("legal/LG_02_DOCS_SEED.sql");
  assert.equal((s.match(/'onboarding'/g) || []).length, 3);
  assert.equal((s.match(/'first_login/g) || []).length, 4);
});
