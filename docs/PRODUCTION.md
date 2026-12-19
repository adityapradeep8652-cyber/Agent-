# PinPilot AI — production path

This deployment runs **standalone** (file-backed store + in-process worker) so the
whole platform works anywhere with zero external services. This document describes
the production-hardened topology and how the current code maps onto it. Nothing here
is claimed to be already provisioned — treat it as the migration plan.

## Current (standalone) → Production

| Concern | Standalone (this repo) | Production target |
|---|---|---|
| Database | `src/lib/store.ts` — JSON file (`data/db.json`), atomic writes, model shapes mirror the SQL schema below | PostgreSQL via Prisma/Drizzle. Replace only `store.ts` (repository layer); types in `src/lib/types.ts` are identical |
| Queue/scheduler | In-process 10s tick (`src/instrumentation.ts`) calling `runAutomationTick` | Same `runAutomationTick` as a BullMQ/Inngest worker, or external cron → `POST /api/worker/tick` with `WORKER_SECRET` |
| Images | `public/generated/*` files | S3/R2 bucket + CDN. Pinterest `image_url` needs a public URL; standalone uploads (PNG/JPEG) are sent as `image_base64` |
| Auth | Optional single-password gate (`AUTH_MODE=password`) | Auth.js/Clerk multi-user; connections are already per-user (`pinterest_connections.user_id`) |
| Secrets | Env vars; tokens AES-256-GCM encrypted (`TOKEN_ENCRYPTION_KEY`) | KMS-managed key + secret manager; rotate via the `v1:` payload prefix in `lib/crypto.ts` |
| Pinterest | `mock` by default | `sandbox` (Trial app) → `live` (Standard access via demo-video review) |

## PostgreSQL schema (same models as `src/lib/types.ts`)

```sql
users               (id, email unique, name, created_at)
pinterest_connections(id, user_id FK, mode, pinterest_user_id, username, display_name,
                      profile_image_url, scopes text[], access_token_enc, refresh_token_enc,
                      access_expires_at, refresh_expires_at, status, last_refreshed_at,
                      created_at, updated_at, UNIQUE(user_id, mode, pinterest_user_id))
boards              (id, connection_id FK, pinterest_board_id, name, description, privacy,
                      pin_count, last_synced_at, UNIQUE(connection_id, pinterest_board_id))
image_assets        (id, user_id FK, kind, provider, model, prompt, url, mime,
                      width, height, size_bytes, created_at)
pins                (id, user_id FK, connection_id FK, board_id FK, title, description,
                      alt_text, link_url, keywords text[], image_asset_id FK, image_url,
                      status, ai jsonb, reviewed_by, reviewed_at, rejection_reason,
                      scheduled_at, published_at, pinterest_pin_id, pinterest_pin_url,
                      publish_attempts, next_retry_at, last_error, metrics jsonb,
                      approved_snapshot_hash, created_at, updated_at)
publish_attempts    (id, pin_id FK, connection_id FK, mode, attempted_at, outcome,
                      http_status, error_code, error_message, retryable,
                      pinterest_pin_id, request jsonb)
analytics_snapshots (id, pin_id FK, connection_id FK, captured_at, source,
                      impressions, saves, outbound_clicks, raw jsonb)
audit_logs          (id, actor, action, entity_type, entity_id, metadata jsonb, created_at)
automation_rules    (id, user_id FK, name, topic, niche, board_id FK, link_url, keywords text[],
                      count_per_run, frequency, run_at_time, enabled,
                      last_run_at, next_run_at, created_at, updated_at)
```

Indexes: `pins(user_id, status, created_at)`, partial `pins(scheduled_at) WHERE status='scheduled'`,
`publish_attempts(pin_id, attempted_at DESC)`, `analytics_snapshots(pin_id, captured_at DESC)`.

## Going live on Pinterest (external, manual steps)

1. Pinterest **Business** account (app admin) with verified email.
2. developers.pinterest.com → My apps → Connect app (name ≥3 Latin chars, never contains "Pinterest") → submit for **Trial** access. A public, working **privacy policy URL** on your domain is required, or the request is typically denied.
3. Copy App ID + App Secret; register the exact Redirect URI(s).
4. Set `PINTEREST_MODE=sandbox` and test OAuth + boards + image pins in the sandbox (tokens/hosts are separate from production; video pins are not supported in sandbox).
5. Build the flow, record the **demo video showing the OAuth consent flow + a live action**, then My apps → Upgrade → **Standard** access. Trial pins are visible only to their creator.
6. Set `PINTEREST_MODE=live`, `APP_BASE_URL=https://your-domain`, strong `TOKEN_ENCRYPTION_KEY`, and use PNG/JPEG pin images (OpenAI-generated PNGs are sent as base64; hosted public URLs use `image_url`).
7. Scopes requested (least privilege): `user_accounts:read, boards:read, boards:write, pins:read, pins:write`. Secret-board scopes are a later, optional addition.

Rate limits are tier/category based (Trial ≈ 1,000 req/day/app; Standard is per-minute per user/app).
The client reads provider errors and the worker backs off on 429/5xx — it never hardcodes limits.
