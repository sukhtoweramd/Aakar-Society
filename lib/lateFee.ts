// Late fee maths (4 Dec 2026). No database or browser code here, so tests can load it.
// Rules chosen by the committee (4 Dec 2026): the society picks interest per month, a fixed fee, or both;
// the app only PROPOSES the fee and a committee login approves (posts) or waives it. Nothing is posted by itself.
//  - Only standard MAINTENANCE bills of the owner earn a late fee (not one-off bills, booking invoices to tenants,
//    arrears carried over, or an earlier late-fee bill: no interest on interest).
//  - The fee starts the day after due date + grace days.
//  - Interest = percent per month x the part of the bill still unpaid, for every month STARTED after that day (simple, not compounding).
//  - A fixed fee is charged once per bill.
//  - Both = the two added together.
//  - A fee already posted, or waived, is not proposed again; later months add only the new part.
// Whether a rate is allowed is for the society's bye-laws / auditor: the app does not check it.

export type LateFeeMode = "off" | "percent" | "fixed" | "both";
export type LateFeeRule = { mode: LateFeeMode; percent: number; fixed: number; graceDays: number };
export const LATE_FEE_MODES: { id: LateFeeMode; name: string }[] = [
  { id: "off", name: "Off (no late fee)" }, { id: "percent", name: "Interest % per month" },
  { id: "fixed", name: "Fixed fee per bill" }, { id: "both", name: "Interest % and fixed fee together" },
];
export const MAX_PERCENT = 10;      // per month; guards a typing mistake, not a legal limit
export const MAX_GRACE_DAYS = 365;

const num = (n: any) => { const x = Number(n); return Number.isFinite(x) ? x : 0; };
export const round2 = (n: number) => Math.round(n * 100) / 100;

/** The rule as saved on billing_settings (columns late_fee_*); anything unreadable or missing = off. */
export function ruleOf(s?: { late_fee_mode?: any; late_fee_percent?: any; late_fee_fixed?: any; late_fee_grace_days?: any } | null): LateFeeRule {
  const mode = (["percent", "fixed", "both"] as string[]).includes(String(s?.late_fee_mode)) ? (s!.late_fee_mode as LateFeeMode) : "off";
  const percent = Math.min(MAX_PERCENT, Math.max(0, num(s?.late_fee_percent)));
  const fixed = Math.max(0, num(s?.late_fee_fixed));
  const graceDays = Math.min(MAX_GRACE_DAYS, Math.max(0, Math.floor(num(s?.late_fee_grace_days))));
  return { mode, percent, fixed, graceDays };
}
/** Is the rule able to produce a fee at all? */
export const ruleActive = (r: LateFeeRule) =>
  r.mode === "percent" ? r.percent > 0 : r.mode === "fixed" ? r.fixed > 0 : r.mode === "both" ? r.percent > 0 || r.fixed > 0 : false;
/** Plain words for the committee and members. */
export function ruleWords(r: LateFeeRule): string {
  if (!ruleActive(r)) return "No late fee.";
  const parts: string[] = [];
  if ((r.mode === "percent" || r.mode === "both") && r.percent > 0) parts.push(`${r.percent}% a month on the unpaid amount`);
  if ((r.mode === "fixed" || r.mode === "both") && r.fixed > 0) parts.push(`₹${r.fixed} once per bill`);
  return `${parts.join(" plus ")}, starting ${r.graceDays > 0 ? `${r.graceDays} day${r.graceDays === 1 ? "" : "s"} after the due date` : "the day after the due date"}.`;
}

// ---- dates (YYYY-MM-DD strings; no time zones) ----
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return { y, m, d }; };
const pad = (n: number) => String(n).padStart(2, "0");
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export function addDaysIso(s: string, n: number): string { const { y, m, d } = parse(s); const t = new Date(Date.UTC(y, m - 1, d + n)); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; }
/** s plus k calendar months, the day kept (or the month's last day when it is shorter). */
export function addMonthsIso(s: string, k: number): string {
  const { y, m, d } = parse(s); const idx = y * 12 + (m - 1) + k; const yy = Math.floor(idx / 12); const mm = (idx % 12) + 1;
  return `${yy}-${pad(mm)}-${pad(Math.min(d, daysIn(yy, mm)))}`;
}

/** The first day a fee can count: the day after due date + grace days. null when the bill has no due date. */
export function feeStartsOn(dueDate: string | null | undefined, graceDays: number): string | null {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return null;
  return addDaysIso(dueDate, Math.max(0, graceDays) + 1);
}
/** Months STARTED since the first fee day, as on a date: 0 before it; the first day itself starts month 1; a month later starts month 2 ... */
export function monthsOverdue(startsOn: string, asOn: string): number {
  if (asOn < startsOn) return 0;
  let k = 0;
  while (addMonthsIso(startsOn, k + 1) <= asOn && k < 600) k++;
  return k + 1;
}

export type FeeBill = {
  id: string; bill_no: string; flat_id: string; kind: string; status: string; amount: number | string; due_date: string | null;
  tenant_bill?: boolean | null; late_fee_for?: string | null; late_fee_months?: number | null; late_fee_waived?: number | string | null;
};
export type FeePayment = { bill_id: string; amount: number | string; status: string };
export type FeeProposal = {
  billId: string; billNo: string; flatId: string; startsOn: string; months: number; unpaid: number;
  interest: number; fixed: number; totalDue: number; alreadyCharged: number; alreadyWaived: number; amount: number;
};

/** Does this bill earn a late fee at all? */
export const earnsLateFee = (b: FeeBill) => b.kind === "maintenance" && b.status === "active" && !b.tenant_bill && !b.late_fee_for;

/** One proposal for one bill, or null when nothing is to be proposed. */
export function proposalFor(b: FeeBill, pays: FeePayment[], all: FeeBill[], rule: LateFeeRule, asOn: string): FeeProposal | null {
  if (!ruleActive(rule) || !earnsLateFee(b)) return null;
  const startsOn = feeStartsOn(b.due_date, rule.graceDays);
  if (!startsOn) return null;
  const months = monthsOverdue(startsOn, asOn);
  if (months < 1) return null;
  const paid = pays.filter((p) => p.bill_id === b.id && p.status === "active").reduce((n, p) => n + num(p.amount), 0);
  const unpaid = round2(num(b.amount) - paid);
  if (unpaid <= 0) return null;
  const interest = rule.mode === "percent" || rule.mode === "both" ? Math.round((unpaid * rule.percent / 100) * months) : 0;
  const fixed = rule.mode === "fixed" || rule.mode === "both" ? Math.round(rule.fixed) : 0;
  const totalDue = interest + fixed;
  const alreadyCharged = all.filter((x) => x.late_fee_for === b.id && x.status === "active").reduce((n, x) => n + num(x.amount), 0);
  const alreadyWaived = num(b.late_fee_waived);
  const amount = Math.round(totalDue - alreadyCharged - alreadyWaived);
  if (amount <= 0) return null;
  return { billId: b.id, billNo: b.bill_no, flatId: b.flat_id, startsOn, months, unpaid, interest, fixed, totalDue, alreadyCharged, alreadyWaived, amount };
}

/** All proposals as on a date, largest first. */
export function proposals(bills: FeeBill[], pays: FeePayment[], rule: LateFeeRule, asOn: string): FeeProposal[] {
  return bills.map((b) => proposalFor(b, pays, bills, rule, asOn)).filter((x): x is FeeProposal => !!x).sort((a, b) => b.amount - a.amount);
}

/** The line written on the late-fee bill. */
export function feeLineText(p: FeeProposal, rule: LateFeeRule): string {
  const bits: string[] = [];
  if (p.interest > 0) bits.push(`interest ${rule.percent}% a month`);
  if (p.fixed > 0) bits.push("fixed fee");
  return `Late fee on bill ${p.billNo} (${bits.join(" + ")}; ${p.months} month${p.months === 1 ? "" : "s"} overdue from ${p.startsOn})`;
}
