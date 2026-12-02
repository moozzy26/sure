# Milo backend — Sure as the main application

This is a reviewed deployment proposal, not an already deployed backend. The Android app opens the full Sure dashboard as its main interface, with Milo’s daily tools in the same application. It needs a persistent HTTPS Rails server for finance; the local companion remains offline-capable.

## Proposed Railway services

Add three new services to the existing `milo-personal-companion-railway` project without changing its existing app service:

- `milo-finance`: Docker build from this repository, branch `feat/milo-companion`, config path `/deploy/milo/railway.json`. One instance running Rails + Sidekiq through `bin/milo-host`. Mount a persistent volume at `/rails/storage` so imports, attachments and generated exports are shared by both processes. Set `RAILWAY_RUN_UID=0` only if required to initialize volume ownership; prefer a one-time ownership initialization and then the image's UID 1000. Do not casually run the entire app as root.
- `milo-finance-postgres`: PostgreSQL 16 with persistent volume, private connectivity only, generated unique password.
- `milo-finance-redis`: Redis 7 with persistent volume, private connectivity, generated unique password.

Use one instance, not autoscaling, because Rails and the worker share a local volume. For multiple replicas, use Sure's supported object storage and separate workers instead.

## Environment

Both app processes inherit the same configuration:

```
RAILS_ENV=production
SELF_HOSTED=true
PRODUCT_NAME=Milo
BRAND_NAME=Milo
PORT=3000
BINDING=0.0.0.0
RAILS_FORCE_SSL=true
RAILS_ASSUME_SSL=true
RAILS_MAX_THREADS=3
RAILS_AI_MAX_THREADS=1
WEB_CONCURRENCY=1
```

Set `DATABASE_URL` and `REDIS_URL` using private Railway service references. Set `APP_DOMAIN` and `ALLOWED_HOSTS` to the generated HTTPS domain, checking the current Sure host configuration semantics. Generate `SECRET_KEY_BASE` and all three `ACTIVE_RECORD_ENCRYPTION_*` values once; store as protected variables, retain them in backups, and never regenerate on deploy. Do not put secrets in a committed file, APK, mockup or log.

Start uses `db:prepare` on the new database only. No existing database is migrated by this proposal. `bin/milo-host` supervises both processes; if either exits, the whole instance exits and Railway restarts it. The standard Docker entrypoint remains intact.

## Cost estimate and authorization

For light personal use, budget approximately **US$15–30/month of additional usage**, an estimate, not a quote or hard limit. Illustration: 1.25–2 GB total average RAM = $12.50–20; 0.05–0.2 average vCPU = $1–4; 5 GB stored volume data = $0.75; 5 GB egress = $0.25. Actual memory, processing, attachments, backups and existing plan credits affect the bill. Current Railway rates checked 2026-12-02: RAM $10/GB/month, CPU $20/vCPU/month, volume storage $0.15/GB/month, egress $0.05/GB. Hobby has a $5 minimum including $5 usage; Pro $20 including $20 usage. Existing project spending is separate from this estimate.

Pricing source: https://docs.railway.com/pricing/plans

Before creating paid services, obtain a monthly spending limit and deployment approval. Do not change a workspace-wide hard spending limit without explicit approval: it can stop unrelated projects. Bank aggregators, AI providers, market data subscriptions, external backup storage and email services are not authorized or configured by this plan.

## Acceptance after approval

1. Create the three services, protected variables, private DB/Redis links and persistent volumes. Confirm health and Sidekiq queues, then expose only Rails through HTTPS.
2. Create the owner account privately; enable Sure preview features and recurring transactions to expose applicable bills, goals and portfolio surfaces. Configure providers only with the user's authorization and credentials. Keep password login available; embedded SSO/passkeys and provider popups require provider/device-specific verification.
3. Verify account creation, transaction edit/split/transfer, budget, bill, goal, investment, report/export, CSV import/worker completion and settings from the APK. Check that unauthorized family data remains inaccessible.
4. Bake the verified HTTPS origin (the primary app, not a separate finance module) with Gradle `-PfinanceServer=https://...`, build/sign with Milo's existing certificate, install over the previous release and verify preservation of local companion data.
5. Verify DB + uploads + encryption-key backups and restore. Publish only after the live checks pass.
