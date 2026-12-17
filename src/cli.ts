#!/usr/bin/env node
import { describe, nextRuns } from "./index.ts";

const args = process.argv.slice(2);
const countIdx = args.indexOf("-n");
const count = countIdx >= 0 ? Number(args.splice(countIdx, 2)[1]) : 5;
const expr = args.join(" ");
if (!expr) {
  console.error('Usage: cron-explainer "<expression>" [-n 5]');
  process.exit(1);
}
try {
  console.log(describe(expr));
  for (const d of nextRuns(expr, count)) console.log("  →", d.toString());
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
