// Adult consent by the adult (LG_06, PR 2). Sample data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memberKind, itemsOnFile, normaliseItems, askError, secretFromParam, consentUrl, withdrawUrl, whatsappUrl, askMessage, describeDevice, requestState, requestText, latestByMember, itemsText, type ConsentRequestRow } from "../lib/consentRules";

const on = new Date(2026, 11, 2);
const adult = { name: "Asha Shah", dob: "1980-05-01", mobile: "9000000000" };

test("kinds of member", () => {
  assert.equal(memberKind({ is_head: true }, on), "head");
  assert.equal(memberKind({ dob: "2015-01-01" }, on), "minor");
  assert.equal(memberKind({ age: 40 }, on), "adult");
  assert.equal(memberKind({}, on), "unknown");
});
test("items follow what is on file and the name comes first", () => {
  assert.deepEqual(itemsOnFile({ name: "A" }), ["name"]);
  assert.deepEqual(itemsOnFile({ ...adult, occupation: "Doctor" }), ["name", "mobile", "birthday", "business"]);
  assert.deepEqual(normaliseItems(["business", "mobile", "x", "mobile"]), ["name", "mobile", "business"]);
  assert.deepEqual(normaliseItems([]), []);
});
test("early check for asking", () => {
  assert.equal(askError(adult, ["name", "mobile"], on), null);
  assert.match(askError(adult, [], on)!, /Choose/);
  assert.match(askError({ is_head: true }, ["name"], on)!, /head/);
  assert.match(askError({ dob: "2015-01-01" }, ["name"], on)!, /under 18/);
  assert.match(askError({}, ["name"], on)!, /date of birth or age/);
  assert.match(askError({ age: 40 }, ["mobile"], on)!, /mobile/);
  assert.match(askError({ age: 40, mobile: "1" }, ["business"], on)!, /business/);
});
test("secret in the address must be 64 hex characters", () => {
  const ok = "a".repeat(64);
  assert.equal(secretFromParam(ok), ok);
  assert.equal(secretFromParam("A".repeat(64)), null);
  assert.equal(secretFromParam("abc"), null);
  assert.equal(secretFromParam(undefined), null);
  assert.equal(consentUrl("https://x.app/", ok), `https://x.app/consent/${ok}`);
  assert.equal(withdrawUrl("https://x.app", ok), `https://x.app/consent/withdraw/${ok}`);
});
test("the shared message holds only first name, society and link", () => {
  const m = askMessage("Asha Shah", "Sample Gardens", "https://x.app/consent/1");
  assert.match(m, /^Hello Asha,/);
  assert.ok(!/mobile|birthday|business/i.test(m));
  assert.ok(whatsappUrl(m).startsWith("https://wa.me/?text="));
});
test("device text never holds an address", () => {
  assert.equal(describeDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17.0 Mobile Safari/604.1"), "iPhone, Safari");
  assert.equal(describeDevice("Mozilla/5.0 (Linux; Android 14; Pixel) Chrome/120 Mobile Safari/537.36"), "Android phone, Chrome");
  assert.equal(describeDevice(""), "Unknown device");
});
const row = (o: Partial<ConsentRequestRow>): ConsentRequestRow => ({ id: "1", member_id: "m1", kind: "link", status: "pending", items_asked: ["name"], items_agreed: null, created_at: "2026-12-01T10:00:00Z", expires_at: "2026-12-08T10:00:00Z", decided_at: null, ...o });
test("request states and wording", () => {
  assert.equal(requestState(row({}), on), "waiting");
  assert.equal(requestState(row({ expires_at: "2026-12-01T11:00:00Z" }), on), "expired");
  assert.equal(requestState(row({ status: "agreed" }), on), "agreed");
  assert.equal(requestState(row({ status: "declined" }), on), "declined");
  assert.equal(requestState(row({ status: "revoked" }), on), "withdrawn");
  assert.equal(requestState(row({ status: "superseded" }), on), "replaced");
  assert.match(requestText(row({ status: "agreed", kind: "paper", paper_ref: "F-12", items_agreed: ["mobile"] }), on), /paper form \(F-12\): name, mobile/);
  assert.match(requestText(row({ status: "declined" }), on), /Nothing is shown/);
  assert.equal(itemsText(null), "nothing");
});
test("latest request per person", () => {
  const l = latestByMember([row({ id: "a" }), row({ id: "b", created_at: "2026-12-02T10:00:00Z" }), row({ id: "c", member_id: "m2" })]);
  assert.equal(l.m1.id, "b");
  assert.equal(l.m2.id, "c");
});

import { groupsOnFile, itemsForGroups, groupsOfItems, groupsText } from "../lib/consentRules";
test("two ticks map onto the four database items", () => {
  const all = itemsOnFile({ ...adult, occupation: "Doctor" });
  assert.deepEqual(groupsOnFile({ name: "A" }), ["personal"]);
  assert.deepEqual(groupsOnFile({ ...adult, occupation: "Doctor" }), ["personal", "business"]);
  assert.deepEqual(itemsForGroups(["personal"], all), ["name", "mobile", "birthday"]);
  assert.deepEqual(itemsForGroups(["personal"], ["name"]), ["name"]);
  assert.deepEqual(itemsForGroups(["business"], all), ["name", "business"]);
  assert.deepEqual(itemsForGroups(["personal", "business"], all), ["name", "mobile", "birthday", "business"]);
  assert.deepEqual(itemsForGroups(["business"], ["name", "mobile"]), []); // nothing to share when no business details are on file
  assert.deepEqual(itemsForGroups([], all), []);
});
test("items map back to groups and words", () => {
  assert.deepEqual(groupsOfItems(["name"]), ["personal"]);
  assert.deepEqual(groupsOfItems(["name", "mobile", "business"]), ["personal", "business"]);
  assert.deepEqual(groupsOfItems(["business"]), ["business"]);
  assert.equal(groupsText(["personal", "business"]), "personal details and business details");
  assert.equal(groupsText([]), "nothing");
});
