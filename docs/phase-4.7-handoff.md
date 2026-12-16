# CareFlow Phase 4.7 handoff

## Root cause and recovery

The active Docker context was `desktop-linux` and the Docker Desktop Linux engine pipe was missing. Ports 3000 and 4000 still had application listeners. API liveness answered, but readiness returned 503 and no MySQL listener was available. Starting Docker Desktop exposed the stopped `careflow-mysql-1` container. Bringing that existing container back to health restored API readiness to HTTP 200 without restarting NestJS or replacing the database volume. The reason Docker Desktop originally stopped was outside the evidence gathered in this audit.

The reproduction with MySQL deliberately stopped also returned 503 from login, protected reads, refresh and logout. The original session cookies still worked when the same API regained its database connection. The reported Prisma P2039 was consistent with the adapter wrapping a failed MySQL connection in this incident. The default error filter already distinguishes the transport failure from invalid credentials.

Two additional issues surfaced in the review. Initial session restoration required a manual retry after an outage even when a tab regained connectivity. Background query errors could also unmount profile and booking forms and discard local edits. The client now attempts restoration on reconnect or when a visible tab returns to the foreground and keeps affected forms mounted during temporary read failures.

## Local operation

Run `pnpm dev` from the root after configuring the example environment files. Use `pnpm.cmd dev` in PowerShell when script execution policy blocks `pnpm.ps1`. The launcher checks the web and configured API ports, reserves a loopback startup lock on port 43147, verifies Docker and Compose, and starts the existing MySQL service with `--no-recreate`. Once MySQL reports healthy, the launcher applies pending checked-in migrations and starts both watchers through Turbo. Stopping the watchers leaves MySQL and its named volume available.

With an existing local MySQL instance, apply checked-in migrations with `pnpm db:deploy` and use `pnpm dev --external-db`. This checks database migration status and skips Compose. Use `pnpm db:migrate` only to author schema changes. Run `pnpm db:seed` separately with explicit development settings when fictional records are needed.

After a sleep or outage, check `docker compose ps` and `/api/v1/health/ready`. If Docker Desktop is stopped, start its Linux engine. If the container remains stopped, run `docker compose up -d --no-recreate --wait mysql`. Once readiness is 200, reconnect or use the page's retry action. When startup reports a port conflict, stop the identified CareFlow watcher from its own terminal. The launcher leaves unrelated processes alone.

## Application behavior

- The API owns one Prisma client and its driver-managed MariaDB pool. Nest's shutdown hooks disconnect Prisma and the adapter ends the pool. The driver validates reused idle connections and creates replacements on demand. The pool now defaults to zero retained idle connections and a 60-second idle timeout so idle sockets can close and a free-tier database can sleep. The connection limit and acquisition and transaction deadlines retain their existing defaults. Driver URL overrides still apply.
- Readiness preserves the underlying error as a cause for sanitized status/code diagnostics. Liveness remains database-independent. The API retains 401 for invalid sessions and 503 for temporary database failures. Browser clients can recover without routinely re-entering credentials.
- Refresh remains single-flight per tab. Web Locks serialize cookie operations across same-origin tabs where supported. Atomic digest rotation is still enforced by MySQL. Protected reads can resume after renewal and retry temporary failures with bounded backoff. Mutations require explicit resubmission, with failed input retained in memory. The consultation and appointment screens discard previously displayed protected data on a definitive access or record error.
- The existing doctor locks, overlap checks, atomic completion and prescription issue, and CareAssist confirmation replay mechanism remain in place. For an ambiguous timeout on an ordinary write, check the updated appointment or record before submitting again. A CareAssist proposal can be confirmed again safely using the same action, and conversation retries keep the same request ID. Private appointment and clinical responses use no-store behavior.

## Release limits

- Vercel Hobby fits a personal, noncommercial demo. Railway's Free plan advertises a $0 plan with $5 monthly resource usage, service sleep, and one 0.5 GB volume. CPU, memory, egress and storage share the same allowance. Services can stop for the rest of the billing cycle if it is exhausted. Measure the API and MySQL together before relying on this setup for a public demo. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Railway Free](https://docs.railway.com/pricing/free-plan)
- Follow the existing [deployment handoff](phase-4.5-progress.md). Configure Vercel's same-origin proxy, exact HTTPS frontend origins on Railway, and distinct server-side JWT secrets. Keep MySQL on Railway's private network with a persistent volume. Apply migrations before starting the API and keep `NODE_ENV=production` for the deployed service. Leave Swagger off and keep CareAssist disabled until its provider, model access and quotas have been verified.
- Avatars are normalized to WebP and persisted in MySQL. Verify multipart uploads through the actual hosted proxy near the application size limit and monitor database storage. Verify proxy cookie forwarding, cold-start recovery, readiness deadlines, current plan quotas and backup/restore on the approved hosts before public release. Keep HTTP throttling on one API replica while its counters are process-local.
- Keep local environment files and secrets out of the release. Seed only fictional data through the explicit development seed path. The shared demo seed credential opens the administrator account and should remain private. Hosted staging and public provisioning were outside this change.
- Older browsers without Web Locks can encounter competing refreshes across tabs. If a server commits a cookie rotation but the replacement cookie never reaches the browser, that session needs a new login. Unsaved clinical edits stay in browser memory during temporary failures. Closing or reloading the document can lose those edits.

## Verification

| Check                               | Result                                                                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Root lint, typecheck and formatting | Passed with Node 24.11.0 and pnpm 12.29.0.                                                                                                                         |
| Root default tests                  | 28 passed, including 26 API and 2 web tests. The opt-in MySQL cases were skipped in this command.                                                                  |
| MySQL integration                   | 31 passed across 3 suites against local MySQL 8.4.13. Includes the new expired-access-token recovery case and all 30 previous cases.                               |
| Production build                    | Passed using placeholder HTTPS origins and the Vercel production settings. Next.js generated 27 static pages.                                                      |
| Docker, migrations and Git          | Compose validation passed. All three MySQL migrations are applied. The seed rejected production mode. Local environment and generated client ignore checks passed. |

- Started the stopped CareFlow stack and existing MySQL container with `pnpm dev`. Verified the launcher reported an occupied application port and refused a concurrent launch. Ctrl+C released the app and startup lock ports and left MySQL healthy. Stopped and restarted the MySQL container beneath an open API. The original access tokens and cookies survived, and patient, doctor and admin endpoints recovered. The Docker engine was initially unavailable. The launcher diagnostic was later tested with an unreachable named pipe so the host's other Docker services could keep running.
- Verified that an authenticated session survived two NestJS watcher restarts by checking that the API listener PID changed and the existing token and cookie still worked. Logout revoked that session, the next login succeeded, and a protected read recovered after 65 seconds without requests from that session.
- Headless Chrome used a temporary profile and fictional patient, doctor and admin accounts. Two tabs restored the same patient session concurrently. Blocking the local API in Chrome produced the restoration error. Restoring the network and foregrounding the tab recovered without another login. A reopened tab restored the authenticated profile route. An injected background profile request failure and a successful retry preserved an unsaved edit. All three role dashboards rendered with authenticated navigation.
- Earlier injected reconnect attempts sometimes timed out waiting for automatic restoration. The final browser run passed, and the session error screen provides a manual retry.
- The isolated MySQL suites exercised registration, login, rotation and revocation, role and ownership checks, avatars, doctor discovery and filters, availability and schedule changes, booking, cancellation, rescheduling, cross-doctor patient overlap and simultaneous booking, consultation starts and no-shows, draft rollback and atomic completion, private notes, history, prescriptions, and CareAssist conversation and confirmation replay. Follow-up uses the existing validated booking route. The corresponding browser journey was reviewed here and exercised in Phase 4.6.
- Simulated provider responses exercised CareAssist timeout fallback, quota behavior, usage reservation and recovery of failed messages. The action-confirmation integration tests used actual MySQL. Live Gemini outages, hosted behavior, a physical laptop sleep and multi-hour inactivity were outside the local test.

At handoff, one development stack remained running on ports 3000 and 4000 with the existing healthy MySQL container. The repository changes remain local and uncommitted.

## Changed files

- Startup and documentation changes include `scripts/dev.mjs`, `package.json`, `turbo.json`, `.env.example`, `README.md`, and this handoff. The `.gitignore` now covers common private key, certificate bundle and database dump files.
- Database and diagnostics changes are in `apps/api/src/prisma/mysql-adapter.ts` and `apps/api/src/health-controller.ts`.
- Browser recovery changes are in `apps/web/src/features/auth/auth-provider.tsx`, `apps/web/src/providers/app-providers.tsx`, and `apps/web/src/types/api-error.ts`.
- Form resilience changes are in `apps/web/src/features/doctors/doctor-detail.tsx`, `apps/web/src/features/profile/profile-page.tsx`, and `apps/web/src/features/appointments/appointment-detail.tsx`.
- The expiry regression is in `apps/api/test/clinic.integration.spec.ts`. The full-tree formatting check also required whitespace fixes in `apps/web/src/features/clinical/consultation-editor.tsx` and `docs/phase-4.2-progress.md`.
