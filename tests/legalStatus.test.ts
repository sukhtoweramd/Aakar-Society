// First-login acceptance (PR 3, 29 Nov 2026). Sample data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pendingDocs, needsAcceptance } from "../lib/legalStatus";

const item = (o: object) => ({ doc_key: "k", version: 1, title: "T", required_at: "first_login", accepted: false, ...o });

test("only documents not yet accepted are pending: first-login documents and (PR 4) the onboarding agreement the database lists for the owner", () => {
  assert.equal(pendingDocs([item({}), item({ doc_key: "b", accepted: true }), item({ doc_key: "c", required_at: "onboarding" }), item({ doc_key: "d", required_at: "other" })]).length, 2);
  assert.equal(needsAcceptance([item({ accepted: true })]), false);
});
test("anything unreadable asks for nothing (the database gate is the real lock)", () => {
  for (const v of [null, undefined, "x", {}, [null, 3, {}], [{ doc_key: 1 }]]) assert.equal(pendingDocs(v).length, 0);
});
test("right after login the accept page comes first (LegalFullGate), and the directory and business screens also sit behind LegalGate", () => {
  const p = readFileSync("app/page.tsx", "utf8");
  assert.match(p, /<LegalGate><DirectoryTab ctx=\{ctx\} \/><\/LegalGate>/);
  assert.match(p, /<LegalGate><BusinessTab ctx=\{ctx\} \/><\/LegalGate>/);
  assert.match(p, /<LegalFullGate onLogout=/);
  assert.match(p, /<\/LegalFullGate>/);
});
test("acceptance is written only through the database function", () => {
  const a = readFileSync("app/ledger/LegalAccept.tsx", "utf8");
  assert.match(a, /rpc\("accept_legal_document"/);
  assert.doesNotMatch(a, /from\("legal_acceptances"\)\.(insert|update|delete|upsert)/);
});
test("the documents say they were prepared without legal review and never promise compliance", () => {
  const d = readFileSync("lib/legalDocs.ts", "utf8");
  assert.match(d, /prepared without review by a lawyer/);
  assert.doesNotMatch(d, /fully compliant|guarantee[sd]? compliance/i);
});
