# CareFlow — AI-Powered Healthcare Management Platform

CareFlow brings clinic schedules, appointments, and visit records into one place. Patients can find a clinician and manage a visit, doctors can turn an appointment into a documented consultation, and administrators can oversee the clinic’s operations. CareAssist adds conversational clinic navigation and lets patients review proposed appointment changes before confirming them.

CareFlow is a single-clinic portfolio and educational application. Use fictional data only. It is unsuitable for real patient care.

![Next.js 16.5.1](https://img.shields.io/badge/Next.js-16.5.1-1F2937?style=flat-square&logo=nextdotjs)
![NestJS 11.2.12](https://img.shields.io/badge/NestJS-11.2.12-1F2937?style=flat-square&logo=nestjs&logoColor=E0234E)
![TypeScript 5.9.3](https://img.shields.io/badge/TypeScript-5.9.3-1F2937?style=flat-square&logo=typescript)
![MySQL 8.4](https://img.shields.io/badge/MySQL-8.4-1F2937?style=flat-square&logo=mysql)
![Prisma 7.10.1](https://img.shields.io/badge/Prisma-7.10.1-1F2937?style=flat-square&logo=prisma)
![Tailwind CSS 4.3.5](https://img.shields.io/badge/Tailwind%20CSS-4.3.5-1F2937?style=flat-square&logo=tailwindcss)
![Docker Compose](https://img.shields.io/badge/Docker-Compose-1F2937?style=flat-square&logo=docker)
![Turborepo 2.11.14](https://img.shields.io/badge/Turborepo-2.11.14-1F2937?style=flat-square&logo=turborepo)
![pnpm 12.29.0](https://img.shields.io/badge/pnpm-12.29.0-1F2937?style=flat-square&logo=pnpm)

## Contents

- [Key features](#key-features)
- [CareAssist](#careassist)
- [System architecture](#system-architecture)
- [Database design](#database-design)
- [Engineering highlights](#engineering-highlights)
- [Appointment lifecycle](#appointment-lifecycle)
- [Security and privacy](#security-and-privacy)
- [Repository structure](#repository-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Demo accounts](#demo-accounts)
- [API documentation](#api-documentation)
- [Testing and verification](#testing-and-verification)
- [Reliability and recovery](#reliability-and-recovery)
- [Screenshots](#screenshots)
- [Deployment](#deployment)
- [Author](#author)

## Key features

| Workspace         | Implemented workflows                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Patient**       | Browse doctors, filter by specialization, and inspect availability in the clinic timezone. Request, reschedule, or cancel eligible appointments. Review finalized consultation summaries, medical history, and printable prescriptions. Book a follow-up from an eligible completed visit. Manage profile details and avatars. Use CareAssist for clinic navigation and appointment proposals. |
| **Doctor**        | Confirm and manage assigned appointments. Set weekly hours, time off, public availability, and consultation duration. Start a consultation, reopen and save clinical drafts, record symptoms, diagnosis, treatment plans, and private notes, and finalize prescriptions and follow-up recommendations. Review treated patients and clinical histories for assigned visits.                     |
| **Administrator** | Review clinic totals, appointment status distribution, and filterable appointment activity. Create, edit, and deactivate doctor accounts. Create, edit, and remove unused specializations. Inspect operational appointment details.                                                                                                                                                            |

## CareAssist

CareAssist is available to signed-in patients. It uses recent conversation context, public doctor profiles, and current clinic availability to help users find a clinician by name or specialty and follow up on previous results. The chat renders doctor, slot, and appointment cards from application data. Patients can review appointment proposals for booking, rescheduling, or cancellation. Only the dedicated confirmation request, made by the authenticated patient, can execute a proposal.

Conversations persist per patient. MySQL tracks rolling attempts, clinic-date message budgets, provider-call limits, and an expiring lease for in-flight work. Gemini calls have deadlines and bounded attempts. A configured fallback model can handle eligible transient or model-specific failures. Quota, credential, and safety errors stop the request.

The assistant is limited to clinic navigation and general health education. It is not a diagnostic system or a replacement for professional medical advice. The app uses static emergency guidance and displays a number when both the number and jurisdiction are configured. Configure an official number for the selected jurisdiction. CareAssist can link to the patient’s history and prescriptions. It cannot read those clinical records into chat. The provider receives minimized recent conversational text and declared tool schemas. The API keeps records, patient identifiers from the application, and raw tool results outside model context. Use fictional information in chat as well.

## System architecture

CareFlow is a **pnpm and Turborepo monorepo**. The NestJS backend is a modular monolith with one REST interface and one MySQL database. Next.js App Router renders the UI, with React client components for interactive workflows. TanStack Query manages API state, and React Hook Form and Zod handle client forms.

```mermaid
flowchart LR
    Patient[Patient] --> Web[Next.js web app]
    Doctor[Doctor] --> Web
    Admin[Administrator] --> Web
    Web -->|Versioned REST| API

    subgraph Backend[NestJS modular monolith]
        API[REST controllers and DTOs] -->|Protected requests| Access[JWT and role guards]
        API -->|Public lookups| Domains[Directory, profiles, schedules, appointments and clinical modules]
        Access --> Domains
        Access --> Assist[CareAssist module]
        Assist -->|Validated application calls| Domains
        Domains --> Prisma[Prisma ORM and MariaDB driver adapter]
        Assist -->|Conversation, usage and action storage| Prisma
    end

    Prisma --> DB[(MySQL 8.4)]
    Assist -->|Bounded function calling| Gemini[Gemini primary and optional fallback]
    Shared[Shared TypeScript contracts] -.-> Web
    Shared -.-> API
```

Public lookups and health endpoints are accessible without a session. For cross-site hosting, the web app proxies `/api/v1` to NestJS so the browser uses a same-origin API URL. See the [architecture notes](docs/architecture.md) for the API and CareAssist boundaries.

## Database design

MySQL stores accounts and role profiles, specialties, weekly availability, time off, bookings, and clinical records. A doctor and a patient can each have many appointments. An appointment can have one consultation, which can have one prescription and multiple medication items. Refresh sessions and optional normalized avatars belong to accounts. CareAssist adds owned conversations, messages, prepared actions, and quota records. UUIDs identify records, UTC instants represent booked times, and the configured clinic timezone governs local scheduling and daily AI usage. The [database design and ER diagram](docs/database.md#relationships-and-storage) show the table relationships, indexes, and migration strategy.

## Engineering highlights

| Decision                                               | Why it matters                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Modular NestJS services and browser-safe contracts** | Controllers, DTOs, guards, and domain services keep transport, validation, authorization, and business rules explicit. `@careflow/shared` aligns API responses and appointment timing across both apps while keeping Prisma and secrets on the server.                                                                                                 |
| **JWT sessions with atomic refresh rotation**          | Short-lived access tokens stay in memory. The refresh cookie carries a signed token whose digest is replaced atomically on one MySQL row. Every protected request checks that row and the active user, so logout and deactivation revoke access immediately.                                                                                           |
| **Role checks and record ownership**                   | A role alone grants no access to someone else’s clinical records. The API scopes access to the patient or assigned doctor and projects operational fields for administrators.                                                                                                                                                                          |
| **Transactional scheduling and conflict detection**    | Interactive READ COMMITTED transactions lock the doctor before changing availability or appointments. Booking and rescheduling also lock the patient profile to prevent overlaps across doctors. The same slot generator drives discovery and write validation. Half-open intervals allow adjacent slots, and a conflicting request receives HTTP 409. |
| **Explicit state and timing rules**                    | The backend checks each requested transition after locking. Draft persistence lets a doctor resume a started consultation. Finalization completes the appointment and sets the prescription issue time in the same transaction.                                                                                                                        |
| **Idempotent CareAssist confirmation**                 | Proposals carry an expiring, owner-scoped payload. The appointment change and its saved result commit together, so confirming the same proposal again recovers the original result after an ambiguous response.                                                                                                                                        |
| **Connection lifecycle and health**                    | One Prisma client owns a driver pool, releases idle connections, and disconnects on NestJS shutdown. Liveness remains independent of the database. Readiness and database-dependent requests can report HTTP 503 while MySQL is unavailable.                                                                                                           |
| **Controlled startup and browser recovery**            | The launcher checks configuration and ports, holds a loopback startup lock, and waits for MySQL before starting the watchers. The browser coalesces refresh requests, retries eligible reads with bounded backoff, and keeps form input on temporary failures. Ordinary writes require explicit resubmission.                                          |

## Appointment lifecycle

```mermaid
stateDiagram-v2
    state "CONFIRMED with a consultation draft" as InConsultation
    [*] --> PENDING: Patient requests a slot
    PENDING --> PENDING: Patient reschedules before the visit
    PENDING --> CONFIRMED: Assigned doctor confirms
    PENDING --> CANCELLED: Authorized cancellation
    CONFIRMED --> CONFIRMED: Patient reschedules before the visit
    CONFIRMED --> CANCELLED: Authorized cancellation before consultation
    CONFIRMED --> InConsultation: Assigned doctor starts the visit
    CONFIRMED --> NO_SHOW: Assigned doctor marks missed
    InConsultation --> InConsultation: Assigned doctor saves draft
    InConsultation --> COMPLETED: Assigned doctor finalizes
    COMPLETED --> [*]
    CANCELLED --> [*]
    NO_SHOW --> [*]
```

- A confirmed visit can start **10 minutes before** its scheduled start. Starting creates the consultation row and keeps the appointment status `CONFIRMED`.
- The assigned doctor can mark an unstarted confirmed appointment as a no-show **15 minutes after** the scheduled start. An unresolved visit can still start until it is marked missed or otherwise resolved.
- Patients can reschedule or cancel eligible pending or confirmed appointments **before** the scheduled start. Rescheduling preserves the doctor and status. Authorized doctor or admin cancellations also require an active, unstarted appointment. Starting a consultation closes cancellation, rescheduling, and no-show actions.
- Drafts can include treatment plans, private notes, a follow-up date, and optional prescription items. Completion requires the scheduled start to have arrived and saved symptoms and diagnosis. Completed, cancelled, and no-show records are terminal. Only completed visits expose finalized clinical summaries and prescriptions to the patient.

## Security and privacy

- Passwords use bcrypt. Access and refresh tokens use separate signing secrets and audiences. Refresh cookies are HttpOnly, host-only, SameSite=Lax, scoped to authentication routes, and Secure in production. Cookie-writing endpoints require an exact allowed Origin.
- API-side DTO validation, role and ownership checks, explicit response fields, and non-cacheable private responses constrain access. Protected clinical notes stay with the assigned doctor. Administrators receive operational projections. An active account’s avatar can be served from its public image URL, so use illustrations or fictional avatars.
- Authentication and upload throttling is per API instance. CareAssist usage accounting is persisted in MySQL. Configured AI providers process conversational text under their own terms.
- CareFlow has no healthcare certification or regulatory compliance claim. Use it for demonstrations and education with fictional data, including printed prescriptions and screenshots.

## Repository structure

```text
careflow/
├── apps/
│   ├── web/                 Next.js routes, role workspaces, and API clients
│   └── api/
│       ├── src/             NestJS modules, auth, configuration, and adapters
│       ├── prisma/          Schema, checked-in migrations, and demo seed
│       └── test/            Jest and MySQL integration suites
├── packages/
│   └── shared/              Browser-safe TypeScript contracts and rules
├── scripts/
│   └── dev.mjs              Local development launcher
├── docs/                    Architecture, database design, and phase handoffs
├── docker-compose.yml        Local MySQL and its named volume
├── pnpm-workspace.yaml       Workspace definition
├── pnpm-lock.yaml            Resolved dependencies
└── turbo.json                Task graph and build settings
```

## Getting started

### 1. Install prerequisites and dependencies

Use **Node.js 24**, **pnpm 12.29.0**, and **Docker Compose**. Start Docker Desktop with Linux containers on Windows or macOS. On Linux, start Docker Engine and install the Compose plugin. Confirm the engine responds with `docker info`.

Use the release checkout when it becomes available.

```sh
git clone https://github.com/ArbazWizard01/careflow.git
cd careflow
pnpm install --frozen-lockfile
```

If PowerShell blocks the pnpm script shim, use `pnpm.cmd` for the commands in this README.

### 2. Create local environment files

```sh
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Run the following in PowerShell.

```powershell
Copy-Item .env.example .env
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env.local
```

Choose distinct local values for `MYSQL_PASSWORD` and `MYSQL_ROOT_PASSWORD`. Set `DATABASE_URL` to the Compose application account, using that user’s password and the configured host port. Percent-encode reserved characters in the URL credentials. Generate independent JWT secrets by running the following command twice and assigning one result to each JWT variable.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

### 3. Start CareFlow and seed optionally

```sh
pnpm dev
```

This command starts or reuses the existing MySQL service, waits for health, applies checked-in migrations via `pnpm db:deploy`, then starts both application watchers. The local MySQL account needs migration privileges. For database-only setup or recovery, run `docker compose up -d --no-recreate --wait --wait-timeout 150 mysql`. For an existing local MySQL 8.4 server, configure its loopback URL, run `pnpm db:deploy`, then use `pnpm dev --external-db`. Use `pnpm db:migrate` to author new migrations against a development database.

To create fictional fixtures, set `DEMO_SEED_PASSWORD` in `apps/api/.env`, wait for API readiness, then run `pnpm db:seed` in a second terminal. Set `DEMO_CLINICAL_FIXTURES=true` to also seed sample appointments and clinical records. The seed requires `NODE_ENV=development` and preserves existing demo credentials.

| Local service | URL                                                                                    |
| ------------- | -------------------------------------------------------------------------------------- |
| Web           | [http://localhost:3000](http://localhost:3000)                                         |
| API base      | `http://localhost:4000/api/v1`                                                         |
| Swagger UI    | [http://localhost:4000/api/docs](http://localhost:4000/api/docs)                       |
| Liveness      | [http://localhost:4000/api/v1/health](http://localhost:4000/api/v1/health)             |
| Readiness     | [http://localhost:4000/api/v1/health/ready](http://localhost:4000/api/v1/health/ready) |

## Environment variables

The example files contain blanks or placeholders for secrets. Keep the working copies local.

| File                                 | Variable                                                                  | Local value or purpose                                                                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Root example](.env.example)         | `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_HOST_PORT`                         | Default to `careflow`, `careflow`, and `3306`.                                                                                                      |
| Root                                 | `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`                                   | Required for Compose. Use distinct generated values.                                                                                                |
| [API example](apps/api/.env.example) | `DATABASE_URL`                                                            | Required. Pattern `mysql://careflow:LOCAL_PASSWORD@127.0.0.1:3306/careflow`.                                                                        |
| API                                  | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`                                 | Required. Independent random values of at least 32 characters.                                                                                      |
| API                                  | `NODE_ENV`, `PORT`, `FRONTEND_ORIGIN`, `CLINIC_TIMEZONE`                  | Local defaults are `development`, `4000`, `http://localhost:3000`, and `Asia/Kolkata`. Use a comma-separated list of exact origins when needed.     |
| API                                  | `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`                         | Optional. Default to `15m` and `7d`.                                                                                                                |
| API                                  | `SWAGGER_ENABLED`, `TRUST_PROXY_HOPS`                                     | Swagger defaults to on in development. Forwarded client IPs are untrusted by default.                                                               |
| API                                  | `SHADOW_DATABASE_URL`                                                     | Optional disposable database URL for authoring migrations with a restricted development account.                                                    |
| API                                  | `DEMO_SEED_PASSWORD`, `DEMO_CLINICAL_FIXTURES`                            | Local seed only. Choose a private value of at least 12 characters and at most 72 UTF-8 bytes. Clinical fixtures default to off.                     |
| API                                  | `AI_ENABLED`, `GEMINI_API_KEY`, `GEMINI_MODEL`                            | CareAssist defaults to off. Supply a server-only key and a model available to that project when enabling it.                                        |
| API                                  | `AI_FALLBACK_ENABLED`, `GEMINI_FALLBACK_MODEL`, `GEMINI_FALLBACK_API_KEY` | Optional fallback. A blank fallback key uses the primary key.                                                                                       |
| API                                  | `AI_*` limits and `AI_EMERGENCY_NUMBER` / `AI_EMERGENCY_REGION`           | The example lists the quota, request, and action settings. Set both emergency fields with an official number and jurisdiction, or leave both blank. |
| [Web example](apps/web/.env.example) | `NEXT_PUBLIC_API_URL`                                                     | Default `http://localhost:4000/api/v1`. Use `/api/v1` with the same-origin proxy.                                                                   |
| Web                                  | `API_PROXY_TARGET`, `SITE_URL`                                            | Optional locally. Required HTTPS origins for the deployed API and canonical web site on Vercel.                                                     |
| Web                                  | `NEXT_PUBLIC_DEMO_MODE`                                                   | Optional local patient email quick-fill, disabled by default.                                                                                       |

## Demo accounts

There are no shared hosted credentials. A local seed creates fictional accounts for each workspace. Use the password you chose for the seed and keep it private because the same value grants access to the local administrator role. Use public registration for a new patient account. Demo identities all use the reserved `@careflow.example` domain.

| Role          | Local seed accounts                                              |
| ------------- | ---------------------------------------------------------------- |
| Patient       | `patient1@careflow.example` through `patient10@careflow.example` |
| Doctor        | `doctor1@careflow.example` through `doctor5@careflow.example`    |
| Administrator | `admin@careflow.example`                                         |

## API documentation

Swagger UI is served at [/api/docs](http://localhost:4000/api/docs), with OpenAPI JSON at [/api/docs-json](http://localhost:4000/api/docs-json). The versioned REST API covers authentication and sessions, profiles and avatars, doctor discovery and specializations, availability, appointments and dashboard counts, clinical records and prescriptions, administration, and CareAssist. Protected endpoints accept bearer access tokens. Cookie-writing authentication endpoints also enforce the configured Origin.

## Testing and verification

Run these from the repository root after installing dependencies.

```sh
pnpm lint
pnpm typecheck
pnpm format:check
pnpm test
pnpm build
```

Run `pnpm format` to apply Prettier formatting. For MySQL integration tests, start local MySQL, apply the checked-in migrations, and seed the local fictional demo accounts with `pnpm db:seed`. The opt-in suite creates isolated fixtures in the local database and cleans them up.

```sh
CAREFLOW_DB_TESTS=1 pnpm --filter @careflow/api test:integration
```

```powershell
$env:CAREFLOW_DB_TESTS = '1'
pnpm.cmd --filter @careflow/api test:integration
Remove-Item Env:CAREFLOW_DB_TESTS
```

The suites exercise session rotation and expiry, ownership checks, real MySQL booking races, clinical draft finalization, and replay-safe CareAssist confirmation. Provider failure tests use deterministic responses, so tests do not require a Gemini key.

The Phase 5.1 release audit passed **28 default tests** and **31 integration tests** against local MySQL 8.4.

## Reliability and recovery

| Symptom                                             | Recovery                                                                                                                                                                                                                                                                     |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docker engine unavailable                           | Start Docker Desktop in Linux container mode, or start Docker Engine on Linux. Wait for `docker info` to work, then run `pnpm dev`.                                                                                                                                          |
| Liveness is 200 and readiness is 503                | Check `docker compose ps mysql`. Start the existing service with `docker compose up -d --no-recreate --wait --wait-timeout 150 mysql`. Retry after readiness returns 200. Keep the named volume.                                                                             |
| Startup reports an occupied port or duplicate stack | Use the process information in the error to locate the existing listener. Stop your own old stack with Ctrl+C. The launcher leaves unrelated processes alone.                                                                                                                |
| A browser tab cannot restore its session            | Bring the tab to the foreground after the API recovers or select **Try again**. Temporary failures preserve a valid session. Sign in again when the refresh session has expired or been revoked. Sessions can survive an API restart with the same database and JWT secrets. |
| An appointment write fails or times out             | The client preserves input and refreshes availability after a conflict. Check the current appointment before resubmitting an ordinary write whose response timed out. CareAssist lets you retry the same prepared action.                                                    |
| CareAssist is temporarily unavailable               | Ordinary clinic workflows stay available. Retry after the service recovers. For a provider quota response, wait for the applicable limit to reset.                                                                                                                           |

See the [Phase 4.7 recovery handoff](docs/phase-4.7-handoff.md) for outage scenarios and verification details.

## Screenshots

The repository contains illustrations. The [screenshot checklist](docs/screenshot-checklist.md) defines the ten portfolio captures and how to prepare a fictional dataset for each before adding a screenshot gallery.

## Deployment

CareFlow has been verified locally. A hosted portfolio demo is planned and no live URL is published.

1. Use **Railway Free** for one NestJS service and MySQL 8.4 with a persistent volume and private database networking. Set the API’s private `DATABASE_URL`, `NODE_ENV=production`, exact HTTPS `FRONTEND_ORIGIN`, and unique JWT secrets. Let Railway provide `PORT`, keep Swagger off, and use `/api/v1/health/ready` as the deployment health check. [Railway Free plan](https://docs.railway.com/pricing/free-plan) · [Railway health checks](https://docs.railway.com/deployments/healthchecks)
2. Build the API from the repository root with `pnpm exec turbo run build --filter=@careflow/api`. Apply migrations through the private pre-deploy command `pnpm db:deploy`, and set the start command to `pnpm --filter @careflow/api start`. Keep the Prisma CLI and migrations available to the pre-deploy environment. [Railway pre-deploy commands](https://docs.railway.com/deployments/pre-deploy-command)
3. Use **Vercel Hobby** for the personal, noncommercial web demo. Select `apps/web` as the root, enable access to workspace files outside it, choose Node.js 24 with the repository’s pinned pnpm, and build with `pnpm exec turbo run build --filter=@careflow/web`. Set `NEXT_PUBLIC_API_URL=/api/v1`, `API_PROXY_TARGET` to the HTTPS Railway API origin, and `SITE_URL` to the HTTPS web origin. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Vercel Turborepo setup](https://vercel.com/docs/monorepos/turborepo)
4. Verify HTTPS cookie forwarding, readiness after idle, uploads, database storage and usage, and backups before sharing the demo. Keep CareAssist disabled until a suitable Gemini **free-tier** model and quota are confirmed. Keep seeded administrator credentials private. [Gemini pricing](https://aistudio.google.com/docs/pricing)

Railway Free currently includes $5 of monthly resource usage and one 0.5 GB volume without a paid subscription. The API and database share that allowance. Expect cold starts, and services can stop when the allowance runs out. Use local execution as the portfolio fallback if the hosted stack cannot fit the free limits. See the [deployment handoff](docs/phase-4.5-progress.md#deployment-steps) for the detailed release procedure.

## Author

**Arbaz Ansari — Full Stack Developer**

[GitHub](https://github.com/ArbazWizard01) · [LinkedIn](https://www.linkedin.com/in/arbaz-ansari01/)

Released under the [MIT License](LICENSE).
