# Persona Engineering Backlog and Roadmap

Acceptance means verified behavior, not a rendered screen. Cloud work waits for explicit approval and configured credentials.

## Phase 0 — Foundation and audit
**Depends on:** none. **Status:** Expo/React Native foundation exists; hardening remains.
- Confirm native app architecture, routes, design references, typecheck/build, test setup.
- Acceptance: Expo Router starts; product screens use React Native; no web app entry is shipped; design gaps and test limits are documented.

## Phase 1 — Complete local archive (first implementation target)
**Depends on:** Phase 0. **Status:** done on the web, 27 December 2026. Phone testing is pending.
- Remove sample entries from the real-user startup path; create/edit local entries with stable IDs and timestamps; validate fields/status; preserve append-only update history; improve search/filters; show load/save errors and local-only state.
- Acceptance: blank install starts empty; saved entry survives restart; edits append dated history; search/filter returns correct records; failed writes do not report success or erase data; deletion is confirmed; no sample content is presented as user data.

## Phase 2 — Monthly cycle
**Depends on:** Phase 1. **Status:** done on the web. Phone testing is pending.
- Month navigation, dated intentions/commitments, progress, reflections, unexpected achievements, carry-forward without duplicate records.
- Acceptance: month history remains available; activity spans months; carry-forward preserves ID/history; reflection reopens for the chosen month.

## Phase 3 — Capture and AI
**Depends on:** Phase 1; AI/transcription backend for processing. **Status:** text and audio capture, transcription and suggestions on the device done. Online AI is prepared and switched off; it waits for a provider choice and a budget.
- Durable text/audio capture, transcription, extraction, editable suggestions, explicit approval, original fallback.
- Acceptance: processing failure preserves original; unknown facts remain blank; user can dismiss/edit/approve; no AI call originates in mobile code.

## Phase 4 — Identity and backend persistence
**Depends on:** architecture approval and cloud setup. **Status:** done on the live project. Account emails still need a check with a real inbox.
- Supabase Auth, Supabase Postgres, RLS and backend ownership checks, migrations.
- Acceptance: authenticated operations work; cross-user reads/writes fail; client owner IDs are ignored; secrets stay server-side; migration and access tests pass.

## Phase 5 — Offline synchronization
**Depends on:** Phases 1 and 4. **Status:** done on the live project. Voice notes included.
- Durable outbox, retries, idempotency, connectivity recovery, conflict detection/resolution, sync status.
- Acceptance: offline edits persist; reconnect syncs once; failures retain local data; conflicts cannot silently overwrite newer changes; status is visible.

## Phase 6 — Evidence and reflection links
**Depends on:** Phases 1, 4, 5. **Status:** done on the live project. Projects and clients for Work entries are included.
- Metadata and private uploads for photos, screenshots, URLs, documents, voice notes, written reflections; link reflections to activities.
- Acceptance: unauthorized download is denied; upload failure preserves local record; attached evidence is not labelled independently confirmed.

## Phase 7 — Reminders
**Depends on:** Phase 2. Push also depends on approved notification design. **Status:** in-app reminders done. Push not started.
- In-app reminder categories, schedules, preferred times, quiet hours. Validate push separately.
- Acceptance: user settings control reminders; quiet hours are honored; no false delivery confirmation.

## Phase 8 — Timeline and overview
**Depends on:** Phases 1 and 2; server search follows Phase 4. **Status:** done for local records.
- Chronology, combined search/filter, overview counts and summaries from actual records, upcoming milestones.
- Acceptance: counts match stored data; date order is correct; empty/loading/error/offline states are accurate.

## Phase 9 — Wrapped and exports
**Depends on:** Phases 1, 2, 4, and 6. **Status:** annual Wrapped (hidden until the year is over, as Faith asked on 2026-12-28), monthly and quarterly reviews, professional export, and full backup done.
- Private annual Wrapped and later monthly/quarterly reports; professional workbook (five named sheets) and readable PDF; full JSON/CSV/PDF/ZIP archive export with attachments and history; explicit sharing/export selection.
- Acceptance: calculations match records; output opens and is understandable; selection is reviewed; no automatic sharing; export history is truthful.

## Phase 10 — Hardening and release
**Depends on all shipped features.**
- Accessibility, performance, privacy/security review, device/offline/regression testing, recovery, release preparation.
- Acceptance: critical flows tested on Android/iOS; security and data integrity checks pass; production claims match verified evidence.

## External dependencies
The backend is the Persona project on Supabase, on its free plan. AI/transcription providers, service credentials, cost approvals, and push notification architecture require setup and explicit approval. Approved Figma exports and Canva workbook reference are needed for detailed design matching.
