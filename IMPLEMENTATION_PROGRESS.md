# Persona implementation progress

Updated 29 December 2026. "Verified" means exercised in Chromium against the exported website, plus unit tests that run the app's own SQL on real SQLite. **Nothing here has been run on a real iPhone or Android phone yet.** Every push that changes the app also runs the archive checks in `e2e/phone.mjs` on an Android emulator. The iOS bundle compiles.

## Working on the device
| Feature | Where | Verified |
| --- | --- | --- |
| Archive: create, edit, delete, dates, append-only history, search and combined filters | `src/features/archive`, `src/features/entry` | Yes |
| Monthly plan: any month, start and target dates, carry forward as the same record, a reflection per month | `src/features/monthly`, `app/monthly-plan.tsx` | Yes |
| Voice notes: record, play, remove. Audio is stored in SQLite with its entry | `src/components/VoiceNotes.tsx` | Yes, with a simulated microphone |
| Photos, files (up to 20 MB each) and links on any entry | `src/components/Attachments.tsx`, `src/components/Links.tsx` | Yes, on the website. The phone photo picker is written but not tried |
| Projects and clients, linked entries, and reflections about an entry | `src/features/entry`, `src/components/LinkedEntries.tsx` | Yes |
| Unsorted captures: an entry can be kept as "Not sure yet" and given a type later, or never. It counts as finished, so it is never shown as open or late | `src/features/unsorted`, `app/unsorted.tsx` | Yes |
| Life threads: a name and a story made of any entries, in order, with the person's own updates and changes of direction. Kept as a record with `extra.thread`, so it syncs and is backed up like an entry | `src/features/threads`, `app/threads.tsx`, `app/thread.tsx` | Yes |
| Milestones: a mark on any entry, shown in lists, in Timeline's filter, in threads and in Wrapped | `extra.milestone` | Yes |
| Professional profile: a headline, a few lines, and finished Work records the person ticks, with each skill listed beside the records that show it. Kept as one record with `extra.profile`, so it syncs | `src/features/profile`, `app/profile.tsx` | Yes |
| Case studies: one project from its aim to its outcome, made from ticked records without adding any words | `src/features/profile/paper.ts`, `app/export-work.tsx` | Yes |
| Memories: one earlier moment on Overview, every day, week, month or never. Only finished entries, reflections and interests; types and single entries can be left out | `src/features/memories`, `app/reminders.tsx` | Yes |
| Growth map: skills in the person's own words on any entry, shown as curious about, learning, or shown in what they did. Only something done or reached shows a skill; a finished course does not. "Add a time you used it" opens Capture with the skill filled in | `src/features/growth`, `app/growth.tsx` | Yes |
| Life at a glance: Timeline as years and months, with milestones and life threads | `src/features/archive/GlanceView.tsx` | Yes |
| In-app reminders, shown on Overview when Persona is opened. There are no phone notifications: five kinds, preferred time, quiet hours | `src/features/reminders` | Yes |
| Overview: counts, coming up, in progress, worth remembering | `src/features/overview` | Yes |
| Wrapped for finished years, hidden until one is over, with months, photos, reflections and seven sections; month and quarter reviews from the monthly plan; consent-based sharing | `src/features/wrapped` | Yes |
| Professional export: five-sheet workbook and PDF from chosen Work records | `src/features/export`, `app/export-work.tsx` | Workbook yes. On the web, PDF uses the browser's print window |
| Full backup and restore as one ZIP, written and read one file at a time, with every part checked before anything is restored | `app/backup.tsx`, `src/features/export` | Yes. Phones use a different way to write the file, which has not been tried |
| Account: create, confirm by email, sign in, reset password, sign out, delete | `src/features/account`, `app/account.tsx`, `app/reset-password.tsx`, `src/services/supabase.ts` | On the live project on 29 December 2026: signing in, the introduction, an empty account, an expired and a revoked sign-in, offline, signing out, another person on the same device, the links from both emails, choosing a new password, deletion. Not yet: the emails themselves arriving in a real inbox with the new sign-up form |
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
- `e2e/layout.mjs` opens every screen at 390, 768, 1024, 1280 and 1440 px with long made-up words and fails when something sticks out, is cut off or overlaps. The "Live website" workflow runs it on the published site. Between 600 and 900 px a browser shows the app layout in a 720 px column.
- In a browser 900 px or wider, Persona is laid out as a website (`useSite`, `src/components/Site.tsx`): a menu across the top with real links, a footer, and pages in columns. Personal, Work and Timeline keep search and filters in view at the side. Reading and writing an entry have a main column and a side column. A browser at phone size and the installed app keep the app layout, and a large tablet running the app keeps the menu at the side. Every menu asks before leaving a page with unsaved words (`useMenu`).
- Capture is the only button for adding an entry on the main screens. The monthly reflection is written in the monthly plan.
- Words typed for a new entry are kept on the device until they are saved or let go, so the Back button or a reload does not lose them. Photos, files and recordings are kept too, see Voice capture.
- While Persona is in view and signed in, it looks for changes from other devices every 15 seconds.
- While nobody is signed in, Overview says that entries are only on this device and leads to signing in.
- Settings do not sync. The app says so.
- Links in account emails only work once the website address is on the Supabase project's list of allowed redirects.
- The website opens offline after one complete visit. A new version is downloaded in the background and used the next time Persona opens.
- "System" appearance is read when Persona opens, so a change while it is open applies the next time.
- Browsers keep the archive without separate encryption, and the app says so. Phones encrypt it, as described below.
- A backup file is limited to 4 GB, the most that every ZIP app can open.
- The five workbook sheets (Summary, Achievements, Activities, Goals, Learning and reflections) are a best guess. The approved Canva reference was not available.

## Protection on a phone
- What it is for: someone who gets the app's files, for example from a lost phone, a computer it was connected to, or a copied backup. It does not help against someone who can unlock the phone and open Persona.
- The archive is encrypted with SQLCipher (`src/services/privateArchive.ts`). Its random key is in the Android Keystore or iOS Keychain through `expo-secure-store`. An archive from before is copied, the copy is opened and compared, and only then does the original go.
- If a phone cannot encrypt or keep the key, the archive stays unencrypted, Settings says so, and it is tried again at the next start. Expo Go is such a case.
- If the key is gone, for example after files were copied to another phone, the locked archive is kept aside and a new one can start. Android's own cloud backup of the app is off, so a copy without its key does not appear that way.
- The sign-in is in secure storage too (`src/services/secureSessions.ts`). Browsers keep it in their own storage.
- Copies made for sharing, playing or picking a file are removed at the next start.

## Voice capture
- The flow: record, stop, the words appear, correct them, "Fill in the entry", check or take out each field, save. Nothing reaches the archive before Save. Every step can be skipped.
- **Recording.** Phones deliver raw sound (`src/services/recorder.ts`), kept as G.711 µ-law WAV, about 1 MB a minute. This replaced Android's MediaRecorder, which failed on a real phone for a reason that is not proven. Browsers use MediaRecorder (`recorder.web.ts`). A recording is at most 30 minutes.
- **Nothing is lost.** Every 3 seconds the sound is written to `draft_files` and `draft_pieces` on the device (`src/services/captures.ts`). A recording that was cut off is made whole up to its last piece, waits in the form it belongs to, and Overview says that it is there. Saving the entry removes the draft in the same step, and a retry keeps the same entry id, so nothing is saved twice.
- **Writing it down** (`src/services/speech`). Screens only know the `SpeechEngine` interface. The order is: the device's own recogniser, only where it is guaranteed to work on the device, then Whisper on the device. Nothing falls back to a service on the internet.
  - Android 13 or newer: Android's on-device recogniser, when it has English installed. iPhone: Apple's on-device recogniser.
  - Google Chrome on a computer: its local recogniser (`processLocally`). Other browsers are not asked, because Chromium without that part crashes the page.
  - Everything else: Whisper (`base.en`, whisper.cpp, about 57 MB, English only). It is downloaded once from Hugging Face after the person agrees, checked by its SHA-256, and can be removed under Settings, Voice. After that it works offline.
- **Filling in** (`src/features/voice/extract.ts`) uses fixed rules on the device. It fills what was said clearly, offers a choice where two readings are possible, and leaves the rest blank. It never replaces what was typed. What was said is kept in `extra.transcript` when the note does not already hold it word for word, up to 12,000 characters.
- **Online help is off.** `supabase/functions/voice` and `supabase/optional/voice_usage.sql` are not deployed or run, `extra.cloudVoice` is not set, and no provider was called. Its README has the steps, limits and prices.
- Tested in Chromium with a pretend microphone (`e2e/voice.mjs`), and with a real spoken sentence and the real Whisper (`e2e/whisper.mjs`). In a cloud machine, 8 seconds of speech took 16 seconds to write down in the browser; a phone's browser will be slower.
- Not tested: a real phone, an iPhone, Safari and Firefox recording, Chrome's and the phones' own recognisers, accents and noisy places.

## Not built
Phone notifications.

## Supabase
The app points at the Persona project through `extra.supabase` in `app.json`. `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` override it. The publishable key is meant to be public; a secret key must never be added. The schema is `supabase/migrations`. The first two files were run on the live project by hand in the SQL editor on 27 December 2026, so Supabase's own migration list does not show them. Do not run them again. `supabase/verify.sql` only reads: run it on the live project, and its `mark` must equal the first line of `supabase/expected.txt`. With the first three files it was `0b1b3996824f6631ee08d44663b38ae6`, and the live project matched on 28 December 2026. `20261228120000_details_and_files.sql` was run the same way on 28 December 2026. `20261228210000_more_about_entries.sql` was run the same way. On 29 December 2026 `verify.sql` gave `ae5c742ec241edf93efd9f0073f95944` on the live project, the first line of `expected.txt`, so all four files are in place and none should be run again.

## Hosting
The website is at https://persona.kekabilet.workers.dev. Cloudflare, chosen by the product owner on 28 December 2026. It runs as a Worker that only serves static files, described in `wrangler.jsonc`, because Cloudflare now offers that form for new sites instead of Pages. Branch `Dev`, build command `pnpm run build:web`, deploy command `npx wrangler deploy`, preview builds off, no variables needed. Every push to `Dev` publishes the site. `public/_redirects` sends every `/entry/...` address to one page, `public/_headers` sets security headers, and `scripts/offline.mjs` prepares the export. To check a site that is online: `node e2e/website.mjs chromium https://address`.

## Data rules
- Change the schema only by adding a step to `migrations` in `src/services/database.ts`. Never edit a released step.
- Change the account side only by adding a file to `supabase/migrations`. The sync tests run those files on Postgres, `syncStress.test.mjs` lets three devices with a poor connection change things at random, and `accountSetup.test.mjs` compares the result with `supabase/expected.txt`.
- `database.test.mjs` upgrades an archive from every earlier version, and fails if a released step was edited.
- Writes go through `transaction` in `src/services/database.ts`, because everything shares one connection.
- `src/App.tsx` is the old web prototype, kept as a design reference. Nothing imports it.

## Checks
`pnpm run typecheck`, `pnpm test`, `pnpm run build:web`, then `node e2e/website.mjs chromium` (or `firefox`, `webkit`) and `node e2e/voice.mjs`. GitHub runs all of these on every push to Dev.

## How a period is counted

`src/features/archive/days.ts` holds the rules, and the reviews, Wrapped and the monthly plan all use them.

- **Happened in the period.** An entry has one day: when it was completed, or its own date for a reflection, an interest or something not sorted. The headline, the month bars, the numbers and the lists count only these, once each, so they agree.
- **Belongs to the period without having happened in it.** Planned for it, under way, paused, let go, or finished later. Listed apart under "What was under way" and "Planned, paused or let go", and never counted as done.
- **Reflections written for its months.** Shown in the person's words and not counted as entries.
- **Written down.** The first day in an entry's history. The review says how many moments were written down after the period, and how many earlier ones were written down during it.

The day something was completed can be corrected in Edit. When it was completed on its own date, correcting that date moves both. Statuses are read as they are now, so a review of an old month shows a plan that was let go since as let go.
