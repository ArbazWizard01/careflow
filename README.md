# CareFlow

CareFlow is a portfolio demonstration of appointment and clinic management for a single clinic. All demo medical data and identities are fictional. CareFlow is unsuitable for real patient care and has no healthcare certification.

Phase 1 establishes the workspace, database, API foundation, and a welcome page with an API connection check. Planned features include doctor discovery by specialization, weekly schedules and time off, booking and rescheduling, consultations, prescriptions, medical history, and dashboards for patients, doctors, and administrators.

## Stack and layout

| Location          | Responsibility                                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web`        | Next.js App Router, React, strict TypeScript, Tailwind CSS, shadcn/ui, Geist, Lucide, TanStack Query, React Hook Form, Zod, Axios, Sonner, next-themes |
| `apps/api`        | NestJS, strict TypeScript, MySQL 8.4 LTS, Prisma ORM 7, Passport/JWT dependencies, bcrypt, class-validator, class-transformer, Swagger, Jest           |
| `packages/shared` | Browser-safe TypeScript constants and API contracts consumed by both apps                                                                              |
| `docs`            | [Architecture](docs/architecture.md) and [database design](docs/database.md)                                                                           |

The workspace uses pnpm, Turborepo, ESLint, and Prettier.

## Local setup

Install Node.js 24 LTS and pnpm 12.29.0. Use an installed MySQL 8.4 server, an isolated hosted MySQL database, or Docker Compose. On Windows PowerShell systems that block the pnpm script shim, use `pnpm.cmd` for the commands below.

```sh
pnpm install --frozen-lockfile
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

In PowerShell, use `Copy-Item apps/api/.env.example apps/api/.env` and `Copy-Item apps/web/.env.example apps/web/.env.local`.

For optional Docker development, copy the root `.env.example` to `.env`, set distinct `MYSQL_PASSWORD` and `MYSQL_ROOT_PASSWORD`, then run `docker compose up -d --wait mysql`. The service binds to localhost and persists data in a named volume. The `MYSQL_DATABASE`, `MYSQL_USER`, and `MYSQL_HOST_PORT` settings control its initial database, application account, and host port. The example files contain placeholders.

| Application setting                       | Local setup                                                                                                                                                               |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                            | Set the API MySQL URL with actual development credentials. Percent-encode reserved characters in the username and password. Use the host port from Compose if applicable. |
| `SHADOW_DATABASE_URL`                     | Set only for authoring migrations if your database account cannot create and drop a temporary database. Use a dedicated disposable database with its own URL.             |
| `DEMO_SEED_PASSWORD`                      | Set only for development seeding. Use at least 12 characters and a maximum of 72 UTF-8 bytes.                                                                             |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Development permits blank values before authentication is implemented. Production requires two distinct values of at least 32 characters.                                 |
| `FRONTEND_ORIGIN`                         | Exact allowed web origins, comma-separated. Defaults to `http://localhost:3000`.                                                                                          |
| `CLINIC_TIMEZONE`                         | Defaults to `Asia/Kolkata`. Use an IANA timezone.                                                                                                                         |
| `SWAGGER_ENABLED`                         | Defaults to enabled in development and disabled otherwise. Set to `true` or `false` to override.                                                                          |
| `NEXT_PUBLIC_API_URL`                     | Public API base URL, including `/api/v1`. The local default is `http://localhost:4000/api/v1`.                                                                            |

Apply the checked-in migration to a fresh local database with `db:deploy`. It uses the application database and requires schema migration privileges. Use `db:migrate` when authoring schema changes and reviewing the generated SQL.

```sh
pnpm --filter @careflow/api db:validate
pnpm db:generate
pnpm db:deploy
pnpm db:seed
pnpm dev
```

Seeding is optional and explicitly requires `NODE_ENV=development` and `DEMO_SEED_PASSWORD`. Demo addresses use `@careflow.example` with aliases `admin`, `doctor1` through `doctor5`, and `patient1` through `patient10`. Reruns preserve existing demo credentials, profiles, and schedules. The demo uses a separate development database.

- Web at [localhost:3000](http://localhost:3000)
- API liveness at [localhost:4000/api/v1/health](http://localhost:4000/api/v1/health)
- Swagger UI at [localhost:4000/api/docs](http://localhost:4000/api/docs) and OpenAPI JSON at [localhost:4000/api/docs-json](http://localhost:4000/api/docs-json)

The liveness endpoint validates the HTTP application setup. Database connectivity is established on the first database operation.

## Workspace commands

| Command            | Action                                                         |
| ------------------ | -------------------------------------------------------------- |
| `pnpm dev`         | Build the shared contracts and start both apps with watch mode |
| `pnpm build`       | Build both apps and shared contracts                           |
| `pnpm lint`        | Lint the workspace                                             |
| `pnpm typecheck`   | Verify strict TypeScript checks                                |
| `pnpm test`        | Run API foundation tests                                       |
| `pnpm format`      | Format workspace source and docs                               |
| `pnpm db:generate` | Generate the API-only Prisma Client                            |
| `pnpm db:migrate`  | Apply and author development migrations                        |
| `pnpm db:deploy`   | Apply committed migrations                                     |
| `pnpm db:seed`     | Insert fictional development fixtures                          |
| `pnpm db:studio`   | Start Prisma Studio for the configured database                |

## Planned deployment

- **GitHub** hosts the pnpm monorepo and checked-in migration history.
- **Vercel** uses the Next.js preset and `apps/web` as its root, with access to workspace files outside that directory. Set `NEXT_PUBLIC_API_URL` to the public Railway API base URL and use `pnpm exec turbo run build --filter=@careflow/web` to build the shared package first. [Vercel monorepo documentation](https://vercel.com/docs/monorepos/turborepo)
- **Railway API** uses the repository root, Node 24, and the pinned pnpm version. Build with `pnpm exec turbo run build --filter=@careflow/api`. Set the pre-deploy command to `pnpm db:deploy` and the start command to `pnpm --filter @careflow/api start`. Set production environment variables, including the Vercel origin, and keep Swagger disabled unless explicitly needed. [Railway monorepos](https://docs.railway.com/deployments/monorepo) · [Pre-deploy commands](https://docs.railway.com/deployments/pre-deploy-command)
- **Railway MySQL** uses MySQL 8.4 and a persistent volume in the same Railway project and environment as the API. Set the API's `DATABASE_URL` to `${{MySQL.MYSQL_URL}}` if the service is named `MySQL`, or use the equivalent private URL for an application database account. The host should resolve on Railway's private network. Keep the database private and run schema migrations from the Railway pre-deploy environment. [Railway MySQL](https://docs.railway.com/databases/mysql) · [Private networking](https://docs.railway.com/networking/private-networking/how-it-works)

The repository is licensed under [MIT](LICENSE).
