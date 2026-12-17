import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, describe, nextRuns } from "../src/index.ts";

test("parses lists, ranges, steps and names", () => {
  const c = parse("*/15 9-17 * JAN,jul MON-FRI");
  assert.deepEqual(c.minute.values, [0, 15, 30, 45]);
  assert.deepEqual(c.hour.values, [9, 10, 11, 12, 13, 14, 15, 16, 17]);
  assert.deepEqual(c.month.values, [1, 7]);
  assert.deepEqual(c.dow.values, [1, 2, 3, 4, 5]);
  assert.deepEqual(parse("0 0 * * 7").dow.values, [0]);
  assert.throws(() => parse("60 * * * *"), RangeError);
  assert.throws(() => parse("* * *"), SyntaxError);
});

test("describes common schedules", () => {
  assert.equal(describe("30 9 * * 1-5"), "At 09:30, Monday through Friday");
  assert.equal(describe("*/5 * * * *"), "Every 5 minutes");
  assert.equal(describe("0 8,18 1 * *"), "At 08:00 and 18:00, on day 1 of the month");
  assert.equal(describe("@weekly"), "At 00:00, only on Sunday");
});

test("computes next runs in UTC", () => {
  const from = new Date(Date.UTC(2026, 0, 30, 23, 50)); // Fri 30 Jan 2026
  const runs = nextRuns("30 9 * * 1-5", 3, from, { utc: true }).map((d) => d.toISOString());
  assert.deepEqual(runs, ["2026-02-02T09:30:00.000Z", "2026-02-03T09:30:00.000Z", "2026-02-04T09:30:00.000Z"]);
  const leap = nextRuns("0 0 29 2 *", 1, from, { utc: true })[0].toISOString();
  assert.equal(leap, "2028-02-29T00:00:00.000Z");
});

test("dom OR dow when both restricted", () => {
  const from = new Date(Date.UTC(2026, 2, 1, 0, 0)); // Sun 1 Mar 2026
  const runs = nextRuns("0 12 15 * MON", 3, from, { utc: true }).map((d) => d.toISOString().slice(0, 10));
  assert.deepEqual(runs, ["2026-03-02", "2026-03-09", "2026-03-15"]);
});
