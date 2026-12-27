# Persona implementation progress

Updated 27 December 2026. "Verified" means exercised in Chromium against the exported website, plus unit tests that run the app's own SQL on real SQLite. **Nothing here has been run on an iPhone or Android device yet.** The iOS and Android bundles compile.

## Working on the device
| Feature | Where | Verified |
| --- | --- | --- |
| Archive: create, edit, delete, dates, append-only history, search and combined filters | `src/features/archive`, `app/entry/[id].tsx` | Yes |
| Monthly plan: any month, start and target dates, carry forward as the same record, a reflection per month | `src/features/monthly`, `app/monthly-plan.tsx` | Yes |
| Voice notes: record, play, remove. Audio is stored in SQLite with its entry | `src/components/VoiceNotes.tsx` | Yes, with a simulated microphone |
| In-app reminders: five kinds, preferred time, quiet hours | `src/features/reminders` | Yes |
| Overview: counts, coming up, in progress, worth remembering | `src/features/overview` | Yes |
| Wrapped: any year, seven sections, month counts, consent-based sharing | `src/features/wrapped` | Yes |
| Professional export: five-sheet workbook and PDF from chosen Work records | `src/features/export`, `app/export-work.tsx` | Workbook yes. On the web, PDF uses the browser's print window |
| Full backup and restore as one ZIP | `app/backup.tsx` | Yes |
| Settings: name, light and dark appearance, erase everything, first-run welcome | `src/features/preferences` | Yes |

## Known limits
- On the web, Persona can be open in one tab at a time. The SQLite browser storage allows a single connection. A second tab explains this.
- The website needs the `Cross-Origin-Embedder-Policy` and `Cross-Origin-Opener-Policy` headers from its host, or the database cannot open.
- "System" appearance is read when Persona opens, so a change while it is open applies the next time.
- The local database is not separately encrypted, and the app says so.
- The five workbook sheets (Summary, Achievements, Activities, Goals, Learning and reflections) are a best guess. The approved Canva reference was not available.

## Not built
Accounts, sync, transcription and AI suggestions, evidence attachments, and phone notifications. No cloud resources have been created.

## Data rules
- Change the schema only by adding a step to `migrations` in `src/services/database.ts`. Never edit a released step.
- `src/App.tsx` is the old web prototype, kept as a design reference. Nothing imports it.

## Checks
`pnpm run typecheck`, `pnpm test`, `pnpm run build:web`
