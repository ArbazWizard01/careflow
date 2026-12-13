# CareFlow architecture

CareFlow uses a single-clinic modular monolith. NestJS owns business rules and persistence. Next.js renders the user interface and calls the versioned HTTP API. MySQL 8.4 stores application data through Prisma.

## Application boundaries

- The web app uses App Router server components by default. Add client components for interaction, TanStack Query for API server state, and React Hook Form with Zod for forms. The browser reads only the public API URL. Protected data must avoid static rendering and shared caches.
- The API handles request validation, authorization, transactions, and response selection. Controllers expose HTTP endpoints, services implement business rules, DTOs validate input, guards enforce access, and Prisma handles persistence. Own features in `apps/api/src/modules` by domain as implementation progresses.
- The shared package publishes compiled JavaScript and types. It contains browser-safe contracts and constants. Prisma models, adapters, application configuration, and server secrets stay in the backend.

## Authentication and authorization

The planned auth module will use Passport JWT validation and short-lived access tokens. Hash passwords with bcrypt. Rotate refresh tokens and maintain revocation/expiration state using only stored token hashes. The refresh token design should use an HttpOnly, Secure cookie with an explicit SameSite and CSRF policy. Prefer same-site custom web and API origins for cookie-based refresh. Login, token rotation, logout, and authorization guards belong to a later phase.

Use roles for broad permissions and resource ownership for individual records. Patients may access their own history. Doctors may access clinical records for appointments assigned to them. Give administrators only the administrative permissions their role requires. Backend queries must select explicit fields, with separate public, private, and clinical projections. Do not expose hashes, raw tokens, or technical database errors in response bodies or logs.

## Operational boundaries

The liveness route tests HTTP process startup. Future infrastructure can add a separate database readiness check. App settings are validated at startup, CORS uses exact origins, and the HTTP exception filter emits a stable public error shape. Keep logs free of medical and authentication data.

Deploy the web app to Vercel and the API and MySQL to Railway from the GitHub monorepo. Build each app with its shared workspace dependency. Run committed migrations in Railway's private pre-deploy environment before starting the new API. See the [deployment configuration in the README](../README.md).

CareFlow is a portfolio demonstration using fictional medical data. It has no healthcare certification and is unsuitable for real clinical use.
