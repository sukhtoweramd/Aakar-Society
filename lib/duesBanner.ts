// Dues banner rules (5 Dec 2026). Pure (no database or browser code), so tests can load it.
// The members' strip is produced by the database function dues_banner() (DUES_BANNER.sql); the committee's tick screen works out the SAME
// candidates here from the bills it can read. Keep the two in step: only the owner's MAINTENANCE bills count (not other bills, late-fee bills or
// tenant booking invoices); days overdue = today minus the due date (bill date when empty) of the OLDEST unpaid maintenance bill; a flat shows only when
// the committee ticked it, it is not in dispute and the days are MORE than the limit.

export const DEFAULT_DAYS = 90;
export const MAX_DAYS = 3650;

type BillLike = { id: string; flat_id: string; kind?: string | null; status: string; amount: number | string; due_date?: string | null; bill_date?: string | null; tenant_bill?: boolean | null };
type PayLike = { bill_id: string; status: string; amount: number | string };
type FlatLike = { id: string; owner_name?: string | null; dues_banner_ok?: boolean | null; dues_disputed?: boolean | null };

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const cents = (v: unknown) => Math.round(num(v) * 100);

/** The setting as saved on billing_settings; missing columns (script not run) or junk = off, 90 days. */
export function settingOf(s?: { dues_banner_on?: unknown; dues_banner_days?: unknown } | null): { on: boolean; days: number; installed: boolean } {
  const installed = !!s && "dues_banner_on" in s;
  const d = Math.floor(num(s?.dues_banner_days));
  return { installed, on: installed && s!.dues_banner_on === true, days: d >= 1 && d <= MAX_DAYS ? d : DEFAULT_DAYS };
}

/** Whole days from one YYYY-MM-DD date to another (no time zones). */
export function daysBetween(fromIso: string, toIso: string): number {
  const p = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((p(toIso) - p(fromIso)) / 86400000);
}

export type Overdue = { flatId: string; due: number; oldest: string; days: number };

/** Unpaid maintenance of the owner, per flat, with the oldest due date and how many days ago it fell due. Flats with nothing unpaid are left out. */
export function maintenanceOverdue(bills: BillLike[], pays: PayLike[], todayIso: string): Overdue[] {
  const paid = new Map<string, number>();
  for (const p of pays) if (p.status === "active") paid.set(p.bill_id, (paid.get(p.bill_id) || 0) + cents(p.amount));
  const byFlat = new Map<string, { due: number; oldest: string }>();
  for (const b of bills) {
    if (b.status !== "active" || b.kind !== "maintenance" || b.tenant_bill) continue;
    const bal = cents(b.amount) - (paid.get(b.id) || 0);
    if (bal <= 0) continue;
    const d = b.due_date || b.bill_date || "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const cur = byFlat.get(b.flat_id);
    byFlat.set(b.flat_id, { due: (cur?.due || 0) + bal, oldest: cur && cur.oldest < d ? cur.oldest : d });
  }
  return Array.from(byFlat, ([flatId, v]) => ({ flatId, due: v.due / 100, oldest: v.oldest, days: daysBetween(v.oldest, todayIso) }));
}

export type Candidate = Overdue & { owner: string; ticked: boolean; disputed: boolean; shows: boolean };

/** Every flat over the limit, for the committee's tick screen: biggest amount first. `shows` = what members will actually see. */
export function candidates(flats: FlatLike[], bills: BillLike[], pays: PayLike[], limitDays: number, todayIso: string): Candidate[] {
  const byId = new Map(flats.map((f) => [f.id, f]));
  return maintenanceOverdue(bills, pays, todayIso)
    .filter((o) => o.days > limitDays && byId.has(o.flatId))
    .map((o) => {
      const f = byId.get(o.flatId)!;
      const ticked = f.dues_banner_ok === true, disputed = f.dues_disputed === true;
      return { ...o, owner: f.owner_name || "", ticked, disputed, shows: ticked && !disputed };
    })
    .sort((a, b) => b.due - a.due || a.flatId.localeCompare(b.flatId));
}

export type StripRow = { flat_id: string; owner_name: string | null; due: number | string; days_overdue?: number | null };

/** What a login gets to see: a tenant login only its own flat's line, everybody else the whole list. (The database does this too; this keeps the screen honest.) */
export function forViewer<T extends { flat_id: string }>(rows: T[], viewer: { isTenant: boolean; tenantFlat?: string | null }): T[] {
  return viewer.isTenant ? rows.filter((r) => !!viewer.tenantFlat && r.flat_id === viewer.tenantFlat) : rows;
}

const inr = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
/** One line of the strip: "A-101 · Name · ₹12,000". Rounded to whole rupees; a missing name is left out. */
export function lineText(r: StripRow, flatLabel: (id: string) => string): string {
  return [flatLabel(r.flat_id), (r.owner_name || "").trim(), `₹${inr(Math.round(num(r.due)))}`].filter(Boolean).join(" · ");
}
