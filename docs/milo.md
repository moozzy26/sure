# Milo in Sure

This fork incorporates the existing Milo React/Capacitor application as a signed-in Sure companion. The original Milo project is untouched. The imported source includes the latest local microphone, Maps fallback and Traccar work, together with the Android implementation and regression tests. The original AGPLv3 license remains in force for this fork.

## Open and use Milo

1. Enable **Settings → Preferences → Preview features** in Sure.
2. Choose **Milo** in the desktop or mobile navigation, or visit `/milo`.
3. Use Home, Reminders, Money and More. More contains Lists, Places, future earnings, backup transfer and Sure account copying.

The React application has its own page to preserve Milo's interface without leaking its CSS into Sure. **Back to Sure** returns to the normal dashboard. Access requires an authenticated, non-guest user with preview features enabled. The JavaScript assets are public, but there is no public Milo HTML entry point or public data endpoint.

## Records, privacy and concurrency

In Sure, the complete version-3 Milo document is stored under the signed-in user's `preferences["milo"]`, using Sure's existing JSONB column and locked-preferences writer. No database migration is required. Records are private to that user, including from other members of the same family. Server operators retain the normal access associated with operating a Sure database; this is not end-to-end encryption.

The document includes reminders, tasks and list names, saved places, money entries, future earnings, monthly budgets/savings goals and the dated savings target. It is validated server-side, capped at 2 MB, and checked for valid integer money, dates, currencies, unique record IDs and allowed fields. The document and import contents are filtered from Rails request logs.

Each write requires the revision read at startup and the identity of the user whose page loaded. A stale tab, another device's edit, or a changed login causes a conflict instead of replacing newer records. Reload to read the latest version. Writes require Sure's normal CSRF token and cookie authentication. Responses use `Cache-Control: no-store`. Saved records are not cached in browser storage. Unsaved voice drafts and incidental map preferences use per-user session storage in Sure.

This provides server-backed persistence across devices, not real-time merging or offline server writes. The current document and one recovery copy share the user preferences row; installations needing substantially larger datasets should migrate this bounded store to a dedicated table before increasing its limits.

## Import existing Milo data

Export a backup from the standalone Milo app, then choose **More → Import backup** in Sure. Inspect the counts and confirm replacement. The current server document is retained atomically as the recovery copy. **Export data from before last import** retrieves that copy after reload. Importing is explicit; the installer and this repository contain no personal records or saved phone backups.

The existing standalone Android app remains device-local. It does not automatically connect to this Sure server. Opening Sure's `/milo` page on a phone uses the server-backed version. Keeping native offline voice and scheduled alarms requires the standalone APK and manual backup transfer.

Milo 1.7 adds **More → Milo and Sure → Open Milo in Sure** to the standalone
app. Enter the HTTPS address of your Milo-enabled Sure installation. The app
remembers the address and opens `/milo` in the system browser, where you sign in.
No credentials or offline records are sent by the launcher. **Forget server
address** removes that preference without deleting records. This shortcut does
not provide automatic synchronization or deploy a Sure server.

## Copy financial entries into Sure

**More → Milo and Sure** lists writable, visible, manual cash accounts. Choose one with the same currency, then click **Copy saved money entries**. Create an appropriate account in Sure first if none is available.

Only received income and recorded expenses are copied. Future earnings, goals, reminders and tasks are not converted to transactions. Amounts are converted from integer hundredths to decimal units; inflows use Sure's negative sign and expenses its positive sign. A transaction wraps each copy batch. Sure account synchronization runs after new entries are saved.

The copy uses a per-user, per-record identifier under the `milo` source. Repeating a copy to the same account skips records already copied there. This is an explicit one-way copy: subsequent edits or deletions are independent, and copying to a different account creates a second set there. It is not reconciliation or automatic bank synchronization.

## Platform behavior

- Web voice uses browser speech recognition where supported, with the existing review/correction flow and typed fallback. The browser's speech provider may process audio online. Native Android offline English Whisper code is retained.
- Browser reminders alert while Milo is running; closed-browser alarms are not supplied by this integration. The standalone Android implementation retains scheduled local notifications, subject to device permissions and battery restrictions.
- Saved places support Google Maps and browser fallback. Directions require an external map service.
- Traccar requires the user's own HTTPS server, token, reporting device and CORS configuration allowing the Sure origin. The browser contacts that server directly. Tokens stay in component memory and are excluded from records and backups. Only the Milo page allows HTTPS connections for this feature; Sure's global CSP is unchanged.

## Build and checks

The checked-in `public/milo-assets` bundle lets normal Sure installations and Docker builds serve Milo without installing Node at runtime. Regenerate it whenever Milo source changes:

```sh
npm ci --prefix milo
npm run --prefix milo test
npm run --prefix milo typecheck
npm run --prefix milo lint:design
npm run --prefix milo build
ruby test/models/milo/document_test.rb
bin/rails test test/controllers/milo_controller_test.rb
DISABLE_PARALLELIZATION=true bin/rails test test/system/milo_test.rb
bin/rails test
```

The build deliberately removes its generated static HTML; Rails renders the authenticated shell with a CSRF token and user identity. A dedicated workflow verifies the TypeScript tests, type checking and committed asset freshness. Run the repository's full pre-PR checklist before publishing changes or opening a PR.

The Android sources live under `milo/android`. `npm run --prefix milo build:android:web` builds the standalone interface. From `milo`, run `python3 scripts/setup-whisper.py` and `npm run sync:android` before Gradle. Native compilation requires JDK 21, Android SDK 36, NDK 27.1.12297006 and CMake 3.22.1. The setup script fetches pinned Whisper sources into `vendor/whisper.cpp` and verifies the pinned model checksum. Models, build caches, signing keys, private backups and APKs are not committed. Keep the original signing key and increment the version code for future APKs. Version 1.7.0 uses version code 9; installers are distributed separately from source.

Outtrue/Oxlint checks run from `milo/` and require Node 22.18 or later. See
[the design-lint baseline](../milo/lint/README.md) for existing-code allowances.
Sure's existing Biome checks remain separate and unchanged.

## Verification boundaries

Unit tests cover money, dates, legacy backups, voice parsing/recognition lifecycle, Traccar parsing and transport, and the Sure storage client. Ruby document tests exercise server-side input validation independently of a database. Rails controller tests cover authentication, preview access, per-user storage, stale revisions, import recovery, currency checks and transaction copying.

The Milo system test uses a real browser and Rails backend to verify task persistence after reload and repeat-safe copying into a Sure account.

Browser checks against a test-only backend establish rendered frontend behavior; they do not establish Rails endpoint behavior. The Rails tests must run with the repository's required Ruby and an isolated PostgreSQL test database before this branch is pushed. Real microphone accuracy, closed-app Android alarms, a live Traccar device and a production Sure deployment require their respective runtime environments.
