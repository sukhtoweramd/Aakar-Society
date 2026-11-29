// Society onboarding agreement (PR 4, 29 Nov 2026). Sample data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dueOnboardingDocs, onboardingMessage, onboardingState, pendingOnboarding } from "../lib/onboarding";
import { LEGAL_DOCS, canonicalText } from "../lib/legalDocs";

const read = (f: string) => readFileSync(f, "utf8");
const row = (o: object) => ({ doc_key: "a", version: 1, title: "A", status: "published", required_at: "onboarding", ...o });

test("due = the latest published onboarding version of each key; drafts, retired and first-login documents are ignored", () => {
  const due = dueOnboardingDocs([row({}), row({ version: 2 }), row({ doc_key: "b", status: "draft" }), row({ doc_key: "c", status: "retired" }), row({ doc_key: "d", required_at: "first_login" }), null, 3, { doc_key: 1 }]);
  assert.deepEqual(due, [{ doc_key: "a", version: 2, title: "A" }]);
  assert.deepEqual(dueOnboardingDocs(null), []); assert.deepEqual(dueOnboardingDocs("x"), []);
});

test("an acceptance of an older version does not count; the latest version does", () => {
  const due = dueOnboardingDocs([row({ version: 2 }), row({ doc_key: "b" })]);
  assert.equal(pendingOnboarding(due, [{ doc_key: "a", version: 1 }, { doc_key: "b", version: 1 }]).map((d) => d.doc_key).join(), "a");
  assert.equal(pendingOnboarding(due, [{ doc_key: "a", version: 2 }, { doc_key: "b", version: 1 }]).length, 0);
  assert.equal(pendingOnboarding(due, null).length, 2);
});

test("nothing due = nothing blocked (no published onboarding document, or the legal tables are not installed)", () => {
  assert.equal(pendingOnboarding([], []).length, 0);
  assert.equal(onboardingState([], []).state, "none");
});

test("state for the platform page: counts, versions and the latest date only", () => {
  const due = dueOnboardingDocs([row({}), row({ doc_key: "b", title: "B" })]);
  const none = onboardingState(due, []);
  assert.deepEqual([none.state, none.due, none.accepted, none.latest_at], ["pending", 2, 0, null]);
  const part = onboardingState(due, [{ doc_key: "a", version: 1, accepted_at: "2026-11-29T10:00:00Z" }]);
  assert.deepEqual([part.state, part.accepted], ["pending", 1]);
  const all = onboardingState(due, [{ doc_key: "a", version: 1, accepted_at: "2026-11-29T10:00:00Z" }, { doc_key: "b", version: 1, accepted_at: "2026-11-30T09:00:00Z" }]);
  assert.deepEqual([all.state, all.accepted, all.latest_at], ["accepted", 2, "2026-11-30T09:00:00Z"]);
  assert.deepEqual(Object.keys(all).sort(), ["accepted", "due", "latest_at", "state", "versions"]);
});

test("the refusal tells who must act and what is blocked", () => {
  const m = onboardingMessage([{ doc_key: "a", version: 1, title: "Society Onboarding Agreement" }]);
  assert.match(m, /society owner must first read and accept the Society Onboarding Agreement/);
  assert.match(m, /logins cannot be created/); assert.match(m, /GO LIVE is blocked/);
});

test("every way of creating a login, and GO LIVE, asks the onboarding gate on the server", () => {
  const c = read("app/api/committee/route.ts"), r = read("app/api/residents/route.ts"), d = read("app/api/docs/route.ts");
  assert.match(c, /requireOnboarding\(admin, society, me\.email, "committee_add"/);
  assert.match(r, /requireOnboarding\(admin, society, me\.email, "tenant_create"/);
  assert.match(r, /requireOnboarding\(admin, society, me\.email, "flat_create"/);
  assert.match(d, /requireOnboarding\(admin, society, me\.email, "go_live"/);
  // the gate comes BEFORE the login is made
  assert.ok(c.indexOf("requireOnboarding(") < c.indexOf("auth.admin.createUser"));
  assert.ok(r.indexOf('"tenant_create"') < r.indexOf("auth.admin.createUser"));
  assert.ok(r.indexOf('"flat_create"') < r.indexOf("madeFlat"));
  assert.ok(d.indexOf("requireOnboarding(") < d.indexOf('from("society_live").insert'));
  // no other file creates a login except the platform route (the product owner makes a new society's owner login)
  for (const f of ["app/api/flat-family/route.ts", "app/api/flat-plan/route.ts", "app/api/flat-remove/route.ts", "app/api/backup/route.ts", "app/api/file/route.ts"]) assert.doesNotMatch(read(f), /createUser/, f);
});

test("the server gate reads with the server key but names the society, and fails closed when it cannot read the acceptances", () => {
  const s = read("lib/onboardingServer.ts");
  assert.match(s, /\.eq\("society_id", society\)/);
  assert.match(s, /acc\.error\) throw/);
  assert.match(s, /logAccess\(admin, actor, "refused_onboarding_"/);
});

test("the platform page gets the onboarding state, with no login or email from the acceptance table", () => {
  const r = read("app/api/platform/route.ts");
  assert.match(r, /from\("legal_acceptances"\)\.select\("society_id, doc_key, version, accepted_at"\)/);
  assert.doesNotMatch(r, /login_label|user_id.*legal_acceptances|legal_acceptances.*user_id/);
});

test("version 1 of the Society Onboarding Agreement is published for the society owner, due at onboarding, and says what it must", () => {
  const d = LEGAL_DOCS.find((x) => x.key === "society-onboarding-agreement")!;
  assert.deepEqual([d.version, d.status, d.requiredAt, d.audience.join()], [1, "published", "onboarding", "society_admin"]);
  const t = canonicalText(d);
  for (const re of [/on behalf of the Society/, /responsib/, /Chairman and the Secretaries/, /GO LIVE/, /Privacy Notice and the Application Terms/, /prepared without review by a lawyer/, /does not promise that any law is complied with/])
    assert.match(t, re, String(re));
  assert.doesNotMatch(t, /fully compliant|guarantee[sd]? compliance|certified/i);
});

test("the app asks the owner to accept it on behalf of the society, and the first-login gate still covers everybody else", () => {
  const a = read("app/ledger/LegalAccept.tsx");
  assert.match(a, /hasOnboarding\(items\)/);
  assert.match(a, /on behalf of \$\{societyTitle\(\)\}, as its owner/);
});

const lg05 = read("legal/LG_05_ONBOARDING.sql"), undo = read("legal/LG_05_UNDO.sql"), tst = read("legal/LG_05_TEST.sql");
test("LG_05 changes two functions only: keeps an original copy, knows the owner, keeps anon out, has an undo and a rolled-back test", () => {
  assert.doesNotMatch(lg05, /create table (?!if not exists public\.zz_lg05_function_backup)/i);
  assert.doesNotMatch(lg05, /\b(delete from|truncate)\b|\bupdate public\./i, "no data is changed");
  assert.equal((lg05.match(/insert into public\.legal_acceptances/g) || []).length, 1, "the only insert is the one inside accept_legal_document");
  assert.match(lg05, /zz_lg05_function_backup/);
  assert.match(lg05, /v_owner and 'society_admin' = any \(d\.audience\)/);
  assert.match(lg05, /d\.audience && v_roles/);
  assert.match(lg05, /revoke all on function public\.accept_legal_document\(text, integer\) from public, anon/);
  assert.match(lg05, /revoke all on function public\.my_legal_status\(\) from public, anon/);
  assert.match(lg05, /security definer set search_path = public/);
  assert.match(undo, /zz_lg05_function_backup/);
  assert.match(tst, /raise exception E'RESULT \(this error is expected/);
  for (const f of [lg05, undo, tst]) assert.doesNotMatch(f, /service_role_key|eyJ[A-Za-z0-9_-]{20,}/);
});
