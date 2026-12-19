# PinPilot AI

AI-powered Pinterest automation **with mandatory human approval**: AI generates pin images + copy → you review/edit/approve → an automation worker schedules and publishes approved pins via the official Pinterest API → history and analytics sync back automatically.

> **How it runs out of the box:** fully functional in `mock` modes (local AI generation, simulated Pinterest boards/publishing/analytics, seeded demo workspace). Real Pinterest publishing needs your own developer-app credentials — see [Going live](#going-live-on-pinterest). Nothing is faked as "live".

## Features

- **AI Pin generation** — brief (topic, niche, audience, tone, link, keywords, board) → image + title + description + alt text + keywords. Mock provider renders real 1000×1500 pin visuals locally; OpenAI provider (optional) uses the Images + Chat APIs.
- **Review dashboard** — filter/search queue, bulk approve, per-pin editor with character budgets (title ≤100, description ≤800, alt ≤500), regenerate copy/image, upload PNG/JPEG/WebP.
- **Mandatory manual approval** — enforced three ways: UI, server actions, and the worker, which re-verifies status + a content hash recorded at approval time. Editing an approved pin sends it back to review. There is no auto-publish path for unreviewed content.
- **Official Pinterest API (v5) OAuth 2.0** — Authorization Code flow with `state` CSRF check, HTTP-Basic token exchange, encrypted token storage (AES-256-GCM), automatic refresh, board sync/create. Modes: `mock | sandbox | live`.
- **Scheduling & automatic publishing** — worker ticks every 10s (or via cron endpoint): due automation rules generate pins into the review queue; due approved pins publish with idempotency records and exponential-backoff retries (retryable errors only).
- **Automation rules** — recurring generation (daily / every 3 days / weekly) per topic/board; publishing settings (max attempts, backoff, worker pause); demo outage simulator.
- **History & analytics** — every publish attempt with sanitized request snapshots; hourly analytics sync (mock metrics in demo mode, real pin analytics in live mode) with per-pin + aggregate views.
- **Content taxonomy & formats** — 3 departments (Women's & Girls' Fashion primary, Tech, Lifestyle), 19 categories with keyword pools, examples and suggested boards, plus pin formats (Top 5/10, comparison, tutorial, outfit inspiration…). Girls' content carries an age-appropriate safeguard.
- **Amazon report import** — import your permitted Associates earnings CSV; orders/commission are shown as *report imports*, never fabricated or presented as a live API.
- **Timezone-correct scheduling** — rule times interpreted in your workspace timezone (default Asia/Kolkata), instants stored in UTC.
- **Integration registry** (Settings) — honest live status for Pinterest, AI providers, Amazon Associates, Creators API, storage, notifications and the worker.
- **Tests** — `npm test` runs the Node test suite (Amazon tagging/disclosure, taxonomy integrity, scheduling, approval invariant, AI relevance, report parser).

## Amazon affiliate income (optional)

Turn product pins into commission while staying inside Amazon's rules:

1. **Join Amazon Associates** (India: [affiliate-program.amazon.in](https://affiliate-program.amazon.in/)) — list this app's domain (your landing pages live here) and your Pinterest profile; complete profile/payment/tax.
2. **Copy your tracking ID** (Associates Central → Account Settings → Manage Tracking IDs, e.g. `yourname-21`) into **Settings → Amazon Associates** and enable tagging.
3. On the **Amazon Affiliate** page, paste an Amazon product URL — PinPilot extracts the ASIN and builds your tagged Special Link (`tag=…` + per-product `ascsubid`).
4. **Create pin → landing page (recommended):** the pin points to `/p/<product>` on your domain, which shows the required disclosure (“As an Amazon Associate I earn from qualifying purchases.” + a clear paid-link label), then a tracked button to Amazon. Clicks are counted in PinPilot; orders/commission are reported by Amazon in Associates Central.
5. Approve/schedule as usual — the required disclosure is also prepended to every affiliate pin's description automatically.

Two compliant routes exist because Pinterest is not a listed Amazon social site: **(a)** pins → your own landing page → tagged Amazon link (built in), or **(b)** Pinterest's native Amazon Storefront product tagging (manual, in the Pinterest app, for Influencer Program members). A **direct tagged Amazon URL as the pin destination** is also supported for accounts that cover it — labelled clearly in the UI. Never buy through your own links; only qualifying purchases (per Amazon's session rules) pay, via Amazon's payout schedule/thresholds.

## Quick start

```bash
npm install
cp .env.example .env.local   # defaults are fine for the demo
npm run dev                  # http://localhost:3000
```

No database, Redis, or API keys required. Data persists to `data/db.json` (git-ignored); generated images land in `data/generated/` and are served at `/generated/<file>`.

**Try the automation in 60 seconds:** open **Review queue** → open the pin *“Tiny Balcony Garden Setup in One Weekend”* — it was seeded as approved + scheduled ~90s after first boot, so the worker publishes it on its own (watch Dashboard → Latest automation, then History). Or generate your own pins, approve one, set a schedule a minute ahead, and watch it go.

The workspace is seeded with sample pins in every state (draft, pending, approved, scheduled, published, failed, rejected-ready) so every screen has something real to show. **Settings → Reset demo data** restores it.

## Configuration

See [`.env.example`](.env.example) for the full list. The important switches:

| Variable | Default | Purpose |
|---|---|---|
| `PINTEREST_MODE` | `mock` | `mock` (local simulation) · `sandbox` (`api-sandbox.pinterest.com`) · `live` (`api.pinterest.com`) |
| `PINTEREST_APP_ID` / `PINTEREST_APP_SECRET` | — | Developer app credentials (sandbox/live only) |

> **Easier:** open **Pinterest API** in the sidebar

## Zero-budget policy (₹0/month)

PinPilot is free-first by design: local AI generation, in-process scheduling, local JSON database, official free Pinterest/Amazon programmes, and GitHub Free. Open **Costs ₹0** in the sidebar for the live cost dashboard (any usage-based paid provider shows a warning and is off unless you enable it). Full policy, stack audit and free-hosting limits:

## Ready-to-Post Studio

Sidebar → **Ready to Post**: research saved products by keyword/ASIN/URL (manual import + clearly-marked demo records; live Amazon Creators API only when eligible), your Tracking ID is saved once and applied automatically, then **Make Pin Package** generates image + SEO copy + tagged link + suggested board. The post page has download/regenerate/edit-prompt, per-section copy buttons, attachment of disclosure, and one big **COPY COMPLETE PIN PACKAGE** button. Posts save to the Pin Library (search + department/status filters) with studio statuses (Researching → Image generated → Content ready → Approved → Published manually). Manual publishing only — the studio never posts by itself. Full manual/API flows (Generate, Review Queue, Schedule, Pinterest API) are unchanged. [`docs/COST_POLICY.md`](docs/COST_POLICY.md). — enter App ID/Secret/Redirect URI there (secret encrypted at rest, overrides env), connect with OAuth, sync your real boards, and publish. Env vars remain a fallback for hosted deployments.
| `PINTEREST_REDIRECT_URI` | `http://localhost:3000/api/pinterest/callback` | Must exactly match the URI registered in your Pinterest app |
| `APP_BASE_URL` | `http://localhost:3000` | Public base URL Pinterest can fetch pin images from |
| `AI_PROVIDER` | `mock` | `mock` (local) · `openai` (needs `OPENAI_API_KEY`) |
| `TOKEN_ENCRYPTION_KEY` | dev fallback | Set a 32+ char secret before storing real Pinterest tokens |
| `PINPILOT_WORKER` | `1` | `0` disables the in-process scheduler (use cron → `/api/worker/tick` instead) |
| `AUTH_MODE` / `PINPILOT_PASSWORD` | `off` | Optional single-admin password gate for the whole app |

## Architecture

```
Web app (Next.js, App Router, TypeScript)
 ├─ Dashboard · Generate · Review queue · Pin editor · Boards · Schedule
 │  Analytics · Automation · History · Settings
 ├─ lib/ai.ts          provider abstraction (mock | OpenAI) for copy + images
 ├─ lib/pinterest.ts   OAuth 2.0, boards, POST /v5/pins, analytics (mock|sandbox|live)
 ├─ lib/automation.ts  tick engine: rules → generate · due pins → publish · refresh · sync
 ├─ lib/actions.ts     server actions (all mutations; approval lives here)
 ├─ lib/store.ts       standalone JSON store (same model shapes as the Postgres schema)
 └─ lib/crypto.ts      AES-256-GCM token encryption at rest
Worker: in-process 10s interval (instrumentation.ts) or external cron on POST /api/worker/tick
```

A full project audit (feature-status table, bugs found/fixed, security notes, priorities) lives in [`docs/PROJECT_AUDIT.md`](docs/PROJECT_AUDIT.md). Production hardening (PostgreSQL, Redis/BullMQ or cron worker, S3/R2 images, multi-user auth) is documented in [`docs/PRODUCTION.md`](docs/PRODUCTION.md) — the domain layer (`types.ts` Db shape, tick invariants, Pinterest client) carries over unchanged; only infrastructure adapters swap.

Key invariants:

- **Approval gate:** status must be `approved/scheduled` *and* the SHA-256 content hash must match the approval snapshot. Any edit re-queues the pin.
- **Idempotent publishing:** the pin is claimed (`publishing`) and an attempt recorded before the API call; the returned `pinterest_pin_id` is persisted immediately on success, so a crash-retry can't double-post.
- **Retries:** only retryable failures (network, 429, 5xx) retry, with exponential backoff up to your configured max attempts; validation/scope errors fail terminally for a human fix.
- **No secret leakage:** tokens live only server-side, encrypted; attempt history stores sanitized request summaries; `.env*` is git-ignored.

## Scripts

```bash
npm run dev        # development server (worker tick included)
npm run build      # production build
npm run start      # production server
npm run typecheck  # tsc --noEmit
npm test           # automated test suite (tsx + node:test)
```

## Going live on Pinterest

No credentials exist in this repo — this part is yours to provision (Pinterest review timelines are outside any codebase):

1. Create/convert to a **Pinterest Business account**; verify email; accept Developer Terms.
2. **My apps → Connect app** (app name ≥3 Latin characters, cannot contain “Pinterest”) and submit for **Trial access**. Provide a clear description and a **public privacy policy URL** on your domain — vague apps and dead policy links are the common denial reasons.
3. Set `PINTEREST_MODE=sandbox` with your App ID/Secret + exact Redirect URI; connect from Settings, sync boards, and test image-pin publishing in the sandbox (sandbox tokens/hosts are separate; no video pins there).
4. Record a demo video of the OAuth flow + a live action, then **My apps → Upgrade → Standard access** (Trial pins are visible only to their creator).
5. Set `PINTEREST_MODE=live`, `APP_BASE_URL=https://your-domain`, a strong `TOKEN_ENCRYPTION_KEY`, and generate PNG pin images (`AI_PROVIDER=openai`) or host PNG/JPEG images publicly. Requested scopes: `user_accounts:read, boards:read, boards:write, pins:read, pins:write`.

Until then, everything — generation, review, scheduling, retries, analytics — runs end-to-end in mock mode.

## Notes & honest limitations

- Mock Pinterest analytics are simulated growth curves; live mode reads Pinterest's pin analytics endpoint and stores the raw payload.
- Pinterest Create Pin has no `keywords` parameter and no native scheduling — keywords are first-class inside PinPilot (planning/search + shaping copy), and scheduling is our worker calling Create Pin when due.
- The live/OpenAI code paths are implemented against the published APIs but cannot be exercised without your keys; errors surface verbatim to guide debugging.
