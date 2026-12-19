# Zero-budget / free-first development policy

**Target operating cost: ₹0/month** wherever technically and legally possible.
No paid service is activated without the owner's explicit approval. A free
*trial* is never treated as permanently free.

The live dashboard for this policy is the **Costs ₹0** page in the app
(`/costs`), backed by `src/lib/costs.ts`. If this document and the dashboard
disagree, the dashboard (computed from the current configuration) wins.

## 1. Stack audit vs. preferred stack

| Preference | Current state | Decision |
| --- | --- | --- |
| GitHub Free | ✅ Repo, branches and PRs on GitHub Free | Keep |
| React frontend | ✅ Next.js (React) frontend | Keep |
| Python + FastAPI backend | ❌ Next.js server actions/API routes instead | **Not adopted.** Policy §2 allows keeping existing tech when changing would add cost/risk; a Python rewrite is a large, risky churn with no cost benefit (both run free on the same hosts). Revisit only if a Python-only free tool is needed. |
| SQLite initial DB | ⚠️ Local JSON file (`data/db.json`) | Acceptable at single-user scale, ₹0. SQLite is the named free upgrade path if data grows or multi-process access is needed. |
| APScheduler | ⚠️ Built-in in-process worker + DB-backed schedules | Equivalent free behaviour without a second runtime; runs only while the server is up (see §4 honesty rule). |
| Pytest / Playwright | ⚠️ Node test runner (`npm test`, 20+ tests) | Kept — already free and running. Playwright E2E can be added later at ₹0 (open-source, local) if UI regressions appear. |
| Open-source libraries | ✅ All dependencies are open-source npm packages | Keep; check licences when adding new ones |

## 2. Free AI generation

- **Default (₹0):** built-in local provider (`AI_PROVIDER=mock`) — template
  copy generation and locally rendered 1000×1500 pin images. No API key,
  works offline, unlimited local runs.
- **Optional (paid, off by default):** OpenAI provider
  (`AI_PROVIDER=openai` + `OPENAI_API_KEY`) — real text/image models.
  Usage-based billing can charge unexpectedly; the app shows a warning on
  the Costs page whenever it is enabled. **Only enable with explicit
  approval and a hard spend limit set in the OpenAI dashboard.**
- Provider changes require no code changes for the default switch
  (`AI_PROVIDER` env). Adding a *new* provider (e.g. a free-tier API or a
  local model) means implementing it behind the same abstraction in
  `src/lib/ai.ts` — free tiers change often, so verify current limits and
  pricing on the provider's site before wiring one in. Never assume
  unlimited free generations.
- Free image tooling already in use: locally rendered SVG images (no
  external image API). Resizing/optimisation, if needed later, should use
  local open-source tools (e.g. Sharp/ImageMagick) rather than paid APIs.

## 3. Free automation

- In-process worker driven by a database-backed schedule — no Zapier/Make
  or other paid automation services.
- GitHub Actions cron may be used as a free “alarm clock” to ping the
  worker. Its limits are real: delays of minutes–hours, and scheduled
  workflows in public repos are disabled after 60 days without activity.
- **Honesty rule:** the scheduler runs only while the server process is up.
  PinPilot never claims 24/7 continuous scheduling on a host that sleeps
  or is switched off; overdue pins run at next startup.

## 4. Free hosting

| Option | Cost | Limitations |
| --- | --- | --- |
| Own PC (localhost) | ₹0 | Only while PC + server are on; no public URL for Pinterest Live redirects |
| Oracle Cloud Always Free VM | ₹0 tier | Small instances; smallest VM can be reclaimed when idle; verify current quotas |
| Google Cloud free VM | ₹0 in tier | Strict hour/CPU allowances, few regions; keep billing alerts on |
| GitHub Actions cron | ₹0 (public) | Delayed, short jobs only, 60-day inactivity disable — an alarm clock, not a host |
| Vercel/Render free | ₹0 tier | Sleep + ephemeral filesystem: `data/db.json` would reset. Avoid for real data unless the DB moves to persistent storage |

**Cheapest safe always-on path:** an always-free VM. Reliable 24/7
automation cannot be guaranteed on a sleeping PC or free-tier web service —
this is a platform limitation, not something to paper over.

## 5. Pinterest & Amazon (official APIs only)

- **Pinterest:** official v5 API + OAuth 2.0. Developer app creation,
  Trial and Standard access are free (Standard needs a demo-video review).
  Trial ≈ 1,000 requests/day, 300 writes/day; Trial pins are visible only
  to the creator. No scraping, no password automation, no unofficial APIs.
- **Amazon Associates:** joining is free. No product-data API is used:
  PA-API was retired in 2026 and the Creators API requires final
  acceptance plus 10 qualifying sales in 30 days. Manual product entry,
  tagged landing pages and CSV report import are the compliant ₹0 paths.
- Affiliate links always use the owner's own tracking ID and carry the
  required disclosure.

## 6. Cost control

- `/costs` dashboard: estimated fixed monthly cost (₹0 by default),
  free-vs-paid service registry, usage counters (pins/images generated,
  publishes, clicks, imports), free-tier quotas where the platform
  publishes them, and variable-billing warnings.
- Paid activation is opt-in only, via env vars the owner sets themselves
  (`AI_PROVIDER=openai`, Pinterest mode) — never silently enabled.
- Review rule before adding any dependency/service: *Is there a genuinely
  free (not just trial) option? Prefer open-source, local processing, and
  free tiers. Avoid usage-based services that can charge unexpectedly.*
