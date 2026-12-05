import { test } from "node:test";
import assert from "node:assert/strict";
import { flatGlance, isUpcoming } from "../lib/glance";

test("flatGlance counts flats, rented flats and flats with no owner name", () => {
  const g = flatGlance([
    { id: "A101", owner_name: "Asha", occupancy: "owner" },
    { id: "A102", owner_name: " ", occupancy: "tenant" },
    { id: "A103", owner_name: null },
  ]);
  assert.deepEqual(g, { total: 3, rented: 1, ownerMissing: 2 });
  assert.deepEqual(flatGlance([]), { total: 0, rented: 0, ownerMissing: 0 });
});

test("isUpcoming: end date, else the date; today counts; junk does not", () => {
  const T = "2026-12-05";
  assert.equal(isUpcoming({ event_date: "2026-12-05" }, T), true);
  assert.equal(isUpcoming({ event_date: "2026-12-04" }, T), false);
  assert.equal(isUpcoming({ event_date: "2026-12-01", end_date: "2026-12-06" }, T), true);
  assert.equal(isUpcoming({ event_date: null }, T), false);
  assert.equal(isUpcoming({ event_date: "soon" }, T), false);
});
