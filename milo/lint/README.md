# Design-system checks

Run `npm run lint:design` from `milo/`. Outtrue 0.5 with Oxlint checks the React
surfaces alongside the existing TypeScript and behavioral checks. Sure's root
Biome configuration remains unchanged and continues to check Rails JavaScript.

The existing Milo stylesheet remains the visual source of truth. The `app/ui`
primitives wrap its button variants and input styling. The alias `@/` resolves to
this package root; the theme source is `app/globals.css`.

`design-system-baseline.json` records existing violations in the imported Milo
code as of the 1.7 release. The new server connection screen, URL validation and primitives
have no baseline allowances. Counts must decrease as those older surfaces are
improved; do not regenerate the baseline to accept new violations. The baseline
does not mean the imported app is fully compliant with Outtrue.

The main app and its revised landing-page concept use Sure's neutral surfaces,
green financial accents and reusable components. The Rails dashboard card uses
existing `DS::Card` and `DS::Link` components and semantic classes. Its checks are
Rails/ERB checks, not this React linter. The offline companion continues to use
Milo's existing stylesheet and primitives. The generated concept is not a deployed
page or a React implementation covered by this linter.
