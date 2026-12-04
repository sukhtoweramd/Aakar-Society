// Which society a backup, a backup file in R2 and a login belong to (multi-tenant step 4d-1, Nov 2026).
// Pure helpers, so a test can import this file (it must not import lib/supabaseClient or lib/backup).
// R2 layout (decided here, small and backward compatible): the FIRST society (Aakar) keeps its existing flat names `backups/<name>.json`;
// every other society uses its own folder `backups/<society id>/<name>.json`. A society can list and read only its own folder.
import { FIRST_SOCIETY_ID, type MembershipRow } from "./memberships";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const KEY = new RegExp(`^backups/(?:(${UUID})/)?[\\w.-]+\\.json$`, "i");

/** The R2 folder that holds this society's backups (no trailing slash). */
export const backupFolderOf = (society: string): string => (society === FIRST_SOCIETY_ID ? "backups" : `backups/${society}`);

/** True when the key is a well-formed backup name (flat = the first society's, or inside one society folder). */
export const isBackupKey = (key: string): boolean => KEY.test(key);

/** Which society a stored backup key belongs to (null = not a backup key). */
export function societyOfBackupKey(key: string): string | null {
  const m = KEY.exec(key);
  return m ? (m[1] ? m[1].toLowerCase() : FIRST_SOCIETY_ID) : null;
}

/** May this society read this key? Only its own. */
export const keyBelongsTo = (society: string, key: string): boolean => societyOfBackupKey(key) === society.toLowerCase();

// ---- Backup types (Dec 2026) ----
// "manual" = an ordinary backup (the old kind, also the name of every file made before month-end existed), "month-end" = its own button, own
// file name (`month-end-<YYYY-MM>-...`) and own list, meant to be kept longer; "pre-restore" = the safety copy taken before a restore.
export type StoredKind = "manual" | "pre-restore" | "month-end";

/** The type of a stored copy, read from its file name. */
export const backupKindOfKey = (key: string): StoredKind => (/\/pre-restore-/.test(key) ? "pre-restore" : /\/month-end-/.test(key) ? "month-end" : "manual");

export const isMonthPeriod = (p: unknown): p is string => typeof p === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(p);

/** The month a month-end file is for ("2026-11"), or null for any other file. */
export function periodOfBackupKey(key: string): string | null {
  const m = /\/month-end-(\d{4}-(?:0[1-9]|1[0-2]))-/.exec(key);
  return m ? m[1] : null;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-11" -> "Nov 2026" (anything else comes back unchanged). */
export const periodLabel = (p: string): string => (isMonthPeriod(p) ? `${MON[Number(p.slice(5)) - 1]} ${p.slice(0, 4)}` : p);

const pad2 = (n: number) => String(n).padStart(2, "0");
/** This month, last month, and the one to suggest (the first 7 days of a month are most likely the previous month's close), by the clock in India. */
export function monthEndPeriods(now: Date): { current: string; previous: string; suggested: string } {
  const d = new Date(now.getTime() + 330 * 60 * 1000); // IST = UTC+5:30
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
  const current = `${y}-${pad2(m)}`;
  const previous = m === 1 ? `${y - 1}-12` : `${y}-${pad2(m - 1)}`;
  return { current, previous, suggested: d.getUTCDate() <= 7 ? previous : current };
}

/** Server rule for the month a month-end backup is for: this month or last month only. Returns an error text, or null. */
export function monthEndPeriodError(p: unknown, now: Date): string | null {
  if (!isMonthPeriod(p)) return "Choose the month this backup is for.";
  const { current, previous } = monthEndPeriods(now);
  return p === current || p === previous ? null : "A month-end backup can be made only for this month or last month.";
}

/**
 * Logins to list in a society's backup (reference only): those with a membership in that society.
 * A login with no membership at all belongs to no society (MT_17: no first-society fallback).
 */
export function loginsOfSociety<T extends { id: string }>(users: T[], memberships: Pick<MembershipRow, "user_id" | "society_id">[], society: string): T[] {
  const byUser = new Map<string, Set<string>>();
  for (const m of memberships) { const s = byUser.get(m.user_id) || new Set<string>(); s.add(m.society_id.toLowerCase()); byUser.set(m.user_id, s); }
  return users.filter((u) => {
    const s = byUser.get(u.id);
    return s ? s.has(society.toLowerCase()) : false;
  });
}

/**
 * A backup file may only be restored into the society it was made from. Files made before this change carry no society id:
 * they are the first society's. Returns an error text, or null when the file may be restored here.
 */
export function backupSocietyError(b: { society_id?: string | null }, society: string): string | null {
  const from = (b.society_id || FIRST_SOCIETY_ID).toLowerCase();
  return from === society.toLowerCase() ? null : "This backup was made from a different society and cannot be restored here.";
}
