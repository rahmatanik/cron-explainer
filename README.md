# cron-explainer

[![CI](https://github.com/rahmatanik/cron-explainer/actions/workflows/ci.yml/badge.svg)](https://github.com/rahmatanik/cron-explainer/actions/workflows/ci.yml) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white) ![Node](https://img.shields.io/badge/node-%3E%3D22.6-339933?logo=node.js&logoColor=white) ![Zero deps](https://img.shields.io/badge/dependencies-0-brightgreen) ![License](https://img.shields.io/badge/license-MIT-blue)

Turn cron expressions into plain English and see exactly when they will fire next. Useful when
reviewing schedules for backups, CRM syncs, n8n/Make scenarios or WordPress cron jobs.

```bash
npx cron-explainer "30 9 * * 1-5" -n 3
At 09:30, Monday through Friday
  → Mon Feb 02 2026 09:30:00
  → Tue Feb 03 2026 09:30:00
  → Wed Feb 04 2026 09:30:00
```

## Library

```ts
import { parse, describe, nextRuns } from "cron-explainer";

describe("*/15 9-17 * * MON-FRI"); // "Every 15 minutes …"
nextRuns("0 0 29 2 *", 1, new Date(), { utc: true }); // next leap day
```

## Supported syntax

- 5 fields: `minute hour day-of-month month day-of-week`
- `*`, lists `1,15`, ranges `9-17`, steps `*/5` and `10-40/10`
- Names `JAN–DEC`, `SUN–SAT` (case-insensitive), `7` = Sunday
- Macros `@hourly @daily @weekly @monthly @yearly`
- Vixie-cron rule: when both day-of-month and day-of-week are restricted, **either** matching triggers a run
- Efficient search that skips whole months/days/hours instead of scanning minute by minute

## License

MIT © Rahmat Ullah
