# Uptime Pulse

[![Portfolio Projects](https://img.shields.io/badge/Portfolio-Projects-2088FF?style=flat-square&logo=github&logoColor=white)](https://github.com/users/hanaanmir17/projects/2)
[![CI](https://github.com/hanaanmir17/uptime-pulse/actions/workflows/ci.yml/badge.svg)](https://github.com/hanaanmir17/uptime-pulse/actions/workflows/ci.yml)

A lightweight uptime monitoring and incident tracking dashboard, built end-to-end
in TypeScript with Next.js and Prisma. It periodically probes a configurable list
of HTTP(S) endpoints, tracks status/latency/SSL history in SQLite, automatically
opens and closes incidents on up/down transitions, and reports SLA compliance
against a configurable target (e.g. 99.9%) over 24h/7d/30d windows.

Author: Hanaan Mir

## Features

- **Live status monitoring** - real HTTP(S) checks (via `fetch`) measuring
  latency, HTTP status code, and classifying failures as timeout / DNS error /
  connection refused / non-2xx / TLS error.
- **SSL certificate expiry checking** - a real TLS handshake (Node's `tls`
  module) against each `https://` monitor, reporting the certificate's actual
  `validTo` date and days remaining, with a configurable warning threshold.
- **Automatic incident detection** - a pure state machine watches each
  monitor's check history for up→down and down→up transitions, opening and
  closing incidents with accurate durations.
- **Historical charts** - a dependency-free inline SVG chart renders latency
  over time, colored by outcome, with native hover tooltips.
- **SLA compliance** - uptime percentage and pass/fail compliance against a
  target SLA, computed over rolling 24h / 7d / 30d windows.

## Tech stack

- [Next.js](https://nextjs.org) (App Router) + TypeScript, strict mode
- [Prisma](https://www.prisma.io) + SQLite for persistence
- [Vitest](https://vitest.dev) for unit tests
- No charting library, no UI framework - the dashboard is plain React with
  inline styles and hand-rolled SVG, kept deliberately dependency-light so the
  core logic stays easy to read and audit.

## Architecture

```
lib/
  types.ts             shared domain types (Monitor, CheckResult, Incident, SLAReport, ...)
  checker.ts           runCheck() - real HTTP probing + failure classification
  ssl.ts                getSSLCertInfo() - real TLS handshake cert inspection
  incidents.ts          detectIncidents() / nextIncidentTransition() - pure state machine
  sla.ts                uptime % and SLA compliance math
  db.ts                 Prisma client singleton
  mappers.ts            Prisma model <-> domain type conversion
  monitor-service.ts     performCheck() - wires checker+ssl+incidents+db together
  summary.ts             per-monitor status/uptime summaries for the dashboard
  format.ts               deterministic (locale/timezone-pinned) date formatting

prisma/
  schema.prisma          Monitor / CheckResult / Incident models (SQLite)
  migrations/             checked-in migration history

app/
  page.tsx                dashboard: monitor list with live status badges
  monitors/[id]/page.tsx   detail page: latency chart, SSL info, SLA panel, incident log
  components/              StatusBadge, LatencyChart, IncidentTimeline, SLAPanel, forms
  api/monitors/            REST-ish route handlers (see below)

scripts/
  run-checks.ts           scheduler entry point - checks every monitor once

tests/
  *.test.ts               unit tests for every pure function in lib/
  checker.network.test.ts a real, network-dependent end-to-end test
```

Everything that can be pure is pure: `lib/incidents.ts` and `lib/sla.ts` take
plain arrays of `{ timestamp, isUp }` points and return plain data, with zero
knowledge of Prisma, HTTP, or the DOM. That's what makes them fully unit
testable without a database or network connection. The one place the core
logic meets I/O is `lib/monitor-service.ts#performCheck()`, which both the
"check now" API route and the `run-checks.ts` scheduler script call, so a
manual click and a cron run behave identically.

### API routes

| Method | Path                          | Description                                  |
| ------ | ----------------------------- | --------------------------------------------- |
| GET    | `/api/monitors`               | List all monitors with live status summaries |
| POST   | `/api/monitors`               | Register a new monitor                       |
| GET    | `/api/monitors/:id`           | A single monitor's summary                   |
| DELETE | `/api/monitors/:id`           | Remove a monitor and its history             |
| POST   | `/api/monitors/:id/check`     | Run one real check now                       |
| GET    | `/api/monitors/:id/history`   | Recent check results (for the chart)         |
| GET    | `/api/monitors/:id/incidents` | Incident timeline                            |
| GET    | `/api/monitors/:id/sla`       | SLA report (`?period=24h\|7d\|30d`)          |

## Getting started

```bash
npm install
cp .env.example .env          # sets DATABASE_URL for local SQLite
npx prisma migrate dev         # creates prisma/dev.db and applies migrations
npm run dev                    # http://localhost:3000
```

Add a monitor either through the dashboard's "Add monitor" form, or directly:

```bash
curl -X POST http://localhost:3000/api/monitors \
  -H "Content-Type: application/json" \
  -d '{"name":"Example site","url":"https://example.com","intervalSeconds":60}'
```

### Running checks

The app never checks monitors on its own timer - a check is only recorded
when something triggers one. That's either:

- clicking **Check now** in the dashboard (calls `POST /api/monitors/:id/check`), or
- running the scheduler script, which checks every monitor once:

  ```bash
  npm run check
  ```

To poll continuously, put that command on a schedule, e.g. with cron:

```cron
* * * * * cd /path/to/uptime-pulse && npm run check >> check.log 2>&1
```

### Tests

```bash
npm test
```

Runs the full Vitest suite: incident state-machine edge cases (flapping,
starting down, never recovering), uptime %/SLA boundary conditions, SSL expiry
day math, and `runCheck()`'s failure classification (mocked network). One test
file (`tests/checker.network.test.ts`) makes a real request to
`https://example.com` and a real TLS handshake to inspect its certificate, to
prove the checker actually works end-to-end rather than just against mocks -
it skips itself gracefully if run somewhere with no outbound network access.

### Type-checking & linting

```bash
npx tsc --noEmit
npm run lint
```

## Database

SQLite via Prisma, with three models: `Monitor`, `CheckResult`, and
`Incident` (see `prisma/schema.prisma`). Migrations are checked into
`prisma/migrations/`. The database file itself (`prisma/dev.db`) is
gitignored - running `npx prisma migrate dev` recreates it from the migration
history.

## License

MIT - see [LICENSE](./LICENSE).
