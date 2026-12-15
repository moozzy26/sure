import assert from "node:assert/strict";
import test from "node:test";
import { draftTotals, voiceRows } from "../lib/daybook.ts";

test("one spoken report can describe several visits and spending", () => {
  const rows = voiceRows("Visited Sam for tutoring 150 then visited Jo for 200 then spent 45 on feed", "2026-12-15");
  assert.deepEqual(rows.map(row => [row.area, row.kind, row.amount]), [
    ["gig", "income", "150"], ["gig", "income", "200"], ["farm", "expense", "45"]
  ]);
  assert.deepEqual(draftTotals(rows), { income: 35000, expense: 4500, net: 30500 });
});

test("unpaid work and supplier credit stay outside cash flow", () => {
  const rows = voiceRows("Sam owes me 55 for eggs; I owe the feed supplier 70", "2026-12-15");
  assert.deepEqual(rows.map(row => row.kind), ["receivable", "payable"]);
  assert.equal(draftTotals(rows).net, 0);
});

test("credit direction, spoken numbers and explicit currency", () => {
  const rows = voiceRows("I paid fifty for feed; Sam paid 100; bought feed on credit 70", "2026-12-15");
  assert.deepEqual(rows.map(row => row.kind), ["expense", "income", "payable"]);
  assert.equal(draftTotals(rows).net, 5000);
  assert.throws(() => voiceRows("spent USD 30", "2026-12-15", "CAD"));
});
