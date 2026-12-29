# Persona Technical Requirements Document

## Mobile architecture
- React Native, Expo, TypeScript, Expo Router.
- SQLite is durable local persistence; PostgreSQL is the remote source of truth.
- Zustand for suitable client state; TanStack Query for server state when server APIs exist.
- Keep route screens in `app/`; reusable components, features, hooks, services, utilities, and types in matching `src/` folders.
- Strong types, validated inputs, clear service boundaries, centralized error handling, structured logs, and automated tests.

## Backend architecture decision
Supabase, chosen by the product owner on 27 December 2026 in place of AWS. Supabase Auth for identity, Supabase Postgres as the system of record, and private Supabase Storage for attachments and audio when those are built. The app talks to Postgres through the functions in `supabase/migrations`. AI and transcription calls go through a server function and a provider abstraction, never from the app. Start search with PostgreSQL full-text search.

Stay within the free plan unless the owner approves a cost.

## Identity, authorization, and database safety
- Use the verified Supabase Auth identity; never trust a client-supplied owner ID.
- Check ownership with PostgreSQL Row Level Security (RLS).
- Use UUIDs, parameterized SQL, validation, least privilege, and private storage objects.
- Keep credentials and provider keys out of the mobile bundle.

## Data and sync
- Generate stable UUIDs on device and preserve original capture times.
- Use a durable local outbox, idempotency keys, retries/backoff, server versions, and conflict states.
- Do not overwrite newer server data or remove local data on failure. Make resolution explicit.
- Keep SQLite migrations and export/import paths. Phones encrypt the local archive with a key in the system's secure storage. The threat it covers and its limits are in `IMPLEMENTATION_PROGRESS.md`. Browsers do not, and the app must say which applies.

## Services
- Transcription and extraction run on the device first (`src/services/speech`, `src/features/voice`). The optional backend AI provider abstraction (`supabase/functions/voice`, not deployed) handles transcription, categorisation, extraction, progress/achievement extraction, and summaries. User reviews suggestions before saving.
- Supabase Storage stores file bytes; PostgreSQL stores attachment metadata and relationships.
- Notifications start in-app. Push requires a separate design/validation decision.

## Engineering and delivery
Use Expo-compatible dependencies and avoid web-only screen code. `react-native-web` is only for the Expo web export target, not the product UI architecture. Test domain logic, persistence, migrations, permissions, sync retries/conflicts, and end-to-end user flows. Do not claim production readiness until device/security/release checks pass.
