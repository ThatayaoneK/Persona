# Persona Product Requirements Document

## Product definition
Persona is a private personal life archive. It helps people document intentions, activities, achievements, learning, experiences, and reflections over time. It is not a task manager, habit tracker, project-management app, or social network. Core principle: **Document your life. Don't turn your life into a task list.**

## Primary destinations
Overview, Personal, Work, Timeline, and Wrapped. A universal Capture action must remain accessible throughout the app.

## Record types
Keep Interest, Intention, Commitment, Activity, Achievement, Reflection, and Learning distinct. An interest is curiosity, not an unfinished task. Preserve history when records change status or content.

## Personal workspace
Support interests and hobbies, experiences, milestones, learning, wellbeing, family/social activities, reflections, goals, and commitments.

## Professional workspace
Support projects and clients, roles, responsibilities, contributions, skills, deliverables, outcomes, learning, accomplishments, and evidence. Work records remain private unless the user explicitly selects them for sharing or export.

## Monthly cycle
Users can set intentions and commitments, assign start and target dates, record progress, document unexpected achievements, reflect, and carry unfinished activities into later months without duplication. Activities may span months. Statuses are Planned, In progress, Completed, Paused, and Abandoned. Paused and abandoned are not failures; history is retained.

## Capture and AI
Support text, audio recording, and live speech-to-text. The target flow is capture, transcription, structured suggestions, user review/edit, explicit approval, and save. AI must not invent facts. Unknown information stays blank or is requested. Unclassified captures are allowed. AI processing runs through a backend, never directly from the mobile app. If unavailable, users can preserve the original capture.

MVP AI scope: transcription, categorisation, information/progress/achievement extraction, reflection summaries, and user approval. Conversational archive search is later scope.

## Evidence
Evidence is optional and may include photos, screenshots, URLs, documents, voice notes, and written reflections. Distinguish self-reported, evidence-attached, and independently confirmed information. Attachments do not prove independent verification.

## Reminders
Configurable reminders for monthly planning, activity check-ins, mid/end-month reflection, milestones, and general documentation. User controls category, frequency, preferred time, and quiet hours. Start with in-app reminders; validate push notification architecture separately.

## Wrapped and sharing
Build private monthly, quarterly, and annual reporting foundations; annual Wrapped is MVP priority. Include intentions, achievements (including unexpected ones), unfinished commitments, experiences, work contributions, skills, lessons/reflections, and monthly timeline. Sharing always requires explicit selection and consent.

## Privacy and offline use
Private by default. Every remote record belongs to its owner; enforce ownership server-side. No public profiles, feeds, or automatic sharing. Protect local data and private attachments. Explain AI processing and do not train unrelated models on private records without consent.

Users must be able to capture text and audio offline. Preserve local data, stable client IDs and original timestamps. Queue sync, retry automatically, avoid duplicates, preserve history, detect conflicts safely, and never silently discard local records. Show Local only, Pending sync, Syncing, Synced, and Needs attention states.

## Definition of done
A feature is complete only when its UI, business logic, persistence, permissions, loading/error states, offline behavior where relevant, tests, and acceptance checks are verified. A rendered screen or simulated behavior is not completion.
