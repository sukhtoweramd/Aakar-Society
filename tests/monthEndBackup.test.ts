// Month-end backup (Dec 2026): its own button, file name and list. Pure helpers live in lib/backupScope.ts (no Supabase client).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { backupKindOfKey, isBackupKey, isMonthPeriod, monthEndPeriodError, monthEndPeriods, periodLabel, periodOfBackupKey } from "../lib/backupScope";

const root = join(__dirname, "..");
const read = (f: string) => readFileSync(join(root, f), "utf8");
const OTHER = "b4b4b4b4-0000-4000-8000-000000000002";

test("the type of a stored copy comes from its file name; old files stay ordinary backups", () => {
  assert.equal(backupKindOfKey("backups/backup-2026-11-01T10-00-00-000Z-abc.json"), "manual");
  assert.equal(backupKindOfKey("backups/pre-restore-2026-11-01T10-00-00-000Z-abc.json"), "pre-restore");
  assert.equal(backupKindOfKey("backups/month-end-2026-11-2026-12-01T10-00-00-000Z-abc.json"), "month-end");
  assert.equal(backupKindOfKey(`backups/${OTHER}/month-end-2026-11-x-abc.json`), "month-end");
});

test("a month-end file name is a valid backup key, belongs to its society and names its month", () => {
  const k = "backups/month-end-2026-11-2026-12-01T10-00-00-000Z-abc.json";
  assert.ok(isBackupKey(k) && isBackupKey(`backups/${OTHER}/month-end-2026-11-x.json`));
  assert.equal(periodOfBackupKey(k), "2026-11");
  assert.equal(periodOfBackupKey("backups/backup-2026-11-01-abc.json"), null);
  assert.equal(periodOfBackupKey("backups/month-end-2026-13-x.json"), null);
});

test("period rules: this month or last month only, by the clock in India", () => {
  const dec4 = new Date("2026-12-04T06:00:00Z");
  assert.deepEqual(monthEndPeriods(dec4), { current: "2026-12", previous: "2026-11", suggested: "2026-11" });   // first week: last month
  assert.equal(monthEndPeriods(new Date("2026-12-20T06:00:00Z")).suggested, "2026-12");
  assert.equal(monthEndPeriods(new Date("2027-01-02T06:00:00Z")).previous, "2026-12");                         // year turns
  // 30 Nov 20:00 UTC is already 1 Dec in India
  assert.equal(monthEndPeriods(new Date("2026-11-30T20:00:00Z")).current, "2026-12");
  assert.equal(monthEndPeriodError("2026-11", dec4), null);
  assert.equal(monthEndPeriodError("2026-12", dec4), null);
  for (const bad of ["2026-10", "2027-01", "2026-13", "2026-1", "", undefined, null, 5, "2026-11-01"]) assert.ok(monthEndPeriodError(bad, dec4), String(bad));
  assert.ok(isMonthPeriod("2026-01") && !isMonthPeriod("2026-00"));
});

test("labels", () => { assert.equal(periodLabel("2026-11"), "Nov 2026"); assert.equal(periodLabel("junk"), "junk"); });

test("/api/backup: month-end is main admin only, the month is checked BEFORE building, the file is named by its month, restore ignores the type", () => {
  const s = read("app/api/backup/route.ts");
  const start = s.indexOf('body.action === "backup"');
  const admin = s.indexOf("isMainAdminLogin(admin, me.userId)", start);
  const check = s.indexOf("monthEndPeriodError(period, new Date())", start);
  const build = s.indexOf("buildBackup(admin, me.email", start);
  assert.ok(start > 0 && admin > start && check > admin && build > check);
  assert.match(s, /buildBackup\(admin, me\.email, monthEnd \? "month-end" : "manual", society\)/);
  assert.match(s, /monthEnd \? "backup_month_end" : "backup"/);
  const restore = s.slice(s.indexOf('body.action === "restore"'));
  assert.doesNotMatch(restore, /\.kind\b/, "a restore works the same for every backup type");
  const b = read("lib/backup.ts");
  assert.match(b, /month-end-\$\{b\.period\}/);
  assert.match(b, /A month-end backup needs its month\./);
});

test("screen: own button and own list for month-end backups; the owner checklist counts them as backups", () => {
  const p = read("app/ledger/BackupPanel.tsx");
  assert.match(p, /MAKE MONTH-END BACKUP/);
  assert.match(p, /type: "month-end", period/);
  assert.match(p, /OTHER SAVED COPIES/);
  assert.match(p, /filter\(\(b\) => b\.kind === "month-end"\)/);
  assert.match(p, /filter\(\(b\) => b\.kind !== "month-end"\)/);
  assert.match(read("app/ledger/OwnerChecklist.tsx"), /x\.kind === "manual" \|\| x\.kind === "month-end"/);
});
