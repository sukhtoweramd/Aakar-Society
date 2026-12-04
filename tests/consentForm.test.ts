// Printable consent form (LG_06 PR 3). Sample data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { consentFormHtml, formPeople, formReference, chunk, FORM_ROWS_PER_PAGE, flatConsentFormHtml, flatFormPeople, FLAT_FORM_ROWS_PER_PAGE } from "../lib/consentForm";

const on = new Date(2026, 11, 3);
const base = { society: "Sample Gardens Co-op", flat: "A101", people: [], date: "3/12/2026" };

test("only adults who are not the head get a form", () => {
  const list = formPeople([
    { name: "Head", is_head: true, age: 50 }, { name: "Asha", relation: "Spouse", dob: "1990-01-01" }, { name: "Kid", dob: "2015-01-01" },
    { name: "Unknown" }, { name: "  ", age: 40 }, { name: "Ravi", relation: "Brother", age: 39 },
  ], on);
  assert.deepEqual(list.map((p) => p.name), ["Asha", "Ravi"]);
});
test("reference holds flat, date and sheet number", () => {
  assert.equal(formReference("a101", "2026-12-03", 2), "A101-261203-2");
  assert.equal(formReference("", "2026-12-03", 1), "BLANK-261203-1");
});
test("five rows per sheet, new sheet after that", () => {
  assert.equal(FORM_ROWS_PER_PAGE, 5);
  assert.equal(chunk([1, 2, 3, 4, 5, 6], 5).length, 2);
  assert.equal(chunk([], 5).length, 1);
  const six = Array.from({ length: 6 }, (_, i) => ({ name: `P${i}`, relation: "" }));
  const html = consentFormHtml({ ...base, people: six }, "2026-12-03");
  assert.equal((html.match(/<section class="sheet/g) || []).length, 2);
  assert.match(html, /A101-261203-1/); assert.match(html, /A101-261203-2/);
});
test("a blank form has five empty rows and no names", () => {
  const html = consentFormHtml({ ...base, flat: "" }, "2026-12-03");
  assert.equal((html.match(/Name:/g) || []).length, 5);
  assert.match(html, /BLANK-261203-1/);
});
test("names and contact are escaped; only names are printed", () => {
  const html = consentFormHtml({ ...base, contact: "Sec <b>x</b>", people: [{ name: "<script>alert(1)</script>", relation: "A&B" }] }, "2026-12-03");
  assert.ok(!html.includes("<script>alert"));
  assert.match(html, /&lt;script&gt;/); assert.match(html, /A&amp;B/); assert.match(html, /Sec &lt;b&gt;x&lt;\/b&gt;/);
  assert.ok(!/mobile number:|\b\d{10}\b/i.test(html));
});

import { readFileSync } from "node:fs";
test("the form can be printed by the head (family list) and the committee (paper consent screen)", () => {
  assert.match(readFileSync("app/ledger/MembersPanel.tsx", "utf8"), /PRINT CONSENT FORM FOR THE ADULTS/);
  const p = readFileSync("app/ledger/PaperConsentPanel.tsx", "utf8");
  assert.match(p, /PRINT BLANK FORM/); assert.match(p, /PRINT FORM WITH THE NAMES OF THIS FLAT/);
});

test("flat form (one tick per flat): head and known adults, not children or unknown ages; names only; escaped; one sheet per six", () => {
  const list = flatFormPeople([
    { name: "Head", is_head: true, age: 50 }, { name: "Asha", relation: "Spouse", dob: "1990-01-01" }, { name: "Kid", dob: "2015-01-01" }, { name: "Unknown" },
  ], on);
  assert.deepEqual(list.map((p) => p.name), ["Head", "Asha"]);
  const seven = Array.from({ length: 7 }, (_, i) => ({ name: `P${i}`, relation: "" }));
  const html = flatConsentFormHtml({ ...base, people: seven }, "2026-12-03");
  assert.equal(FLAT_FORM_ROWS_PER_PAGE, 6);
  assert.equal((html.match(/<section class="sheet/g) || []).length, 2);
  assert.match(html, /2 sheets\./); assert.match(html, /A101-261203-2/);
  assert.match(html, /I do not agree/); assert.match(html, /stay private/); assert.match(html, /Head of family:/);
  assert.ok(!/fully compliant|guarantee/i.test(html));
  const evil = flatConsentFormHtml({ ...base, contact: "Sec <b>x</b>", people: [{ name: "<script>alert(1)</script>", relation: "A&B" }] }, "2026-12-03");
  assert.ok(!evil.includes("<script>alert")); assert.match(evil, /&lt;script&gt;/); assert.match(evil, /Sec &lt;b&gt;x&lt;\/b&gt;/);
  assert.ok(!/mobile number:|\b\d{10}\b/i.test(evil));
});
test("the flat form button shows only when the society uses one tick per flat", () => {
  const m = readFileSync("app/ledger/MembersPanel.tsx", "utf8");
  assert.match(m, /sharingMode === "per_flat"[\s\S]{0,400}PRINT FAMILY CONSENT FORM \(PAPER\)/);
});
