// Polls maths and words (4 Dec 2026). No database or browser code, so tests can load it.
// Rules chosen by the committee (4 Dec 2026): one vote per FLAT (a flat login; tenants do not vote), changeable until the poll closes;
// members see counts only after it closes, the committee any time. A poll is an opinion check, NOT a legal vote.
export type PollStatus = "draft" | "open" | "closed";
export type Poll = { id: string; title: string; description: string | null; status: PollStatus; closes_on: string | null; created_at: string; opened_at?: string | null; closed_at?: string | null };
export type PollOption = { id: string; poll_id: string; label: string; sort_order: number };
export type Tally = { closed: boolean; my_option: string | null; flats_total: number; voted: number | null; counts: Record<string, number> | null } | null;

export const MIN_OPTIONS = 2, MAX_OPTIONS = 8, MAX_TITLE = 200, MAX_LABEL = 200, MAX_DESCRIPTION = 2000;
export const POLL_NOTE = "This poll is to hear the members' views. It is not a legal vote: bye-law changes, elections and other formal decisions follow the society's bye-laws.";

/** The state a person sees: an open poll whose last day has passed counts as closed (the database applies the same rule). */
export function effectiveState(p: Pick<Poll, "status" | "closes_on">, todayIso: string): PollStatus {
  if (p.status === "open" && p.closes_on && p.closes_on < todayIso) return "closed";
  return p.status;
}
/** Problems with a draft, in plain words ([] = fine). */
export function draftProblems(title: string, description: string, options: string[], closesOn: string, todayIso: string): string[] {
  const out: string[] = [];
  const t = title.trim(), labels = options.map((o) => o.trim()).filter(Boolean);
  if (t.length < 3) out.push("Write the question (at least 3 letters).");
  if (t.length > MAX_TITLE) out.push(`The question is too long (most ${MAX_TITLE} letters).`);
  if (description.length > MAX_DESCRIPTION) out.push(`The explanation is too long (most ${MAX_DESCRIPTION} letters).`);
  if (labels.length < MIN_OPTIONS) out.push(`Give at least ${MIN_OPTIONS} choices.`);
  if (labels.length > MAX_OPTIONS) out.push(`At most ${MAX_OPTIONS} choices.`);
  if (labels.some((l) => l.length > MAX_LABEL)) out.push(`A choice is too long (most ${MAX_LABEL} letters).`);
  if (new Set(labels.map((l) => l.toLowerCase())).size !== labels.length) out.push("Two choices are the same.");
  if (closesOn && !/^\d{4}-\d{2}-\d{2}$/.test(closesOn)) out.push("The last day is not a date.");
  else if (closesOn && closesOn < todayIso) out.push("The last day is already past.");
  return out;
}
export type ResultRow = { id: string; label: string; votes: number; percent: number; leading: boolean };
/** Rows for the result bars: percent of the votes cast (whole numbers); leading = the most votes (ties all lead; nobody leads at 0). */
export function resultRows(options: PollOption[], counts: Record<string, number> | null | undefined): ResultRow[] {
  const sorted = [...options].sort((a, b) => a.sort_order - b.sort_order);
  const total = sorted.reduce((n, o) => n + Number(counts?.[o.id] || 0), 0);
  const top = Math.max(0, ...sorted.map((o) => Number(counts?.[o.id] || 0)));
  return sorted.map((o) => { const v = Number(counts?.[o.id] || 0); return { id: o.id, label: o.label, votes: v, percent: total ? Math.round((v / total) * 100) : 0, leading: top > 0 && v === top }; });
}
/** One line about turnout, e.g. "41 of 90 flats voted (46%)". */
export function turnoutText(voted: number | null | undefined, flatsTotal: number | null | undefined): string {
  const v = Number(voted || 0), n = Number(flatsTotal || 0);
  return n > 0 ? `${v} of ${n} flats voted (${Math.round((v / n) * 100)}%)` : `${v} flats voted`;
}
/** WhatsApp text the committee can send when a poll opens (no names, no links to personal data). */
export function openText(society: string, p: Pick<Poll, "title" | "closes_on">, dmy: (s: string) => string): string {
  return `${society}: new poll — ${p.title}\n\nPlease vote in the society app (POLLS). One vote per flat${p.closes_on ? `, last day ${dmy(p.closes_on)}` : ""}. You can change your vote until the poll closes.`;
}
