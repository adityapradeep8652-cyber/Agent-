# PinPilot AI — Project Audit & Development Report

_Audit date: 2026-12-18 · Branch: `arena/e202ba4b-agent` · Commits: `8feefad` initial → `e813543` platform → `b3654e3` Amazon affiliate → this audit release._
_Method: full source inspection, live route checks, worker-tick verification, isolated end-to-end generation test, `tsc`, production build, and a new automated test suite. No secrets were printed or committed; no existing data was deleted (migrations v1→v3 are additive)._

## 1. Current architecture

Modular monolith (Next.js App Router) + in-process automation worker sharing one domain layer:

- **Web/UI** (`src/app/(workspace)`, components): Dashboard, Generate, Review Queue, Pin Editor, Boards, Schedule, History, Analytics, Amazon Affiliate, Automation, Settings; public product landing pages at `/p/[slug]`.
- **Server actions** (`src/lib/actions.ts`): every mutation — generation is AI-side, all publishing passes through approval here.
- **Domain services**: `ai.ts` (provider abstraction), `pinterest.ts` (OAuth/API client), `automation.ts` (tick engine: rules → generate, due pins → publish, token refresh, analytics sync), `amazon.ts` (tagged-link + disclosure rules), `amazonReport.ts` (CSV parser), `categories.ts` (taxonomy), `store.ts` (standalone JSON store), `crypto.ts` (AES-256-GCM token encryption), `session.ts` (optional password gate).
- **Worker**: `src/instrumentation.ts` starts a 10s interval; the same tick is callable externally via `POST /api/worker/tick` (cron) for always-on hosting.
- **External systems**: Pinterest API v5 (`mock|sandbox|live`), OpenAI (`mock|openai`), Amazon Associates tagged links (manual import for product data/reports).

## 2. Technology stack

Next.js 15.5 + React 19 + TypeScript (strict) · Tailwind CSS 4 · lucide-react · zod (present) · Node ≥20 · standalone JSON data file (`data/db.json`) behind a repository layer whose shapes mirror the production PostgreSQL schema in `docs/PRODUCTION.md` · tests via `tsx` + Node test runner (`npm test`).

## 3. Database structure (current runtime)

`users` · `pinterest_connections` (tokens encrypted, expiries, scopes) · `boards` (12 seeded: 4 original + 8 department boards) · `image_assets` · `pins` (status lifecycle, AI provenance, taxonomy, format, affiliateProductId, approval snapshot hash, publish counters, cached metrics) · `publish_attempts` (sanitized history) · `analytics_snapshots` · `audit_logs` · `automation_rules` (category/format/timezone-aware) · `amazon` settings · `affiliate_products` (ASIN, category, landing slug, clicks) · `amazonReportImports`. Migrations: v2 added Amazon fields, v3 added taxonomy boards/timezone/report imports. All additive; existing pins/boards preserved.

## 4. Feature-status table

| Feature | Status | Evidence / notes |
|---|---|---|
| Dashboard, navigation, all pages | Working | All routes HTTP 200 in live check |
| AI pin generation (image + copy + keywords/hashtags) | Working (mock) / Requires credentials (OpenAI) | Mock renders real 1000×1500 visuals; E2E temp-DB test saved category pins correctly |
| Category taxonomy (Fashion/Tech/Lifestyle, pin formats) | Working (added this audit) | 19 categories, board suggestions, format-shaped titles; growth test-verified |
| Review queue + editor (approve/reject/schedule/edit/regenerate/upload) | Working | Approval invariant unit-tested (tamper detection) |
| Mandatory approval enforcement | Working | UI + server action + worker hash/status checks |
| Scheduling (persistent, Asia/Kolkata) | Working | Instants persisted in DB, worker resumes on boot; timezone math unit-tested |
| Auto-publishing approved pins + retries/backoff | Working (mock) | Observed live: seeded scheduled pin published with attempt record; retryable-only policy in code |
| Publishing history | Working | Every attempt persisted with sanitized snapshot |
| Pinterest analytics sync | Working (mock) / Requires credentials (live) | Mock growth metrics labelled; live client reads pin analytics endpoint |
| Pinterest OAuth 2.0 + boards + create pin | Code-complete / Requires credentials | Real flow implemented; cannot be exercised until a Trial/Standard developer app exists (Trial pins are creator-only) |
| Token refresh | Code-complete / Requires credentials | Continuous-refresh handling implemented |
| Amazon settings (tracking ID, marketplace, disclosure) | Working | Saved server-side; tag applied per pin (`ascsubid`) |
| Affiliate products + landing pages + click tracking | Working | Live-verified redirect + counter; disclosure enforced |
| Amazon report import (orders/commission) | Working (manual CSV) | Parser unit-tested; labelled “report import”, never presented as live API |
| Amazon Creators API product data | Not implemented (by eligibility) | PA-API retired May 2026; Creators API needs approved account + 10 qualifying sales/30 days. Manual ASIN import is the compliant path until eligible |
| AI providers (real models) | Requires credentials | OpenAI text/image code paths with mock fallback; untested without a key |
| Cloud storage / Postgres / Redis queue | Not implemented (documented path) | Standalone JSON + in-process tick by design; `docs/PRODUCTION.md` maps the swap |
| Notifications (email/webhook) | Not implemented | In-app visibility only (Dashboard/History/failed pins) |
| Multi-user roles | Not implemented | Single-admin workspace; optional password gate. Connections are already modeled per-user |
| Automated tests | Working (added this audit) | 20/20 pass: Amazon, taxonomy, scheduling, approval invariant, AI relevance, CSV parser |

## 5. Bugs found in audit — fixed this session

1. **Rule scheduling ignored timezone and mis-scheduled weekly rules** (server-local time; creation-time slot skipped). Fixed with IANA-timezone-aware `nextRunForRule` (default `Asia/Kolkata`), unit-tested.
2. **Failed pins kept an exhausted retry budget forever.** Resubmit/re-approve after a human fix now resets the attempt counter (history preserved).
3. **Worker tick endpoint was callable unauthenticated from anywhere in production** (when no secret set). Now local-only unless `WORKER_SECRET` is set.
4. **Broken/stacked markup in the Pinterest mode pill** — replaced with a clean component.
5. **No automated tests existed** — added the suite above (it caught the scheduling expectations during development).
6. **Silent misconfiguration risk** — startup now warns loudly if password auth is off or live Pinterest runs without a strong `TOKEN_ENCRYPTION_KEY`.

Still open (documented, not hidden): JSON store is single-process only; mock analytics are simulated (labelled); live Pinterest/OpenAI paths remain unexercised until real credentials exist; login/click endpoints have no rate limiting (acceptable single-admin, harden at production deployment per `docs/PRODUCTION.md`).

## 6. Security notes

Tokens AES-256-GCM encrypted at rest, never logged/sent to client; OAuth `state` CSRF check; disclosure + approval invariants server-side; generated-asset route sanitizes filenames; `.env*` git-ignored; no credentials in repo (secret scan clean). Amazon tracking IDs are **public identifiers** (they appear in every affiliate URL) — they are not API secrets, and no Amazon API secret is stored. Production must still: enable `AUTH_MODE=password` (or a real auth provider), set strong `TOKEN_ENCRYPTION_KEY`/`AUTH_SECRET`/`WORKER_SECRET`, and host behind HTTPS with the database/object storage from `docs/PRODUCTION.md`.

## 7. Automation architecture (desired workflow, as built)

Idea → category/department + format → (optional Amazon product) → AI image+copy → affiliate link resolved + disclosure prepended → **draft in review queue** → **manual approval (hash-bound)** → scheduled (UTC instant, displayed in workspace timezone) → worker claim (`publishing`, attempt recorded before the call, Pinterest pin ID persisted immediately — no duplicate posts on retry) → confirmation + history → hourly analytics sync. Rules only ever *generate into review*; nothing bypasses approval, rejected pins cannot publish, failed jobs stay visible with manual resubmit.

## 8. Recommended priorities

- **P0 (you only):** Pinterest Business developer app → Trial → Standard (demo video); Amazon Associates India approval + tracking ID, listing this domain + Pinterest profile. Everything else unblocks itself once these land.
- **P1:** Deploy always-on (persistent server or cron tick + strong secrets + password auth), move assets to S3/R2, migrate store to PostgreSQL (schema ready).
- **P2:** Amazon Creators API client *when eligible* (10 qualifying sales/30 days); email/webhook notifications; video/carousel pins; multi-user roles/billing if the product opens publicly.

## 9. Acceptance evidence (this audit)

`npm test` 20/20 ✅ · `npm run typecheck` ✅ · `npm run build` ✅ · all 10 workspace routes + landing page HTTP 200 ✅ · worker tick live ✅ · isolated E2E generation (Jewellery category → taxonomy/format saved, “Jewellery & Accessories” board auto-selected, `pending_review`) ✅ · data migration v3 applied in place (12 boards, pins preserved) ✅. Remaining acceptance items requiring *your* external approvals/credentials are listed in §8 — the app reports those statuses honestly in Settings → Integration registry rather than pretending they work.
