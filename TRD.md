# Persona Technical Requirements Document

## Mobile architecture
- React Native, Expo, TypeScript, Expo Router.
- SQLite is durable local persistence; PostgreSQL is the remote source of truth.
- Zustand for suitable client state; TanStack Query for server state when server APIs exist.
- Keep route screens in `app/`; reusable components, features, hooks, services, utilities, and types in matching `src/` folders.
- Strong types, validated inputs, clear service boundaries, centralized error handling, structured logs, and automated tests.

## Backend architecture decision
Use Cognito for identity; API Gateway HTTP API and Lambda for application operations; PostgreSQL on RDS as the system of record, with RDS Proxy where connection load requires it; private S3 for attachments and audio. All AI and transcription calls go through backend services and a provider abstraction. Start search with PostgreSQL full-text search. Use CDK or equivalent infrastructure as code. Amplify may host the frontend/build workflow, but Amplify Data/DynamoDB must not replace PostgreSQL.

No cloud resources are provisioned by this plan. Service accounts, costs, and deployment require explicit user approval.

## Identity, authorization, and database safety
- Map verified Cognito identity to the server-side user ID; never trust a client-supplied owner ID.
- Check ownership in backend handlers and PostgreSQL Row Level Security (RLS).
- Set per-request database identity safely and reset it in pooled connections to prevent context leakage.
- Use UUIDs, parameterized SQL, validation, least privilege, and private S3 objects.
- Keep credentials and provider keys out of the mobile bundle.

## Data and sync
- Generate stable UUIDs on device and preserve original capture times.
- Use a durable local outbox, idempotency keys, retries/backoff, server versions, and conflict states.
- Do not overwrite newer server data or remove local data on failure. Make resolution explicit.
- Keep SQLite migrations and export/import paths. Local encryption needs a threat-model and platform design decision before claiming sensitive-data protection.

## Services
- Backend AI provider abstraction handles transcription, categorisation, extraction, progress/achievement extraction, and summaries. User reviews suggestions before saving.
- S3 stores file bytes; PostgreSQL stores attachment metadata and relationships.
- Notifications start in-app. Push requires a separate design/validation decision.

## Engineering and delivery
Use Expo-compatible dependencies and avoid web-only screen code. `react-native-web` is only for the Expo web export target, not the product UI architecture. Test domain logic, persistence, migrations, permissions, sync retries/conflicts, and end-to-end user flows. Do not claim production readiness until device/security/release checks pass.
