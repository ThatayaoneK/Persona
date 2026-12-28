# Persona implementation progress

Updated 28 December 2026. "Verified" means exercised in Chromium against the exported website, plus unit tests that run the app's own SQL on real SQLite. **Nothing here has been run on an iPhone or Android device yet.** The iOS and Android bundles compile.

## Working on the device
| Feature | Where | Verified |
| --- | --- | --- |
| Archive: create, edit, delete, dates, append-only history, search and combined filters | `src/features/archive`, `src/features/entry` | Yes |
| Monthly plan: any month, start and target dates, carry forward as the same record, a reflection per month | `src/features/monthly`, `app/monthly-plan.tsx` | Yes |
| Voice notes: record, play, remove. Audio is stored in SQLite with its entry | `src/components/VoiceNotes.tsx` | Yes, with a simulated microphone |
| Photos, files (up to 20 MB each) and links on any entry | `src/components/Attachments.tsx`, `src/components/Links.tsx` | Yes, on the website. The phone photo picker is written but not tried |
| Projects and clients, linked entries, and reflections about an entry | `src/features/entry`, `src/components/LinkedEntries.tsx` | Yes |
| In-app reminders: five kinds, preferred time, quiet hours | `src/features/reminders` | Yes |
| Overview: counts, coming up, in progress, worth remembering | `src/features/overview` | Yes |
| Wrapped for finished years, hidden until one is over, with months, photos, reflections and seven sections; month and quarter reviews from the monthly plan; consent-based sharing | `src/features/wrapped` | Yes |
| Professional export: five-sheet workbook and PDF from chosen Work records | `src/features/export`, `app/export-work.tsx` | Workbook yes. On the web, PDF uses the browser's print window |
| Full backup and restore as one ZIP | `app/backup.tsx` | Yes |
| Account: create, confirm by email, sign in, reset password, sign out, delete | `app/account.tsx`, `app/reset-password.tsx`, `src/services/supabase.ts` | Sign-in, sign-out and deletion on the live project. Creating an account by email and resetting a password only against a local stand-in |
| Sync between devices: offline edits, retries, deletions, and a choice when a record changed in two places | `src/services/sync.ts`, `src/features/sync`, `app/sync-review.tsx` | Yes, two browsers on the live project, plus the migration on a local Postgres |
| Voice notes, photos and files between devices, in a private Supabase bucket | `src/services/sync.ts`, `src/services/supabase.ts` | Yes, two browsers on the live project, with a simulated microphone |
| Website: opens and works without a connection, installs like an app, works in any number of tabs at once, names each tab, warns before closing with unsaved words | `scripts`, `src/lib/offline.web.ts`, `src/services/browserDatabase.ts`, `src/lib/tabs.web.ts`, `app/+html.tsx` | Yes. The main path (saving with a photo, reload, backup, two tabs, offline) runs in Chromium, Firefox and WebKit on every push. The browser's own install prompt was not exercised |
| Settings: name, light and dark appearance, erase everything, first screen with sign-up, sign-in or no account, then a one-time introduction | `src/features/preferences` | Yes |

## Known limits
- On the web, any number of tabs share one archive. The browser lets one tab at a time open the SQLite files, so tabs pass them on automatically: each opens them when it has something to do and lets go when another tab asks or when it goes to the background. Changes appear in the other tabs by themselves. If the same record is edited in two tabs, the second save says so before it replaces anything. `src/services/browserDatabase.ts` talks to the worker inside `expo-sqlite` 58 directly, so check it with `node e2e/website.mjs chromium` after every `expo-sqlite` upgrade.
- Capture opens ready to write, with Save always in view. Words, a recording, a photo or a link is enough to save. An entry without a title is named after its first words, or after what was added. Something that already happened starts as completed. Status, progress, project, client, start and target dates and linked entries are under More details. A Kept message follows each save.
- An entry opens as a page to read. Edit opens the same writing screen as Capture, and saving returns to the page. Words typed over an entry are kept with the version they were typed over.
- An entry that is still open has "Add an update": a few words and, if wanted, a new status. Both go to its history. `isAutomatic` tells Persona's own history lines from a person's words, so only the words are searched.
- Search covers words, months, years, file names, updates and monthly reflections. Main lists draw 60 rows at a time.
- "Recent entries" follows the day an entry was added (the oldest line of its history), not the day it is about.
- The status `Abandoned` is shown as "Let go" (`statusNames`). Dates follow the device's own English, or British English on other devices.
- Types have plain names on every screen, such as "Something I did" (`kindNames`). The Excel, PDF and CSV files keep the short names.
- On a computer the menu stays beside every screen, and asks before leaving a page with unsaved words. Capture is the only button for adding an entry on the main screens. The monthly reflection is written in the monthly plan.
- Words typed for a new entry are kept on the device until they are saved or let go, so the Back button or a reload does not lose them. Photos, files and recordings that were not saved are not kept.
- While Persona is in view and signed in, it looks for changes from other devices every 15 seconds.
- Settings do not sync. The app says so.
- Links in account emails only work once the website address and `persona://` are on the Supabase project's list of allowed redirects.
- The website opens offline after one complete visit. A new version is downloaded in the background and used the next time Persona opens.
- "System" appearance is read when Persona opens, so a change while it is open applies the next time.
- The local database is not separately encrypted, and the app says so.
- The five workbook sheets (Summary, Achievements, Activities, Goals, Learning and reflections) are a best guess. The approved Canva reference was not available.

## Not built
Transcription and AI suggestions, and phone notifications.

## Supabase
The app points at the Persona project through `extra.supabase` in `app.json`. `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` override it. The publishable key is meant to be public; a secret key must never be added. The schema is `supabase/migrations`. The first two files were run on the live project by hand in the SQL editor on 27 December 2026, so Supabase's own migration list does not show them. Do not run them again. `20261228120000_details_and_files.sql` was run the same way on 28 December 2026. The app needs all three: on an account without the last one it keeps everything on the device and says the account is waiting for an update.

## Hosting
The website is at https://persona.kekabilet.workers.dev. Cloudflare, chosen by the product owner on 28 December 2026. It runs as a Worker that only serves static files, described in `wrangler.jsonc`, because Cloudflare now offers that form for new sites instead of Pages. Branch `Dev`, build command `pnpm run build:web`, deploy command `npx wrangler deploy`, preview builds off, no variables needed. Every push to `Dev` publishes the site. `public/_redirects` sends every `/entry/...` address to one page, `public/_headers` sets security headers, and `scripts/offline.mjs` prepares the export. To check a site that is online: `node e2e/website.mjs chromium https://address`.

## Data rules
- Change the schema only by adding a step to `migrations` in `src/services/database.ts`. Never edit a released step.
- Change the account side only by adding a file to `supabase/migrations`. `src/services/sync.test.mjs` runs those files on Postgres.
- Writes go through `transaction` in `src/services/database.ts`, because everything shares one connection.
- `src/App.tsx` is the old web prototype, kept as a design reference. Nothing imports it.

## Checks
`pnpm run typecheck`, `pnpm test`, `pnpm run build:web`, then `node e2e/website.mjs chromium` (or `firefox`, `webkit`). GitHub runs all of these on every push to Dev.
