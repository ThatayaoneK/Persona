# Persona Database Design

## Source of truth
SQLite is the local mobile store. PostgreSQL is the remote source of truth. The app must remain useful offline and must not silently discard unsynced data.

## Core relational entities
- `users`: identity mapping and preferences.
- `projects`: professional projects/clients.
- `activities`: personal/professional records, workspace, type, status, dates, description, optional project relationship.
- `activity_updates`: append-only dated history.
- `reflections` and `reflection_activities`: reflection records and links to activities.
- `evidence`: metadata and private object references; file bytes live in private S3.
- `voice_entries`: recording/transcription metadata and storage references.
- `reminders`: user configuration.
- `shares` and `share_records`: explicit sharing grants and selected records.
- `exports` and `export_files`: export jobs and generated file metadata.

Use UUID identifiers. Activity fields include owner, workspace, type, status, start date, target date, completion date, description, and optional project. Preserve activity updates rather than overwriting history. Keep evidence metadata separate from file bytes and voice metadata separate from audio objects.

## Security
Enable PostgreSQL Row Level Security. Validate ownership in application services and database policies. Derive user context from verified Cognito identity, not client input. Set/reset request context safely for pooled connections. Validate polymorphic share record references in backend logic or use typed relational links.

## Offline synchronization
Local records use stable client UUIDs, original timestamps, an outbox, idempotency keys, retries, server versions, conflict detection, and explicit safe resolution. Keep local changes until confirmed. Sync state values: local-only, pending, syncing, synced, needs-attention.

## Schema migration
Version all SQLite and PostgreSQL schema changes. Test upgrades against existing local data. Never reset a user's local database as a migration strategy.
