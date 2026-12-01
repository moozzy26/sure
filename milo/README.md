# Milo companion source

Imported from the user's existing Milo app, including its Android, voice, money, reminder, list, place and Traccar features. The original project has not been modified.

Read [the Sure integration guide](../docs/milo.md) for storage, backup import, money copying and platform limits. `npm ci`, `npm test`, `npm run typecheck` and `npm run build` validate and regenerate the Sure web bundle. `npm run build:android:web` builds the device-local interface.

The Sure adapter is `lib/sure.ts`; `lib/device.ts` selects it only when the authenticated Rails page identifies the current user. Native Android retains its existing storage and plugins. Private phone data and signing material are intentionally absent.
