// Committee home "collection" card (5 Dec 2026). Pure. Decided 5 Dec 2026: collection = everything RECEIVED against everything BILLED, to date.
// Same totals as the Billing header (flatTotals): the owner's active bills only (a tenant's booking invoice is not counted), cancelled bills and receipts left out.
import { flatTotals } from "./billTotals";

export type Collection = { billed: number; received: number; due: number; pct: number | null };

export function collectionOf(bills: Parameters<typeof flatTotals>[0], pays: Parameters<typeof flatTotals>[1]): Collection {
  const t = flatTotals(bills, pays);
  // rounded DOWN, so 99.6% never reads as 100%; nothing billed = no percentage
  const pct = t.billed > 0 ? Math.max(0, Math.min(100, Math.floor((t.received / t.billed) * 100))) : null;
  return { ...t, pct };
}
