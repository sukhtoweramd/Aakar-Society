import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { candidates, daysBetween, forViewer, lineText, maintenanceOverdue, settingOf } from "../lib/duesBanner";

const root = join(__dirname, "..");
const read = (f: string) => readFileSync(join(root, f), "utf8");
const bill = (o: Record<string, any>) => ({ id: "b1", flat_id: "A101", kind: "maintenance", status: "active", amount: 5000, due_date: "2026-06-01", bill_date: "2026-05-01", tenant_bill: false, ...o });
const TODAY = "2026-12-05";

test("setting: off and 90 days unless saved; junk and missing columns are off", () => {
  assert.deepEqual(settingOf(null), { installed: false, on: false, days: 90 });
  assert.deepEqual(settingOf({}), { installed: false, on: false, days: 90 });
  assert.deepEqual(settingOf({ dues_banner_on: true, dues_banner_days: 60 }), { installed: true, on: true, days: 60 });
  assert.equal(settingOf({ dues_banner_on: "true" as any, dues_banner_days: 60 }).on, false);
  assert.equal(settingOf({ dues_banner_on: true, dues_banner_days: 0 }).days, 90);
  assert.equal(settingOf({ dues_banner_on: true, dues_banner_days: 99999 }).days, 90);
});

test("daysBetween counts whole calendar days", () => {
  assert.equal(daysBetween("2026-12-05", "2026-12-05"), 0);
  assert.equal(daysBetween("2026-06-01", "2026-12-05"), 187);
  assert.equal(daysBetween("2026-12-31", "2026-12-30"), -1);
});

test("only the owner's unpaid MAINTENANCE bills count; days come from the OLDEST one", () => {
  const bills = [
    bill({ id: "m1", due_date: "2026-06-01", amount: 5000 }),
    bill({ id: "m2", due_date: "2026-09-01", amount: 3000 }),
    bill({ id: "o1", kind: "other", due_date: "2026-01-01", amount: 999 }),       // one-off bill: ignored
    bill({ id: "t1", tenant_bill: true, due_date: "2026-01-01", amount: 700 }),   // tenant booking invoice: ignored
    bill({ id: "c1", status: "cancelled", due_date: "2026-01-01", amount: 800 }), // cancelled: ignored
  ];
  const r = maintenanceOverdue(bills, [], TODAY);
  assert.deepEqual(r, [{ flatId: "A101", due: 8000, oldest: "2026-06-01", days: 187 }]);
});

test("payments reduce the amount; a fully paid bill drops out and the next oldest sets the days; cancelled payments do not count", () => {
  const bills = [bill({ id: "m1", due_date: "2026-06-01", amount: 5000 }), bill({ id: "m2", due_date: "2026-09-01", amount: 3000 })];
  const pays = [{ bill_id: "m1", status: "active", amount: 5000 }, { bill_id: "m2", status: "active", amount: 1000.5 }, { bill_id: "m2", status: "cancelled", amount: 999 }];
  assert.deepEqual(maintenanceOverdue(bills, pays, TODAY), [{ flatId: "A101", due: 1999.5, oldest: "2026-09-01", days: 95 }]);
  assert.deepEqual(maintenanceOverdue(bills, [{ bill_id: "m1", status: "active", amount: 5000 }, { bill_id: "m2", status: "active", amount: 3000 }], TODAY), []);
});

test("a bill with no due date uses its bill date; a bill with neither is skipped", () => {
  assert.equal(maintenanceOverdue([bill({ due_date: null, bill_date: "2026-08-01" })], [], TODAY)[0].oldest, "2026-08-01");
  assert.deepEqual(maintenanceOverdue([bill({ due_date: null, bill_date: null })], [], TODAY), []);
});

test("candidates: MORE than the limit, biggest first; ticked and dispute decide what members see", () => {
  const flats = [
    { id: "A101", owner_name: "Asha", dues_banner_ok: true, dues_disputed: false },
    { id: "A102", owner_name: "Bina", dues_banner_ok: false, dues_disputed: false },
    { id: "A103", owner_name: "Chirag", dues_banner_ok: true, dues_disputed: true },
    { id: "A104", owner_name: "Dev", dues_banner_ok: true, dues_disputed: false },
  ];
  const bills = [
    bill({ id: "1", flat_id: "A101", amount: 4000, due_date: "2026-06-01" }),   // 187 days
    bill({ id: "2", flat_id: "A102", amount: 9000, due_date: "2026-06-01" }),
    bill({ id: "3", flat_id: "A103", amount: 6000, due_date: "2026-06-01" }),
    bill({ id: "4", flat_id: "A104", amount: 2000, due_date: "2026-09-06" }),   // exactly 90 days: not MORE than 90
  ];
  const c = candidates(flats, bills, [], 90, TODAY);
  assert.deepEqual(c.map((x) => [x.flatId, x.shows]), [["A102", false], ["A103", false], ["A101", true]]);
  assert.equal(candidates(flats, bills, [], 89, TODAY).length, 4);
  assert.deepEqual(candidates(flats, bills, [], 365, TODAY), []);
  assert.deepEqual(candidates([], bills, [], 90, TODAY), [], "a bill of a flat that is not in the list is never shown");
});

test("a tenant login sees only its own flat's line; everybody else the whole list", () => {
  const rows = [{ flat_id: "A101" }, { flat_id: "B202" }, { flat_id: "C303" }];
  assert.deepEqual(forViewer(rows, { isTenant: true, tenantFlat: "B202" }), [{ flat_id: "B202" }]);
  assert.deepEqual(forViewer(rows, { isTenant: true, tenantFlat: null }), []);
  assert.equal(forViewer(rows, { isTenant: false }).length, 3);
});

test("strip line: flat, name, whole rupees; a missing name is left out", () => {
  const lab = (id: string) => id.replace(/^([A-Z])(\d)/, "$1-$2");
  assert.equal(lineText({ flat_id: "A101", owner_name: " Asha Shah ", due: 12345.6 }, lab), "A-101 · Asha Shah · ₹12,346");
  assert.equal(lineText({ flat_id: "B202", owner_name: null, due: "800" }, lab), "B-202 · ₹800");
});

test("DUES_BANNER.sql: the rules the screens rely on are in the database", () => {
  const sql = read("DUES_BANNER.sql");
  assert.match(sql, /create or replace function public\.dues_banner\(\)/);
  assert.match(sql, /security definer set search_path = public/);
  assert.match(sql, /revoke all on function public\.dues_banner\(\) from public, anon/);
  assert.match(sql, /grant execute on function public\.dues_banner\(\) to authenticated, service_role/);
  assert.match(sql, /public\.legal_ok\(\)/, "members who have not accepted the legal documents see nothing");
  assert.match(sql, /select public\.active_society\(\)/, "only the login's own society");
  assert.match(sql, /b\.society_id = sid/);
  assert.match(sql, /b\.kind = 'maintenance' and not b\.tenant_bill/, "only the owner's maintenance bills");
  assert.match(sql, /f\.dues_banner_ok and not f\.dues_disputed/, "ticked and not in dispute");
  assert.match(sql, /\(t_today - pf\.oldest\) > lim/, "MORE than the limit");
  assert.match(sql, /f\.id = tflat/, "a tenant login sees only its own flat");
  assert.match(sql, /dues_banner_days integer not null default 90/);
  assert.match(sql, /dues_banner_on boolean not null default false/, "off until switched on");
  assert.match(sql, /new\.dues_banner_ok := false;\s+-- a dispute removes the tick/, "a dispute removes the tick");
  assert.match(sql, /can_assign_areas\(\)/, "ticking is for the Chairman / Secretary / owner");
  assert.doesNotMatch(sql, /create table/, "no new table, so BACKUP_TABLES and restore are unchanged");
  assert.match(read("DUES_BANNER_UNDO.sql"), /drop function if exists public\.dues_banner\(\)/);
  assert.match(read("DUES_BANNER_TEST.sql"), /raise exception E'RESULT:/);
});
