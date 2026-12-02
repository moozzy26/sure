# Milo companion source

Imported from the user's existing Milo app, including its Android, voice, money, reminder, list, place and Traccar features. The original project has not been modified.

Read [the Sure integration guide](../docs/milo.md) for storage, backup import, money copying and platform limits. `npm ci`, `npm test`, `npm run typecheck` and `npm run build` validate and regenerate the Sure web bundle. `npm run build:android:web` builds the device-local interface.

Version 2.0.0 (Android version code 10) uses **Sure as the main app and codebase**.
After connecting the server once, normal launches open Sure's dashboard directly.
All of Sure's finance features remain in their original Rails interface. The
“My day” dashboard card and navigation bring Milo's reminders, lists, saved
places and voice into that app. The original local companion is retained as an
offline fallback and migration source, rather than the main interface.

The trusted HTTPS server runs in a Capacitor activity with native voice,
notifications and file support. Native bridges are origin-scoped and restricted
to the main frame; external destinations do not receive them. A current Android
System WebView with document-start injection and scoped messaging is required.
Invalid TLS certificates and insecure navigation are rejected. Sign-in pages
clear scheduled phone notifications and pending speech to avoid retaining them
across accounts. Ordinary finance pages and all account permissions remain Sure's.

A running backend is required. Configure it once or bake its origin with Gradle
`-PfinanceServer=https://...`. Only connect a trusted server running this fork.
The deployment proposal in `../deploy/milo/README.md` has not been deployed.
Provider-specific SSO, passkeys and bank links need final-domain verification.
Server companion data and legacy device data remain separate until explicit import.

Use Node 22.18+ and run `npm run lint:design` for the Outtrue/Oxlint checks.
Existing imported-code allowances are documented in [lint/README.md](lint/README.md).

The Sure adapter is `lib/sure.ts`; `lib/device.ts` selects it only when the authenticated Rails page identifies the current user. The offline Android companion retains its device storage; the connected Android app uses Rails storage and the same native plugins. Private phone data and signing material are intentionally absent.
