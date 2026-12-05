import { test } from "node:test";
import assert from "node:assert/strict";
import { TABS, RESIDENT_TABS } from "../app/ledger/ctx";
import { deskGroups, niceLabel } from "../lib/deskMenu";
import { collectionOf } from "../lib/collection";

const keys = (g: ReturnType<typeof deskGroups>) => g.flatMap((x) => x.items.map((i) => i.key));

test("labels read as words, not capitals", () => {
  assert.equal(niceLabel("POLL RESULT"), "Poll result");
  assert.equal(niceLabel("BILLING"), "Billing");
  assert.equal(niceLabel(""), "");
});

test("committee menu: workspace and society groups, MY FLAT only when the login is linked to a flat, no duplicate entries", () => {
  const withFlat = deskGroups({ kind: "committee", homeFlat: true, allowed: [] });
  assert.deepEqual(withFlat.map((g) => g.title), ["Personal flat", "Committee workspace", "Society & community"]);
  assert.deepEqual(withFlat[0].items.map((i) => i.key), ["MYFLAT"]);
  const without = deskGroups({ kind: "committee", homeFlat: false, allowed: [] });
  assert.deepEqual(without.map((g) => g.title), ["Committee workspace", "Society & community"]);
  const k = keys(withFlat);
  assert.equal(new Set(k).size, k.length);
  for (const must of ["BILLING", "COMMITTEE", "ADMIN", "REPORTS", "NEWPOLL", "POLLS"]) assert.ok(k.includes(must), must);
  assert.equal(withFlat[2].items.find((i) => i.key === "POLLS")!.label, "Poll result");
  for (const g of withFlat) for (const i of g.items) if (i.tab) assert.ok((TABS as readonly string[]).includes(i.tab), i.tab);
});

test("member menu: My flat plus only the society screens that are open; never a committee screen", () => {
  const g = deskGroups({ kind: "member", homeFlat: true, allowed: ["NOTICES", "EVENTS", "DETAIL"] });
  assert.deepEqual(g.map((x) => x.title), ["Personal flat", "Society & community"]);
  assert.deepEqual(g[0].items.map((i) => [i.key, i.tab]), [["DETAIL", "DETAIL"]]);
  assert.deepEqual(g[1].items.map((i) => i.key), ["NOTICES", "EVENTS"]);
  const all = keys(deskGroups({ kind: "member", homeFlat: true, allowed: RESIDENT_TABS }));
  for (const never of ["BILLING", "COMMITTEE", "ADMIN", "REPORTS", "NEWPOLL"]) assert.ok(!all.includes(never), never);
  assert.deepEqual(deskGroups({ kind: "member", homeFlat: true, allowed: [] }).map((x) => x.title), ["Personal flat"]);
});

test("tenant menu: only the screens opened to tenants", () => {
  const all = keys(deskGroups({ kind: "tenant", homeFlat: false, allowed: RESIDENT_TABS }));
  assert.deepEqual(all.sort(), ["CONTACTS", "COVER", "DETAIL", "EVENTS", "NOTICES"]);
});

test("collection: received against billed, owner bills only, rounded down, none when nothing is billed", () => {
  const bills = [
    { id: "1", flat_id: "A101", status: "active", amount: 1000, tenant_bill: false },
    { id: "2", flat_id: "A102", status: "active", amount: 1000, tenant_bill: false },
    { id: "3", flat_id: "A101", status: "active", amount: 500, tenant_bill: true },      // tenant booking invoice: not counted
    { id: "4", flat_id: "A101", status: "cancelled", amount: 700, tenant_bill: false },  // cancelled: not counted
  ] as any[];
  const pays = [
    { bill_id: "1", status: "active", amount: 1000 }, { bill_id: "2", status: "active", amount: 996 },
    { bill_id: "3", status: "active", amount: 500 }, { bill_id: "2", status: "cancelled", amount: 4 },
  ] as any[];
  const c = collectionOf(bills, pays);
  assert.deepEqual([c.billed, c.received, c.due, c.pct], [2000, 1996, 4, 99]);   // 99.8% shows as 99, never 100
  assert.equal(collectionOf([], []).pct, null);
  assert.equal(collectionOf(bills, []).pct, 0);
});
