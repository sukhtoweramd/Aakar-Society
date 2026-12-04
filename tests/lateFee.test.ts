import { test } from "node:test";
import assert from "node:assert/strict";
import { addMonthsIso, feeStartsOn, monthsOverdue, proposalFor, proposals, ruleOf, ruleWords, ruleActive, type FeeBill } from "../lib/lateFee";

const bill = (o: Partial<FeeBill> = {}): FeeBill => ({ id: "b1", bill_no: "A001", flat_id: "A101", kind: "maintenance", status: "active", amount: 10000, due_date: "2026-10-31", ...o });
const both = ruleOf({ late_fee_mode: "both", late_fee_percent: 2, late_fee_fixed: 100, late_fee_grace_days: 10 });

test("rule: anything unreadable is off, values are clamped", () => {
  assert.equal(ruleOf(null).mode, "off");
  assert.equal(ruleOf({ late_fee_mode: "weird" }).mode, "off");
  const r = ruleOf({ late_fee_mode: "percent", late_fee_percent: 99, late_fee_grace_days: -4 });
  assert.equal(r.percent, 10); assert.equal(r.graceDays, 0);
  assert.equal(ruleActive(ruleOf({ late_fee_mode: "percent", late_fee_percent: 0 })), false);
  assert.equal(ruleActive(both), true);
});

test("dates: fee starts the day after due date + grace; months count when STARTED", () => {
  assert.equal(feeStartsOn("2026-10-31", 10), "2026-11-11");
  assert.equal(feeStartsOn(null, 10), null);
  assert.equal(addMonthsIso("2026-01-31", 1), "2026-02-28");
  assert.equal(monthsOverdue("2026-11-11", "2026-11-10"), 0);
  assert.equal(monthsOverdue("2026-11-11", "2026-11-11"), 1);
  assert.equal(monthsOverdue("2026-11-11", "2026-12-10"), 1);
  assert.equal(monthsOverdue("2026-11-11", "2026-12-11"), 2);
  assert.equal(monthsOverdue("2026-11-11", "2027-02-11"), 4);
});

test("percent + fixed together; fixed once, interest per started month on the unpaid part", () => {
  const p = proposalFor(bill(), [], [bill()], both, "2026-12-15")!;     // starts 11 Nov; 11 Dec starts month 2
  assert.equal(p.months, 2); assert.equal(p.interest, 400); assert.equal(p.fixed, 100); assert.equal(p.amount, 500);
  const half = proposalFor(bill(), [{ bill_id: "b1", amount: 5000, status: "active" }], [bill()], both, "2026-12-15")!;
  assert.equal(half.unpaid, 5000); assert.equal(half.interest, 200); assert.equal(half.amount, 300);
});

test("modes: percent only, fixed only, off", () => {
  assert.equal(proposalFor(bill(), [], [bill()], ruleOf({ late_fee_mode: "percent", late_fee_percent: 1.5 }), "2026-11-05")!.amount, 150);
  assert.equal(proposalFor(bill(), [], [bill()], ruleOf({ late_fee_mode: "fixed", late_fee_fixed: 250, late_fee_grace_days: 0 }), "2026-12-30")!.amount, 250);
  assert.equal(proposalFor(bill(), [], [bill()], ruleOf({ late_fee_mode: "off" }), "2030-01-01"), null);
});

test("nothing proposed: inside grace, fully paid, no due date, cancelled", () => {
  assert.equal(proposalFor(bill(), [], [bill()], both, "2026-11-10"), null);
  assert.equal(proposalFor(bill(), [{ bill_id: "b1", amount: 10000, status: "active" }], [bill()], both, "2027-03-01"), null);
  assert.equal(proposalFor(bill({ due_date: null }), [], [bill({ due_date: null })], both, "2027-03-01"), null);
  assert.equal(proposalFor(bill({ status: "cancelled" }), [], [], both, "2027-03-01"), null);
  // a cancelled payment does not count as paid
  assert.ok(proposalFor(bill(), [{ bill_id: "b1", amount: 10000, status: "cancelled" }], [bill()], both, "2026-12-15"));
});

test("only owners' maintenance bills earn a fee: not other bills, tenant bills, or a late-fee bill (no interest on interest)", () => {
  for (const b of [bill({ kind: "other" }), bill({ tenant_bill: true }), bill({ late_fee_for: "b0" })]) assert.equal(proposalFor(b, [], [b], both, "2027-03-01"), null);
});

test("a fee already posted or waived is not proposed again; later months add only the new part", () => {
  const posted = bill({ id: "lf1", bill_no: "O001", kind: "other", late_fee_for: "b1", amount: 500, due_date: "2026-12-15" });
  const src = bill();
  assert.equal(proposalFor(src, [], [src, posted], both, "2026-12-15"), null);             // same month: nothing new
  const next = proposalFor(src, [], [src, posted], both, "2027-01-15")!;                    // month 3: 600 + 100 - 500
  assert.equal(next.months, 3); assert.equal(next.amount, 200);
  const waivedSrc = bill({ late_fee_waived: 500 });
  assert.equal(proposalFor(waivedSrc, [], [waivedSrc], both, "2026-12-15"), null);
  assert.equal(proposalFor(waivedSrc, [], [waivedSrc], both, "2027-01-15")!.amount, 200);
  // a cancelled late-fee bill no longer counts as charged
  const cancelled = { ...posted, status: "cancelled" };
  assert.equal(proposalFor(src, [], [src, cancelled], both, "2026-12-15")!.amount, 500);
});

test("proposals: largest first, only bills that need one", () => {
  const a = bill({ id: "a", bill_no: "A", amount: 1000 }), b = bill({ id: "b", bill_no: "B", amount: 9000 }), c = bill({ id: "c", bill_no: "C", due_date: "2027-06-01" });
  const r = ruleOf({ late_fee_mode: "percent", late_fee_percent: 2 });
  assert.deepEqual(proposals([a, b, c], [], r, "2026-12-15").map((x) => x.billNo), ["B", "A"]);
});

test("words", () => {
  assert.equal(ruleWords(ruleOf(null)), "No late fee.");
  assert.match(ruleWords(both), /2% a month on the unpaid amount plus ₹100 once per bill, starting 10 days after the due date\./);
});
