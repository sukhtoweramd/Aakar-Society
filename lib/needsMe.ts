// Committee home "needs you" cards (5 Dec 2026). Pure (no database or browser code), so tests can load it.
// The counts come from usePending (complaints, bookings, letters, payments ...) plus two extras read when the home opens
// (late fees waiting for approval, polls past their last day). A card exists only while its count is above 0.
import type { PendingParts } from "./pendingTotals";

export type NeedExtra = { lateFees: number; pollsToClose: number };
export type NeedCard = {
  key: string;
  count: number;
  label: string;      // what is waiting
  hint: string;       // one line: what to do
  action: string;     // button word
  tone: "red" | "amber";  // red = a decision waits for the committee; amber = a set-up reminder
  tab: string;        // screen to open
  view?: string;      // sub-view of that screen (lib/viewHint.ts)
};

const n = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);
const plural = (c: number, one: string, many: string) => (c === 1 ? one : many);

/** Cards in the order a committee member should look at them: money first, then members' requests, then reminders. */
export function needCards(parts: Partial<PendingParts> | null | undefined, extra?: Partial<NeedExtra> | null): NeedCard[] {
  const p = parts || {}, x = extra || {};
  const all: NeedCard[] = [
    { key: "payments", count: n(p.payments), label: "Payments to verify", hint: "Members say they have paid. Check and issue receipts.", action: "VERIFY", tone: "red", tab: "BILLING", view: "VERIFY PAYMENTS" },
    { key: "complaints", count: n(p.complaints), label: plural(n(p.complaints), "Open complaint", "Open complaints"), hint: "Not closed yet.", action: "OPEN", tone: "red", tab: "COMMITTEE", view: "COMPLAINTS" },
    { key: "bookings", count: n(p.bookings), label: plural(n(p.bookings), "Booking request", "Booking requests"), hint: "Waiting for approval.", action: "DECIDE", tone: "red", tab: "COMMITTEE", view: "BOOKINGS" },
    { key: "letters", count: n(p.letters), label: plural(n(p.letters), "Letter request", "Letter requests"), hint: "Asked for by members, not issued yet.", action: "OPEN", tone: "red", tab: "COMMITTEE", view: "LETTERS" },
    { key: "latefees", count: n(x.lateFees), label: plural(n(x.lateFees), "Late fee proposed", "Late fees proposed"), hint: "Approve or waive. Nothing is posted by itself.", action: "REVIEW", tone: "red", tab: "BILLING", view: "LATE FEES" },
    { key: "minutes", count: n(p.minutes), label: plural(n(p.minutes), "Overdue action point", "Overdue action points"), hint: "From committee meetings.", action: "OPEN", tone: "red", tab: "COMMITTEE", view: "MINUTES" },
    { key: "amc", count: n(p.amc), label: plural(n(p.amc), "AMC to renew", "AMCs to renew"), hint: "Contract expiring or expired.", action: "OPEN", tone: "red", tab: "COMMITTEE", view: "AMC CONTRACTS" },
    { key: "polls", count: n(x.pollsToClose), label: plural(n(x.pollsToClose), "Poll past its last day", "Polls past their last day"), hint: "Close it so the result is final.", action: "CLOSE", tone: "red", tab: "COMMITTEE", view: "POLLS" },
    { key: "areas", count: n(p.unassigned), label: plural(n(p.unassigned), "Area with nobody responsible", "Areas with nobody responsible"), hint: "Complaints for it have no holder.", action: "ASSIGN", tone: "amber", tab: "COMMITTEE", view: "RESPONSIBILITIES" },
  ];
  return all.filter((c) => c.count > 0);
}

/** Sum of the red cards (the amber reminder is not counted, like the red number on the COMMITTEE button). */
export const needTotal = (cards: NeedCard[]) => cards.filter((c) => c.tone === "red").reduce((s, c) => s + c.count, 0);

/** Short line above the cards. */
export function needSummary(cards: NeedCard[]): string {
  const t = needTotal(cards);
  if (t > 0) return `${t} ${plural(t, "item needs", "items need")} you`;
  return cards.length ? "Only reminders" : "Nothing is waiting for you";
}

/** Polls still marked open although their last day has passed (status "open", closes_on before today). */
export function pollsPastLastDay(rows: { status: string; closes_on?: string | null }[] | null | undefined, todayIso: string): number {
  return (rows || []).filter((r) => r.status === "open" && !!r.closes_on && String(r.closes_on) < todayIso).length;
}
