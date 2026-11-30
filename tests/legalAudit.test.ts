// PR 6: acceptance audit. Pure rules plus source checks of the owner-only route (no database needed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildAudit, csvCell, auditCsv, dueFor, latestPublished, pendingFlats, reminderText, type AuditDoc, type AuditLogin } from "../lib/legalAudit";

const read = (f: string) => readFileSync(f, "utf8");
const ALL = ["society_admin", "committee", "flat", "tenant"];
const D = (doc_key: string, version: number, o: Partial<AuditDoc> = {}): AuditDoc => ({ doc_key, version, title: doc_key.toUpperCase(), status: "published", required_at: "first_login", audience: ALL, ...o });
const docs = [D("terms", 1), D("terms", 2), D("privacy", 1), D("onboard", 1, { required_at: "onboarding", audience: ["society_admin"] }), D("draft", 1, { status: "draft" })];
const L = (id: string, role: string, flat: string | null = null, isOwner = false): AuditLogin => ({ id, email: id + "@x.test", role, flat_id: flat, isOwner });

test("only the newest published version of each document counts; drafts and retired are ignored", () => {
  const l = latestPublished([...docs, D("old", 3, { status: "retired" })]);
  assert.deepEqual(l.map((d) => `${d.doc_key}@${d.version}`), ["onboard@1", "privacy@1", "terms@2"]);
});

test("the owner is asked for the owner documents too, whatever the role of the membership (Aakar's owner is a committee-role login)", () => {
  const latest = latestPublished(docs);
  assert.equal(dueFor(L("a", "flat"), latest).length, 2);
  assert.equal(dueFor(L("o", "committee", null, true), latest).length, 3);
  assert.equal(dueFor(L("o", "society_admin", null, true), latest).length, 3);
  assert.equal(dueFor(L("c", "committee"), latest).length, 2);
});

test("accepted, pending and 'accepted an older version' are told apart; totals and per-document counts add up", () => {
  const logins = [L("f1", "flat", "A101"), L("f2", "flat", "A102"), L("o", "committee", null, true)];
  const acc = [
    { user_id: "f1", doc_key: "terms", version: 2, accepted_at: "2026-11-29T10:00:00Z" }, { user_id: "f1", doc_key: "privacy", version: 1, accepted_at: "2026-11-29T10:01:00Z" },
    { user_id: "f2", doc_key: "terms", version: 1, accepted_at: "2026-11-01T10:00:00Z" }, { user_id: "f2", doc_key: "privacy", version: 1, accepted_at: "2026-11-01T10:01:00Z" },
  ];
  const a = buildAudit(docs, logins, acc);
  const f2 = a.rows.find((r) => r.id === "f2")!;
  assert.deepEqual(f2.pending.map((p) => [p.doc_key, p.hadOlder]), [["terms", true]]);
  assert.equal(a.rows.find((r) => r.id === "f1")!.pending.length, 0);
  assert.equal(a.rows.find((r) => r.id === "o")!.pending.length, 3);
  assert.deepEqual(a.totals, { logins: 3, complete: 1, pending: 2 });
  assert.deepEqual(a.docs.map((d) => [d.doc_key, d.due, d.accepted]), [["onboard", 1, 0], ["privacy", 3, 2], ["terms", 3, 1]]);
  assert.equal(a.rows[0].pending.length >= a.rows[1].pending.length, true);   // those with most to do come first
});

test("an acceptance of another society's login or an unknown document never counts for someone else", () => {
  const a = buildAudit(docs, [L("f1", "flat", "A101")], [{ user_id: "someone-else", doc_key: "terms", version: 2, accepted_at: "2026-11-29T10:00:00Z" }]);
  assert.equal(a.rows[0].accepted, 0);
});

test("CSV: quotes are doubled and a cell that starts like a formula is neutralised", () => {
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  for (const bad of ["=1+1", "+1", "-1", "@SUM(A1)"]) assert.equal(csvCell(bad), "'" + bad);
  const a = buildAudit(docs, [L("f1", "flat", "A101")], []);
  const csv = auditCsv(a);
  assert.match(csv.split("\r\n")[0], /^login,role,flat,document,version,status,accepted_at_utc$/);
  assert.equal(csv.split("\r\n").filter(Boolean).length, 3);   // header + 2 pending documents
});

test("reminder text lists flat numbers only (flat and tenant logins), never a login or a name", () => {
  const a = buildAudit(docs, [L("f2", "flat", "A102"), L("t", "tenant", "B201"), L("c", "committee"), L("f1", "flat", "A101")], []);
  assert.deepEqual(pendingFlats(a), ["A101", "A102", "B201"]);
  const t = reminderText("Test Heights", "https://x.test/aakar", pendingFlats(a));
  assert.match(t, /A101, A102, B201/); assert.ok(!/@x\.test/.test(t));
});

test("route: society owner only, checked on the server, the society named, export logged", () => {
  const r = read("app/api/legal-audit/route.ts");
  assert.match(r, /isMainAdminUser\(admin, me\.userId\)/);
  assert.match(r, /403/);
  assert.match(r, /logAccess\(admin, me\.email, "legal_audit_exported"/);
  const s = read("lib/legalAuditServer.ts");
  assert.match(s, /from\("legal_acceptances"\)[^\n]*\.eq\("society_id", society\)/);
  assert.match(s, /societyUsers\(admin, society\)/);
  assert.ok(!/auth\.admin\.listUsers/.test(s));
});

test("the audit reads no names, phone numbers or family tables", () => {
  const s = (read("lib/legalAuditServer.ts") + read("app/api/legal-audit/route.ts")).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");   // code lines only
  const tables = (s.match(/\.from\("[a-z_]+"\)/g) || []).map((m) => m.slice(7, -2)).sort();
  assert.deepEqual(Array.from(new Set(tables)), ["legal_acceptances", "legal_documents"]);
  assert.ok(!/\b(mobile|phone|owner_name|members)\b/.test(s));
});

test("a new ADMIN tile opens the panel, and the access log shows the export", () => {
  assert.match(read("lib/adminSections.ts"), /key: "ACCEPTANCES"/);
  assert.match(read("app/ledger/AdminTab.tsx"), /section === "ACCEPTANCES" && <LegalAuditPanel/);
  assert.match(read("app/ledger/BackupPanel.tsx"), /legal_audit_exported/);
});
