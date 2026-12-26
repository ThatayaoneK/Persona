# Persona implementation progress

## Current status
Persona remains a React Native/Expo application, with Expo Web serving as its responsive website target. The shared screens now switch to a desktop shell at 900px: persistent archive sidebar, desktop header, centered reading column, and a dedicated capture action. The mobile bottom tab bar and floating Capture action remain active below that breakpoint. Shared colors have been aligned to the Figma design tokens. The existing native routes and SQLite data layer are unchanged. The web dev/build scripts are `pnpm web` and `pnpm build:web`.

Persona is a React Native/Expo application using Expo Router and native components. The Expo web target is being finished first. The web dev server now starts and the app loads in a browser. I checked these flows in the browser preview:

- Overview loads with an empty archive on a fresh browser database.
- Capture opens the entry form, and saving returns to Overview.
- The saved entry shows on Overview at once (the archive list reloads when a screen regains focus).
- After a page reload, the saved entry is still listed.

The web build uses `web.output: "static"`, `react-dom` 19.3.0, and the two Cross-Origin headers (`Cross-Origin-Embedder-Policy: credentialless`, `Cross-Origin-Opener-Policy: same-origin`). The headers are set in `app.json` through the expo-router plugin; Expo's dev server applies them to the HTML response, and the web export records them for compatible hosting. They make `SharedArrayBuffer` available, which `expo-sqlite` needs on the web.

## Known web issues
- The Ionicons font request gets a 500 error through this VM's preview proxy. The dev server rejects the font request because the proxy does not pass the Host header. The font file itself serves fine (checked with curl and a plain fetch). Icons show as empty boxes in the preview. Not verified on a real web host yet.
- Dev-only WebSocket messages (`/expo-dev-plugins/broadcast`) also fail through the preview proxy with 403. They do not block the app.
- Responsive desktop navigation and constrained content widths have now been implemented; browser verification of the new desktop layout is still pending.

The repository still contains an unused legacy web prototype at `src/App.tsx` with browser-only APIs. Expo routes do not import it. It is not the app shown by the Expo server.

## Recent clarity changes
- Removed the hard-coded “Alex” greeting.
- Replaced an unsaved monthly-focus text field with a clear note that monthly planning is not ready.
- Labelled Wrapped as a local preview and stated it is not a complete report.
- Removed the non-functional share action and stated sharing is unavailable.
- Replaced the export action with a clear unavailable message.
- Search now works on Personal and Work as well as Timeline. Timeline edits stay tied to the Timeline request that opened it.
- The archive list reloads when a screen regains focus, so saved or deleted entries show without a reload.

## Responsive website pass — 26 December 2026
- Added a persistent desktop sidebar at 900px and above, with Overview, Personal, Work, Timeline, Wrapped, and Capture navigation.
- Kept the existing mobile tab bar and floating Capture action below the desktop breakpoint.
- Constrained desktop reading width and aligned the shared palette to the Figma ivory, forest, and sage tokens.
- Added the Figma Source Serif 4 / Roboto web font setup and page metadata in `app/+html.tsx`.
- Added `pnpm web` and `pnpm build:web` scripts. The existing Expo static web output remains enabled.
- Updated `AGENTS.md` to document Expo Web as a first-class responsive target while preserving the native app.
- Validation of this responsive pass is pending: the execution environment could not reach GitHub to clone the branch and run the local typecheck/export. Existing checks below predate this pass.

## Checks
- `corepack pnpm run typecheck` — passed after these changes.
- `corepack pnpm test` — 3 validator tests passed.
- `git diff --check` — passed.
- `corepack pnpm exec expo export --platform web` — passed after removing the redundant Metro header middleware; the export records both headers in `dist/_expo/.routes.json`.
- Browser check (preview, Chromium): `crossOriginIsolated: true`, `SharedArrayBuffer` available; Overview empty state, create entry, list updates after save, entry survives page reload. No device testing was done.

## Incomplete scope
Auth, backend, sync, audio/AI, evidence, reminders, full reporting/sharing, and exports remain incomplete. No AWS resources were created. Android tools and cloud credentials are unavailable. See `BACKLOG.md` for scope and acceptance criteria.
