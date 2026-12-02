// LG_06 (adult consent): the SQL files must keep the safety rules the repo promises. Reads the scripts as text only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BACKUP_TABLES } from "../lib/backup";

const sql = readFileSync("legal/LG_06_ADULT_CONSENT.sql", "utf8");

test("the consent table is evidence: not in the society backup / restore", () => {
  assert.ok(!BACKUP_TABLES.includes("member_consent_requests" as never));
  assert.ok(!BACKUP_TABLES.includes("member_sharing_log" as never));
});

test("the consent table has RLS, the society wall, no anon access and no login writes", () => {
  assert.match(sql, /alter table public\.member_consent_requests enable row level security/);
  assert.match(sql, /create policy society_wall on public\.member_consent_requests as restrictive/);
  assert.match(sql, /revoke all on public\.member_consent_requests from anon/);
  assert.match(sql, /revoke all on public\.member_consent_requests from authenticated/);
  assert.doesNotMatch(sql, /grant [^;]*(insert|update|delete)[^;]* on public\.member_consent_requests to authenticated/);
  assert.match(sql, /society_id\s+uuid\s+not null default public\.active_society\(\)/);
});

test("secrets are stored only as hashes and never readable by logins", () => {
  assert.match(sql, /token_hash\s+text unique/);
  const grant = sql.match(/grant select \(([^)]*)\)\s+on public\.member_consent_requests to authenticated/);
  assert.ok(grant, "column grant missing");
  assert.doesNotMatch(grant![1], /token_hash|withdraw_hash|device_hash|answered_login/);
});

test("only the visitor functions are open to anon", () => {
  for (const f of ["create_consent_request", "record_paper_consent"]) {
    const re = new RegExp(`revoke all on function public\\.${f}\\([^)]*\\) from public, anon;`);
    assert.match(sql, re, f);
    assert.doesNotMatch(sql, new RegExp(`grant execute on function public\\.${f}\\([^)]*\\) to [^;]*anon`), f);
  }
  for (const f of ["consent_request_view", "consent_request_answer", "consent_withdraw_view", "consent_withdraw"]) {
    assert.match(sql, new RegExp(`grant execute on function public\\.${f}\\([^)]*\\) to anon, authenticated;`), f);
  }
});

test("paper forms are limited to Chairman / Secretary / society owner", () => {
  assert.match(sql, /is_main_admin\(\)[\s\S]{0,300}in \('chairman', 'secretary'\)/);
});

test("the guard still blocks an adult being switched on by a login, and under-18 mobile / birthday / business", () => {
  assert.match(sql, /Another adult''s details can be shown only when that adult agrees/);
  assert.match(sql, /only the name can be shown, never mobile, birthday or business details/);
});

test("LG_07 refuses the same paper sheet twice, keeps the LG_06 safety rules, and has an undo and a test", () => {
  const s7 = readFileSync("legal/LG_07_PAPER_DUPLICATE.sql", "utf8");
  assert.match(s7, /was already recorded for this person/);
  assert.match(s7, /is_main_admin\(\)[\s\S]{0,300}in \('chairman', 'secretary'\)/);
  assert.match(s7, /revoke all on function public\.record_paper_consent\(uuid, text\[\], text, date, text\) from public, anon;/);
  assert.doesNotMatch(s7, /grant execute on function public\.record_paper_consent\([^)]*\) to [^;]*anon/);
  assert.match(s7, /zz_lg07_function_backup/);
  assert.ok(readFileSync("legal/LG_07_UNDO.sql", "utf8").includes("zz_lg07_function_backup"));
  assert.match(readFileSync("legal/LG_07_TEST.sql", "utf8"), /NEVER on live/);
});
