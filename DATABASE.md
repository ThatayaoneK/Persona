# Persona Database Design

## Source of truth
SQLite is the local mobile store. PostgreSQL is the remote source of truth. The app must remain useful offline and must not silently discard unsynced data.

## Built
Supabase Postgres, defined in `supabase/migrations`:
- `entries`: one row per record, including its project, client, links and the ids of linked entries. A deleted entry leaves an emptied marker so other devices learn about it.
- `activity_updates`: append-only dated history. Devices have no right to update it.
- `month_plans`: the months an entry was planned for or carried into.
- `monthly_reflections`: one per month.
- `voice_notes`: what is known about each recording, photo and file. Photos and files have a `name`; recordings do not. The content is in the private `voice-notes` storage bucket, in a folder named with the owner's id.
- `sync_heads`: a counter per account that numbers every accepted change.

Every row has an `owner_id`, and primary keys start with it, so two people's records never collide. `entries.extra` is a JSON object for what is only true of some entries. The app and the account pass along parts they do not know. On the device, SQLite holds the same records plus `voice_entries`, `settings` and `deleted_entries`.

## Planned, not built
`shares`, and export history.

## Security
Row level security limits every table to its owner, using the verified id from Supabase Auth and never an id the app sends. Signed-out callers have no rights to any table or function. The app holds only the publishable key.

## Offline synchronization
Each local change gets a `change_id`. `push_changes` accepts a change only when it was based on the newest version, and recognises one it already has, so a retry is harmless. `pull_changes` returns what is newer than the device's last position, with a `format` number. The app sends nothing to an account whose format is older than its own, because fields would be lost; an older app does not send the newer fields, and the account keeps them. A record changed in two places keeps both versions until the person chooses. History and planned months from both sides are always kept. An archive belongs to one account until it is erased or that account is deleted.

States shown: Local only, Pending, Syncing, Synced, Needs attention.

## Schema migration
Version all SQLite and PostgreSQL schema changes. Test upgrades against existing local data. Never reset a user's local database as a migration strategy.

## Only on the device
`draft_files` and `draft_pieces` hold recordings, photos and files of a form that is not saved yet. They never sync, are not in a backup, and go when the entry is saved or let go. A transcript is `extra.transcript` of its entry, so it syncs and is backed up like the rest of it. `supabase/optional/voice_usage.sql` is not part of the account setup and has not been run.
