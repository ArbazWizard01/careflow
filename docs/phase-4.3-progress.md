# CareFlow Phase 4.3 handoff

## Baseline

Reviewed AGENTS, both earlier handoffs, the Prisma user schema, profile API, current CareAssist and slot paths, and the dirty worktree. Existing Phase 2–4.2 changes are pre-existing. The local web and API were listening on 3000 and 4000 at the start. Node 24.11.0 and pnpm 12.29.0 are installed.

## Work in progress

- Reproduce the reported typed follow-up in Chrome with a fictional patient before changing routing.
- Implement avatar validation and transactional storage, shared optimistic chat, context-aware doctor navigation, scheduled slot statuses, auth and public product pages.
- Run root checks, isolated MySQL integration tests and real browser verification. Physical-device checks are separate.

## Baseline browser reproduction and profile/chat work

- Before changing routing, Chrome submitted both reported messages to the current port-4000 API. Both returned HTTP 201, but the follow-up produced a generic specializations list with no recommended matching doctors. The intermittent generic failure was not reproduced. MySQL recorded two saved exchanges and four provider calls. The baseline demonstrates wrong intent/tool routing even when generation succeeds.
- Added profile upload, WebP re-encoding and fixed-size output through Sharp, and an AvatarPhoto binary table with atomic replacement/removal. The profile uses a preview and native picker and updates the shared account avatar. Apply the additive migration with pnpm db:deploy. No storage credentials or extra service are needed.
- Added an optimistic, shared CareAssist outbox and returned request IDs from saved messages for reconciliation. A pending draft can be recovered from tab-local session storage for 15 minutes. Logout or patient switch clears that patient's outbox. The API remains the source of truth.

## Clinic navigation and scheduled times

- Explicit doctor-consultation intents read recent patient-owned user turns, map supported concerns to a narrow specialty allowlist and query the existing doctor directory. Ordinary education still uses Gemini. A preceding urgent concern suppresses directory recommendations. Unknown context prompts clarification. Matching cards include public profiles, fees, slot actions, and whether the doctor accepts appointments.
- The doctor slots endpoint now adds scheduledSlots with AVAILABLE, BOOKED, PAST and UNAVAILABLE states. The available-only slots array remains for older consumers and booking validation. The shared status grid is used by the doctor detail, booking/rescheduling and CareAssist. Server write locks and confirmation are unchanged.
- Updated the authentication layout, patient-only demo shortcut, responsive public sections, original SVGs and an optimized generated healthcare illustration, and social metadata. No third-party animation dependency. Removed the client password option from the examples.
- Tailwind is 4.3.5. Updated exact-value width utilities, canonical word wrapping and grid syntax in the requested files.

## Live reliability finding

- A later Chrome run on the fresh pnpm dev process reproduced HTTP 503 on the paracetamol question. Sanitized API logs showed a primary SDK/transport failure followed by a Flash-Lite MAX_TOKENS finish. Authentication, browser timeout and the database transaction were not the source of that response.
- Gemini 3 Flash-Lite now uses its supported minimal thinking level, while Gemini 3.8 Flash retains low. The education prompt requests a brief completed call. No overall deadline or output cap was increased. Personalized medication decisions use the clinical safety deferral, while ordinary education still goes to Gemini. Urgent headache context remains separate from routine matching. [Google Gemini thinking](https://ai.google.dev/gemini-api/docs/thinking) and [NHS headache guidance](https://www.nhs.uk/symptoms/headaches/).

## Files, setup and verification

- API changes are in the users, availability and CareAssist modules, their DTOs, the Prisma schema and the additive 20261214010000_avatar_photo migration. Profile photo writes use POST and DELETE /api/v1/users/me/avatar for the authenticated owner. An opaque URL serves only the current WebP of an active account. Replacements and deletes remove the old binary in the same transaction.
- Web changes are in profile-photo, the authenticated avatar renderer, the CareAssist outbox/chat/cards, the shared slot grid, booking and doctor detail, authentication, public marketing, semantic tokens and the social image route. The landing photo is an original generated illustrative asset, optimized locally to WebP. Its subjects are not directory clinicians.
- Added Sharp 0.35.6 to the API and a Node-based web regression command. The frozen install passed. The AvatarPhoto migration and Prisma client generation ran successfully against local MySQL. The app stores normalized binary WebP data, with a 5 MB JPEG/PNG/WebP input limit and 16 megapixel decode limit.
- No external storage credentials or new required environment variables. SITE_URL still supplies the public origin at build time. NEXT_PUBLIC_DEMO_MODE only enables a local patient email shortcut. NEXT_PUBLIC_DEMO_PASSWORD is no longer consumed.
- Chrome verified the seven requested widths for the public, sign-in, registration, profile and dedicated assistant surfaces, plus mobile navigation, the FAQ, the static demo, dark mode, bad image rejection, and photo upload/removal with header updates.
- Chrome verified the two reported prompts, including a database-backed General Medicine recommendation with one active doctor, and a separate live Gemini referral explanation. It also verified immediate rendering, composer clearing, no duplicate after persistence, reload restoration, and retry with the same request ID after an injected 503. Explicit confirmation persisted a MySQL appointment. The scheduled slot stayed visible and showed its booked tooltip.
- The root dev command started both apps on 3000 and 4000 after retiring the prior listener. Production HTML verified the server-rendered landing headline and configured canonical/social URLs.
- Headless width and touch emulation do not verify a physical device keyboard or touchpad. The public landing demonstration is static and does not call Gemini. No changes were committed or pushed.

## Final automated checks

- `pnpm install --frozen-lockfile`, `pnpm db:generate`, `pnpm db:deploy`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `git diff --check` passed.
- `pnpm test` passed 24 API tests and 2 web outbox tests. The isolated MySQL command passed all 25 tests across the clinic, appointment and CareAssist suites.
- For another run, start local MySQL, apply the migration, and use `pnpm dev` from the root. The isolated suite runs with `CAREFLOW_DB_TESTS=1 pnpm --filter @careflow/api test:integration` on an isolated local fixture database. The report used headless Chrome and fictional accounts with cleanup.

## Development startup fix

- Running a production build while the Nest watcher was active exposed a shared-output race. Both commands wrote to dist, and a watcher restart could fail with MODULE_NOT_FOUND while the production build cleaned that directory.
- The API dev command now uses tsconfig.dev.json and writes to ignored dist-dev. Production build and start keep using dist. No deployment path changed.

- After the output separation, the root `pnpm dev` restart served both apps. A production API build completed while the same dev API PID continued to serve readiness with HTTP 200.

- Touch-emulated Chrome also verified failed-message editing with a new request ID, expansion into the same transcript without a duplicate, and visibility of the focused composer in the mobile viewport.
