// Committee home "society at a glance" numbers (5 Dec 2026). Pure (no database code), so tests can load it.
// Flats come from the list the app already holds; people and upcoming events are counted by the screen with head-only reads.
type FlatLike = { id: string; owner_name?: string | null; occupancy?: string | null };

export type FlatGlance = { total: number; rented: number; ownerMissing: number };

export function flatGlance(flats: FlatLike[]): FlatGlance {
  return {
    total: flats.length,
    rented: flats.filter((f) => f.occupancy === "tenant").length,
    ownerMissing: flats.filter((f) => !(f.owner_name || "").trim()).length,
  };
}

/** Events that have not ended: the end date (or the date, when there is no end date) is today or later. YYYY-MM-DD strings compare as text. */
export function isUpcoming(ev: { event_date?: string | null; end_date?: string | null }, todayIso: string): boolean {
  const last = ev.end_date || ev.event_date || "";
  return /^\d{4}-\d{2}-\d{2}/.test(last) && last.slice(0, 10) >= todayIso;
}
