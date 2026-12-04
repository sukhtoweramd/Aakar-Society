// Polls and late fee (4 Dec 2026): the hand-run SQL scripts must keep the rules of CLAUDE.md (RLS, wall, grants, undo, check, society named).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..");
const read = (f: string) => readFileSync(join(root, f), "utf8");

test("POLLS.sql: RLS, society wall, no anon, society named on every vote, explicit grants, undo and check", () => {
  const sql = read("POLLS.sql");
  for (const t of ["polls", "poll_options", "poll_votes"]) assert.match(sql, new RegExp(`'${t}'`));
  assert.match(sql, /enable row level security/); assert.match(sql, /society_wall/); assert.match(sql, /as restrictive/);
  assert.match(sql, /revoke all on public\.%I from anon/); assert.match(sql, /grant select, insert, update, delete on public\.%I to authenticated, service_role/);
  assert.match(sql, /society_id uuid not null default public\.active_society\(\) references public\.societies\(id\)/);
  assert.match(sql, /insert into public\.poll_votes \(society_id, poll_id, option_id, flat_id\)/, "the vote names its society");
  assert.doesNotMatch(sql, /current_society_or_first/);
  assert.equal(sql.match(/create policy [a-z_]+ on public\.poll_votes/g), null, "flat logins get no rule on the votes table");
  assert.match(sql, /revoke all on function public\.cast_poll_vote\(uuid, uuid\) from public, anon/);
  assert.match(sql, /revoke all on function public\.poll_tally\(uuid\) from public, anon/);
  assert.match(sql, /\nselect '/, "ends with a check query");
  assert.ok(existsSync(join(root, "POLLS_UNDO.sql")));
});

test("polls: votes are written only by the function; members see counts only when closed (or committee)", () => {
  const sql = read("POLLS.sql");
  assert.match(sql, /v_flat is null then raise exception 'Only a flat login can vote\.'/);
  assert.match(sql, /v_show := public\.is_committee\(\) or v_closed/);
  assert.match(sql, /p\.status = 'draft' and not public\.is_committee\(\)/);
});

test("polls are backed up and restored, in order, and the restore patch reads the live function", () => {
  assert.match(read("lib/backup.ts"), /"polls", "poll_options", "poll_votes"\]/);
  const r = read("sql-security/16_RESTORE_polls.sql");
  assert.match(r, /pg_get_functiondef\(sig\)/); assert.doesNotMatch(r, /create or replace function public\.restore_society_backup/i, "never replaces the live restore with an older copy");
  assert.ok(existsSync(join(root, "sql-security/16_UNDO.sql")));
});

test("LATE_FEE.sql: no new table, default off, rule check, one late-fee bill per month, undo refuses when late fees exist", () => {
  const sql = read("LATE_FEE.sql");
  assert.doesNotMatch(sql, /create table/i);
  assert.match(sql, /late_fee_mode text not null default 'off'/);
  assert.match(sql, /late_fee_percent between 0 and 10/);
  assert.match(sql, /create unique index if not exists bills_one_late_fee_per_month/);
  assert.match(sql, /\nselect '/);
  assert.match(read("LATE_FEE_UNDO.sql"), /Late fees already exist/);
});

test("late fee screen only proposes: approving writes a one-off bill that names its source bill; nothing is posted without a click", () => {
  const src = read("app/ledger/billing/LateFees.tsx");
  assert.match(src, /kind: "other"/); assert.match(src, /late_fee_for: p\.billId/);
  assert.equal(src.match(/\.insert\(/g)?.length, 1);
  assert.doesNotMatch(src, /useEffect/, "no automatic posting");
});
