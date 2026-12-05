import { test } from "node:test";
import assert from "node:assert/strict";
import { needCards, needSummary, needTotal, pollsPastLastDay } from "../lib/needsMe";
import { noPending } from "../lib/pendingTotals";

test("nothing waiting = no cards and a calm summary", () => {
  assert.deepEqual(needCards(noPending, { lateFees: 0, pollsToClose: 0 }), []);
  assert.deepEqual(needCards(null, null), []);
  assert.equal(needSummary([]), "Nothing is waiting for you");
});

test("a card exists only while its count is above 0; junk counts are ignored", () => {
  const c = needCards({ ...noPending, payments: 3, complaints: 1, letters: Number.NaN as any, bookings: -2 as any });
  assert.deepEqual(c.map((x) => x.key), ["payments", "complaints"]);
  assert.equal(c[1].label, "Open complaint");               // singular
  assert.equal(needCards({ ...noPending, complaints: 2 })[0].label, "Open complaints");
});

test("order: money first, then members' requests, then reminders", () => {
  const c = needCards({ complaints: 1, bookings: 1, amc: 1, minutes: 1, letters: 1, payments: 1, unassigned: 1 }, { lateFees: 1, pollsToClose: 1 });
  assert.deepEqual(c.map((x) => x.key), ["payments", "complaints", "bookings", "letters", "latefees", "minutes", "amc", "polls", "areas"]);
});

test("each card opens a screen that exists, with the sub-view its screen uses", () => {
  const c = needCards({ complaints: 1, bookings: 1, amc: 1, minutes: 1, letters: 1, payments: 1, unassigned: 1 }, { lateFees: 1, pollsToClose: 1 });
  const by = Object.fromEntries(c.map((x) => [x.key, x]));
  assert.deepEqual([by.payments.tab, by.payments.view], ["BILLING", "VERIFY PAYMENTS"]);
  assert.deepEqual([by.latefees.tab, by.latefees.view], ["BILLING", "LATE FEES"]);
  for (const k of ["complaints", "bookings", "letters", "minutes", "amc", "areas"]) assert.equal(by[k].tab, "COMMITTEE");
  assert.deepEqual(["COMPLAINTS", "BOOKINGS", "LETTERS", "MINUTES", "AMC CONTRACTS", "RESPONSIBILITIES"], [by.complaints, by.bookings, by.letters, by.minutes, by.amc, by.areas].map((x) => x.view));
  assert.deepEqual([by.polls.tab, by.polls.view], ["NEWPOLL", undefined]);   // NEW POLL is its own top tab since PR 205
});

test("the amber reminder is not counted in the total, like the red number on the COMMITTEE button", () => {
  const only = needCards({ ...noPending, unassigned: 4 });
  assert.equal(needTotal(only), 0);
  assert.equal(needSummary(only), "Only reminders");
  const both = needCards({ ...noPending, unassigned: 4, payments: 2, letters: 1 });
  assert.equal(needTotal(both), 3);
  assert.equal(needSummary(both), "3 items need you");
  assert.equal(needSummary(needCards({ ...noPending, payments: 1 })), "1 item needs you");
});

test("polls past their last day: only polls still marked open", () => {
  const rows = [
    { status: "open", closes_on: "2026-12-01" }, { status: "open", closes_on: "2026-12-05" }, { status: "open", closes_on: null },
    { status: "closed", closes_on: "2026-11-01" }, { status: "draft", closes_on: "2026-11-01" },
  ];
  assert.equal(pollsPastLastDay(rows, "2026-12-05"), 1);   // the poll whose last day is today is still open
  assert.equal(pollsPastLastDay(rows, "2026-12-06"), 2);
  assert.equal(pollsPastLastDay(null, "2026-12-05"), 0);
});
