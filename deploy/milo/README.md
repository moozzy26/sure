# Milo on Railway

Milo uses the full Rails application as its main interface, with private reminders, lists, places, voice and a money notebook under **My day**. Android opens the configured HTTPS origin directly. The offline companion remains available from the app menu; existing local records are imported only by an explicit user action.

## Production services

Project: `milo-personal-companion-railway`, production environment. The earlier companion service stays unchanged.

| Service | Purpose | Memory ceiling | CPU ceiling |
| --- | --- | --- | --- |
| `milo-finance` | Rails + Sidekiq, one instance | 1.5 GB | 0.25 vCPU |
| `milo-finance-postgres` | PostgreSQL 16, private network | 0.375 GB | 0.10 vCPU |
| `milo-finance-redis` | Redis 7, private network, authenticated | 0.125 GB | 0.05 vCPU |

App URL: https://milo-finance-production.up.railway.app

The app builds the root `Dockerfile` from `moozzy26/sure`, branch `feat/milo-companion`. Railway service settings specify `bin/milo-host`, a `/up` health check, one replica and restart on failure (10 attempts). New Railway services no longer accept the old `railway.json` configuration path, so these settings are held in Railway's service configuration.

Persistent mounts are `/rails/storage`, `/var/lib/postgresql/data` and `/data`. The Rails container starts as root only to initialize ownership of the upload mount, then runs Rails and Sidekiq as UID 1000. Both processes share the volume; the supervisor stops the instance if either process exits. The PostgreSQL and Redis services have no public domains or TCP proxies.

## Configuration

```
RAILS_ENV=production
SELF_HOSTED=true
PRODUCT_NAME=Milo
BRAND_NAME=
PORT=3000
BINDING=0.0.0.0
RAILS_FORCE_SSL=true
RAILS_ASSUME_SSL=true
RAILS_MAX_THREADS=3
RAILS_AI_MAX_THREADS=1
WEB_CONCURRENCY=1
RAILWAY_RUN_UID=0
ONBOARDING_STATE=closed
REQUIRE_EMAIL_CONFIRMATION=false
```

`DATABASE_URL` and `REDIS_URL` use private Railway domains and unique passwords. `APP_DOMAIN` and `ALLOWED_HOSTS` reference `RAILWAY_PUBLIC_DOMAIN`. `SECRET_KEY_BASE` and all three `ACTIVE_RECORD_ENCRYPTION_*` keys are stable protected configuration: preserve them across deployments and backups. Never put passwords, keys or login cookies in the APK or repository.

The owner is created before handoff with preview features enabled, exposing My day, bills, goals and portfolio. Open registration stays closed; the owner controls household invitations. Bank sync, AI, market data and email providers require their own configuration and any applicable provider subscriptions. Hosting approval does not subscribe to those providers.

## Budget

The user authorized **$30/month additional hosting**, with the understanding that this is a budget, not an automatic project billing cutoff. CPU and memory ceilings apply only to the three new services. No workspace-wide billing limit or plan upgrade was applied, since that could affect unrelated projects.

Railway bills actual consumption. At rates checked on 2026-12-02, holding all three services at their compute ceilings continuously would cost approximately $28/month, before storage, network traffic, backups and plan accounting. Normal personal use should consume less; inspect service metrics and the project usage breakdown, especially after large imports or attachment uploads. Storage is charged for data used, not the nominal 5 GB volume ceiling. A resource ceiling can throttle or restart an overloaded service; it is not a dollar spending cap.

Sources: https://docs.railway.com/pricing/plans and https://docs.railway.com/pricing/cost-control

## Recovery

The current Railway plan does not support manual volume snapshots or scheduled snapshots; those require Pro. No plan upgrade was made. Maintain an independent copy of:

1. A PostgreSQL custom-format dump made with the PostgreSQL 16 service's `pg_dump`.
2. The `/rails/storage` tree containing imports, attachments and exports.
3. The original encryption keys and server secrets, stored privately alongside recovery instructions.

The release verification restores a dump into a separate local database and verifies that the owner record decrypts using the backed-up keys. A one-time backup is not an automatic backup schedule. Copy fresh backups off the server regularly; an application data export is useful but does not replace a complete database/uploads/key backup.

## Release checks

Run the full Rails suite before pushing, then the applicable browser and Android checks. The connected APK must use `-PfinanceServer=https://milo-finance-production.up.railway.app`, increment its version and retain the existing Milo signing certificate. Verify fresh launch, account login, finance navigation, private My day persistence, file flows and preservation of local offline records.

Temporary release-check services have no public endpoints and use a separate PostgreSQL instance. Remove them after collecting results. Never run test database setup against the production database.
