// Family privacy per person (LG_03, 29 Nov 2026). Sample data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { safeSharingMode, switchesOf, withCascade, isMinor, basisChoices, defaultBasis, sharingError, describeSharing, logText, anyShared } from "../lib/memberSharing";

const on = new Date(2026, 10, 29);
const adult = { dob: "1980-05-01" }, kid = { dob: "2015-05-01" };
const off = { share_name: false, share_mobile: false, share_birthday: false, share_business: false };

test("mode is valid or null", () => {
  assert.equal(safeSharingMode("per_person"), "per_person");
  assert.equal(safeSharingMode("per_flat"), "per_flat");
  assert.equal(safeSharingMode("x"), null);
  assert.equal(safeSharingMode(undefined), null);
});
test("mobile and birthday follow the name", () => {
  assert.deepEqual(withCascade({ ...off, share_mobile: true, share_birthday: true }), off);
  assert.equal(switchesOf({ share_name: false, share_mobile: true }).share_mobile, false);
  assert.equal(anyShared(switchesOf({ share_name: true })), true);
});
test("minors can only be decided by a guardian", () => {
  assert.equal(isMinor(kid, on), true);
  assert.deepEqual(basisChoices({ ...kid }, on), ["guardian"]);
  assert.deepEqual(basisChoices({ ...adult, is_head: true }, on), ["self"]);
  assert.deepEqual(basisChoices({ ...adult }, on), []); // another adult: only by their own link or a paper form
  assert.deepEqual(basisChoices({}, on), []); // unknown age
  assert.equal(defaultBasis({ ...adult, is_head: true, sharing_basis: "guardian" }, on), "self");
});
test("early check mirrors the database", () => {
  const sw = { ...off, share_name: true };
  assert.equal(sharingError(adult, off, null, on), null);
  assert.match(sharingError(adult, sw, null, on)!, /who agreed/);
  assert.match(sharingError(adult, sw, "self", on)!, /head/);
  assert.match(sharingError(adult, sw, "adult_agreed", on)!, /that adult/);
  assert.match(sharingError(adult, sw, "guardian", on)!, /under 18/);
  assert.equal(sharingError(kid, sw, "guardian", on), null);
  assert.match(sharingError(kid, { ...sw, share_mobile: true }, "guardian", on)!, /only the name/);
  assert.equal(sharingError({ ...adult, is_head: true }, { ...sw, share_birthday: true }, "self", on), null);
  assert.match(sharingError({ is_head: true }, { ...sw, share_birthday: true }, "self", on)!, /date of birth/);
  assert.match(sharingError({}, sw, "guardian", on)!, /under 18/);
});
test("words", () => {
  assert.equal(describeSharing({}), "Private");
  assert.equal(describeSharing({ share_name: true, share_mobile: true }), "Shared: name, mobile");
  const base = { id: "1", member_id: null, flat_id: "A101", member_name: "X", changed_by_label: null, changed_by_role: null, basis: "adult_agreed", before_state: { name: false }, after_state: { name: true }, at: "" };
  assert.equal(logText({ ...base, action: "switched_on" }), "Switched ON: name • an adult who agreed through a link");
  assert.equal(logText({ ...base, action: "flat_tick_off", basis: null }), "Flat tick OFF");
});
test("log shows how a change was made", () => {
  const base = { id: "1", member_id: null, flat_id: "A101", member_name: "X", changed_by_label: null, changed_by_role: null, basis: "adult_agreed", before_state: { name: false }, after_state: { name: true }, at: "", action: "switched_on" as const };
  assert.equal(logText({ ...base, via: "consent_link", device: "iPhone, Safari" }), "Switched ON: name • an adult who agreed through a link • by the person's own link • iPhone, Safari");
  assert.match(logText({ ...base, action: "switched_off", basis: null, before_state: { name: true }, after_state: { name: false }, via: "consent_withdraw" }), /withdrawn by the person/);
});
