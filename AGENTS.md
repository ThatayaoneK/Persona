# Persona mobile development rules

## Product source documents
- Treat `PRD.md`, `TRD.md`, `APPFLOW.md`, `DATABASE.md`, and `BACKLOG.md` as the restored project brief from the approved specifications in this conversation.
- Keep these documents and `IMPLEMENTATION_PROGRESS.md` aligned with verified code. Do not mark work complete without passing its acceptance checks.
- Ask before creating or deploying cloud resources or incurring cloud costs.

## Platform
- This repository is a React Native application built with Expo and Expo Router. Expo Web is also a first-class website target; preserve the native app while building a responsive browser experience from the same routes and product logic.
- Use TypeScript and cross-platform React Native components such as `View`, `Text`, `Pressable`, `TextInput`, `ScrollView`, and `Modal` for shared screens. Use responsive layout primitives (`useWindowDimensions`) for desktop navigation and content widths.
- Do not create a second DOM/Vite application or wrap Persona screens in a WebView. Keep the website on Expo Web so mobile and browser experiences share routes, validation, and archive behavior. Platform-specific web shell files are acceptable only when required by Expo Web and must not alter native behavior.
- Keep routes in `app/`; shared components, features, hooks, services, utilities, and types belong in their matching `src/` folders.
- Use Expo-compatible packages for device features. Check Expo compatibility before adding dependencies.

## Product integrity
- Persona is a private life archive, not a task manager or social network.
- Keep interests, intentions, commitments, activities, achievements, learning, and reflections distinct.
- Preserve historical updates. Paused or abandoned records are not failures.
- Never claim a simulated or unconfigured feature works as a real service.
- Do not add unapproved product features.

## Security and data
- Keep records private by default. Enforce ownership on the server when backend services exist.
- Never place secrets or database credentials in the mobile app.
- Treat SQLite as local persistence and PostgreSQL as the intended source of truth.
- Do not silently discard offline records or overwrite conflicting edits.
- Use private attachment storage and explicit sharing consent.

## Code quality
- Use strict TypeScript, reusable native components, clear service boundaries, validation, and explicit error states.
- Keep design faithful to the existing Figma Make prototype. Translate its layout and style into native components; do not replace it with a generic template.
- Do not create cloud resources or incur cloud costs without explicit authorization.

## Checks
- Run focused tests for changed behavior. Add a test only when the project has an appropriate test setup or the change needs one for verification.
- Run `npm run typecheck` for TypeScript changes.
- Run `npx expo-doctor` and `npx expo config --type public` for Expo foundation changes when available.
- Run `npx expo start` to confirm the Metro development server starts. Native device builds need the relevant local tools or EAS configuration.
