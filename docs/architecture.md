# CareFlow architecture

CareFlow uses a single-clinic modular monolith. NestJS owns business rules and persistence. Next.js renders the user interface and calls the versioned HTTP API. MySQL 8.4 stores application data through Prisma.

## Application boundaries

- The web app uses App Router server components by default. Add client components for interaction, TanStack Query for API server state, and React Hook Form with Zod for forms. The browser reads only the public API URL. Protected data must avoid static rendering and shared caches.
- The API handles request validation, authorization, transactions, and response selection. Controllers expose HTTP endpoints, services implement business rules, DTOs validate input, guards enforce access, and Prisma handles persistence. Own features in `apps/api/src/modules` by domain as implementation progresses.
- The shared package publishes compiled JavaScript and types. It contains browser-safe contracts and constants. Prisma models, adapters, application configuration, and server secrets stay in the backend.

## Authentication and authorization

Passport verifies short-lived bearer access JWTs. The strategy rechecks the active user and refresh session on every protected request. Each refresh session stores a SHA-256 digest of a signed token with a random identifier. Rotation atomically replaces the digest only when the prior token is current and the session is active. Logout revokes the session row, invalidating its access tokens as well. Passwords use bcrypt. Separate JWT secrets and audiences keep access and refresh tokens distinct.

The browser keeps access tokens in memory and serializes refresh requests. It uses an HttpOnly, host-only refresh cookie with SameSite=Lax, Secure in production, and a path scoped to `/api/v1/auth`. All cookie-writing endpoints enforce exact Origin checks. On separate production hosting domains, use the same-origin Next.js API proxy described in the README. [OWASP guidance on CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

Use roles for broad permissions and resource ownership for individual records. Patients may access their own history. Doctors may access clinical records for appointments assigned to them. Give administrators only the administrative permissions their role requires. Backend queries must select explicit fields, with separate public, private, and clinical projections. Do not expose hashes, raw tokens, or technical database errors in response bodies or logs.

## Operational boundaries

The liveness route tests HTTP process startup. A separate readiness route queries MySQL and returns 503 if the database is unavailable. App settings are validated at startup, CORS uses exact origins, and the HTTP exception filter emits a stable public error shape. Keep logs free of medical and authentication data.

Deploy the web app to Vercel and the API and MySQL to Railway from the GitHub monorepo. Build each app with its shared workspace dependency. Run committed migrations in Railway's private pre-deploy environment before starting the new API. See the [deployment configuration in the README](../README.md).

CareFlow is a portfolio demonstration using fictional medical data. It has no healthcare certification and is unsuitable for real clinical use.

## Appointments and clinical records

Appointment writes and schedule changes serialize on the same doctor record. The API rechecks the appointment scope after locking and derives the booking interval from the current clinic schedule and consultation duration. Returns of HTTP 409 prompt the browser to refresh the slot picker while preserving form input.

Consultation and optional prescription drafts use the appointment's doctor lock. The assigned doctor can start a confirmed visit from 10 minutes before the scheduled time and edit the draft once started. Completion becomes available at the scheduled start, requires saved symptoms and diagnosis, sets the appointment’s completion timestamp and any prescription’s issue time together, and freezes the records. Patients see finalized summaries and prescriptions for their own appointments. Doctors see records for their own assigned appointments. Administrators get operational names, times, and statuses. Internal notes and the medical reason stay out of administrative responses.

The prescription detail page uses browser Print or Save as PDF. Storage and finalization happen in MySQL, so printing has no effect on clinical data.

## CareAssist

CareAssist runs in the NestJS API. The patient guard resolves the actor from the existing JWT session. A narrow tool registry validates inputs and calls the existing public directory, slots, and owner-scoped appointment services. Gemini selects among declared functions, including a bounded explanation for general education. The server checks structured tool arguments and screens explanations for unsafe instructions, sensitive details, and unrelated content. The UI renders appointment data only from the API. Provider requests include bounded, minimized conversational text. They exclude clinical records, internal notes, and action form inputs. The model has no access to persistence, network tools, or command execution.

The request gate serializes quota reservations under the patient row lock. It stores minute-window attempts and an expiring single-request lease. Clinic-date rows enforce patient and clinic-wide daily message and provider-call limits. A message is charged only when its saved exchange commits; failed work releases its message reservation while its request attempt and provider calls remain charged. Database clocks are stored in UTC, and daily boundaries are computed in the clinic timezone without a reset job. Stale leases expire automatically.

Booking, rescheduling, and cancellation use an immutable action payload stored against an authenticated owner and a client request ID. Preparation validates real slots and authorized appointments. Confirmation locks and checks the action and runs the existing appointment service in the same transaction. Committing the result with the mutation allows repeat confirmations and timed-out responses to recover the same outcome. Successful action receipts are retained for seven days before lazy cleanup on a later preparation. They survive conversation deletion.

Conversations retain up to 100 visible messages per thread and at most 20 threads per patient. Loading the conversation list or creating a conversation lazily removes the caller's threads inactive for 30 days. Deleting a thread immediately cascades its stored messages. The external context contains the configured recent-message count, with obvious contact identifiers and URLs removed. Use fictional information only. A provider may retain or use submitted text under its own terms. Hidden reasoning and provider metadata are excluded.

Provider requests use the official Google SDK with bounded attempts, token output, and a shared deadline. With fallback configured, the primary gets up to a third of the request deadline with an eight-second ceiling. Eligible transient, configuration, and structured response failures can move to fallback. With a blank fallback key, it uses the same configured project key. Quota, credential, and safety failures do not trigger fallback. Emergency guidance is static and remains visible when chat is unavailable. The dedicated chat route and floating widget share the same conversation UI and API state; the selected conversation ID is persisted locally and is revalidated by owner-scoped API queries.

## Scheduling conflicts and directory context

Booking and rescheduling serialize active intervals for the patient as well as the doctor. Take the doctor row lock first and the patient profile row lock second, then check half-open overlaps with PENDING and CONFIRMED appointments. A conflict is HTTP 409, including when two doctors have the same opening. Completed and cancelled intervals do not block new requests. Existing overlapping rows are retained.

CareAssist resolves routine directory questions using a bounded, owned transcript and the latest structured doctor or specialty result. Clinical safety checks run before navigation. Explicit navigation is grounded in current public profile data and clinic slot records. General education still uses the provider. The public booking and conversation demonstrations use illustrative content only and do not invoke Gemini or create appointments.
