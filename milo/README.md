# Milo companion source

Imported from the user's existing Milo app, including its Android, voice, money, reminder, list, place and Traccar features. The original project has not been modified.

Read [the Sure integration guide](../docs/milo.md) for storage, backup import, money copying and platform limits. `npm ci`, `npm test`, `npm run typecheck` and `npm run build` validate and regenerate the Sure web bundle. `npm run build:android:web` builds the device-local interface.

Version 1.7.0 (Android version code 9) includes the Sure browser launcher under
More, microphone diagnostics, browser Maps fallback and optional Traccar viewing.
The launcher remembers only an HTTPS server address. Transfer records explicitly
with export/import; the native app and Sure do not automatically synchronize.

Use Node 22.18+ and run `npm run lint:design` for the Outtrue/Oxlint checks.
Existing imported-code allowances are documented in [lint/README.md](lint/README.md).

The Sure adapter is `lib/sure.ts`; `lib/device.ts` selects it only when the authenticated Rails page identifies the current user. Native Android retains its existing storage and plugins. Private phone data and signing material are intentionally absent.
