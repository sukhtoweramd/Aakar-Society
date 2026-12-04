import { test } from "node:test";
import assert from "node:assert/strict";
import { draftProblems, effectiveState, resultRows, turnoutText, openText, type PollOption } from "../lib/polls";

const opts: PollOption[] = [{ id: "a", poll_id: "p", label: "Yes", sort_order: 1 }, { id: "b", poll_id: "p", label: "No", sort_order: 2 }, { id: "c", poll_id: "p", label: "Later", sort_order: 3 }];

test("an open poll past its last day counts as closed; drafts and closed stay as they are", () => {
  assert.equal(effectiveState({ status: "open", closes_on: "2026-12-04" }, "2026-12-04"), "open");
  assert.equal(effectiveState({ status: "open", closes_on: "2026-12-03" }, "2026-12-04"), "closed");
  assert.equal(effectiveState({ status: "open", closes_on: null }, "2030-01-01"), "open");
  assert.equal(effectiveState({ status: "draft", closes_on: "2020-01-01" }, "2026-12-04"), "draft");
});

test("draft problems", () => {
  assert.deepEqual(draftProblems("Hall timing", "", ["7 pm", "8 pm"], "", "2026-12-04"), []);
  assert.ok(draftProblems("Hi", "", ["a", "b"], "", "2026-12-04").length === 1);
  assert.ok(draftProblems("Hall timing", "", ["only one"], "", "2026-12-04").some((m) => /at least 2/.test(m)));
  assert.ok(draftProblems("Hall timing", "", ["a", "A"], "", "2026-12-04").some((m) => /same/.test(m)));
  assert.ok(draftProblems("Hall timing", "", Array.from({ length: 9 }, (_, i) => "o" + i), "", "2026-12-04").some((m) => /At most 8/.test(m)));
  assert.ok(draftProblems("Hall timing", "", ["a", "b"], "2026-12-01", "2026-12-04").some((m) => /past/.test(m)));
  assert.deepEqual(draftProblems("Hall timing", "", ["a", "b", ""], "2026-12-04", "2026-12-04"), [], "today is still fine; empty rows are ignored");
});

test("result rows: percent of votes cast, ties lead together, nobody leads at zero", () => {
  const r = resultRows(opts, { a: 30, b: 10, c: 0 });
  assert.deepEqual(r.map((x) => [x.label, x.votes, x.percent, x.leading]), [["Yes", 30, 75, true], ["No", 10, 25, false], ["Later", 0, 0, false]]);
  assert.deepEqual(resultRows(opts, { a: 5, b: 5 }).map((x) => x.leading), [true, true, false]);
  assert.deepEqual(resultRows(opts, null).map((x) => x.leading), [false, false, false]);
});

test("turnout and WhatsApp text", () => {
  assert.equal(turnoutText(41, 90), "41 of 90 flats voted (46%)");
  assert.equal(turnoutText(0, 0), "0 flats voted");
  const t = openText("Sukh Tower", { title: "Hall timing", closes_on: "2026-12-10" }, (s) => s);
  assert.match(t, /Hall timing/); assert.match(t, /One vote per flat, last day 2026-12-10/); assert.doesNotMatch(t, /http/);
});
