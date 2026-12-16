# @repo/backend

NestJS API server with oRPC contracts, Better Auth, and Drizzle ORM.

## Tech Stack

- **Framework**: NestJS
- **API Contracts**: oRPC (type-safe, OpenAPI-generated)
- **Database**: Drizzle ORM + PostgreSQL
- **Auth**: Better Auth
- **Validation**: Zod (via `@repo/contracts`)
- **API Docs**: Scalar (auto-generated from oRPC contracts)

## Structure

```
apps/backend/src/
├── bootstrap.ts             # App creation and startup orchestrator
├── main.ts                  # Entry point
├── app.module.ts            # Root module
├── common/                  # Reusable NestJS modules
│   ├── database/            # Database module, providers
│   ├── decorators/          # Custom decorators
│   ├── filters/             # Global exception filters
│   └── orpc/                # oRPC integration module
├── config/                  # App configuration
│   ├── api-versions.config.ts  # Version registry and contract re-exports
│   ├── app.config.ts           # CORS, body parser, graceful shutdown
│   ├── auth.config.ts          # Better Auth middleware and routes
│   ├── env.config.ts           # Environment validation
│   └── swagger.config.ts       # OpenAPI doc generation (Scalar)
├── modules/                 # Feature modules by API version
│   └── v1/
│       ├── v1.module.ts
│       ├── health/
│       │   ├── health.module.ts
│       │   ├── health.controller.ts
│       │   └── health.service.ts
│       └── examples/
│           └── todos/
│               ├── todos.module.ts
│               ├── todos.controller.ts
│               ├── todos.service.ts
│               └── todos.controller.spec.ts
└── utils/                   # Pure utility functions
    └── openapi.ts
```

## Development

```bash
# From monorepo root
pnpm dev:backend

# Or directly
pnpm --filter @repo/backend dev
```

Runs on [http://localhost:3000](http://localhost:3000)

## Run Production Entry Point Locally

Use this when you want local behavior that matches Docker/ECS (`node dist/main.js`):

```bash
# From monorepo root
pnpm build
pnpm --filter @repo/backend start
```

Why this flow: it ensures dependent workspace packages are built before backend starts.

## Environment Variables

| Variable                      | Required | Description                                                                     |
| ----------------------------- | -------- | ------------------------------------------------------------------------------- |
| `DATABASE_URL`                | Yes      | PostgreSQL connection string                                                    |
| `BETTER_AUTH_SECRET`          | Yes      | Auth secret key                                                                 |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Yes      | Comma-separated trusted origins                                                 |
| `CORS_ORIGINS`                | Yes      | Comma-separated CORS origins                                                    |
| `DATA_ENCRYPTION_KEY`         | Prod     | 32-byte envelope key for stored integration secrets (`base64:`, `hex:`, or raw) |
| `PORT`                        | No       | Server port (default: 3000)                                                     |
| `GOOGLE_CLIENT_ID`            | No       | Google OAuth client ID                                                          |
| `GOOGLE_CLIENT_SECRET`        | No       | Google OAuth client secret                                                      |
| `APPLE_CLIENT_ID`             | No       | `com.quanbyit.qlegal`; with the secret below it enables Sign in with Apple      |
| `APPLE_CLIENT_SECRET`         | No       | ES256 JWT (iss `CJFB43H22U`, sub `com.quanbyit.qlegal`, max 6 months), not the .p8 |

See `.env.example` for reference.

## API Endpoints

- **Liveness**: `GET /api/v1/health/live` — Process is up (no dependency checks)
- **Readiness**: `GET /api/v1/health/ready` — Returns 503 when PostgreSQL is unreachable
- **Health (alias)**: `GET /api/v1/health` — Same as readiness (compatibility)
- **Metrics**: `GET /api/v1/metrics` — Prometheus scrape endpoint
- **Docs**: `GET /api/v1/docs` — Interactive API documentation (Scalar)
- **OpenAPI Spec**: `GET /api/v1/spec.json` — Raw OpenAPI JSON

## Scripts

| Command         | Description             |
| --------------- | ----------------------- |
| `pnpm dev`      | Start in watch mode     |
| `pnpm build`    | Build for production    |
| `pnpm start`    | Start production build  |
| `pnpm test`     | Run unit tests          |
| `pnpm test:e2e` | Run E2E tests           |
| `pnpm test:cov` | Run tests with coverage |
| `pnpm test:integration:commission` | Run the commission certificate integration suites against a local test database (below) |

## Commission certificate integration specs (local test database)

The commission certificate suites (`admin/lib/enp-commission-revocation`, `-admin-upload`,
`-review-transaction`, and `appointments/enp-reassignment-after-revoked-cancel`, all
`*.integration.spec.ts`) run real SQL against Postgres. They **skip** unless `QA_PG_URL` is set, and they refuse any URL whose host is
not `localhost`, `127.0.0.1` or `[::1]`, or whose database name does not end in `_test`. Storage,
email and other external calls are mocked; they need no secrets.

One-time setup (local Postgres, disposable database):

```bash
createdb -h localhost -U postgres qlegal_t007_test
# Apply every migration to it (from the monorepo root):
DATABASE_URL=postgres://postgres:@localhost:5432/qlegal_t007_test pnpm -F @repo/db migrate
```

Run them (from `apps/backend`):

```bash
QA_PG_URL=postgres://postgres:@localhost:5432/qlegal_t007_test pnpm test:integration:commission
# One suite:
QA_PG_URL=postgres://postgres:@localhost:5432/qlegal_t007_test pnpm test:integration:commission enp-commission-admin-upload
```

Each suite seeds its own rows with a unique prefix and deletes them afterwards, so they can share
one database; re-apply migrations after pulling new ones. The script runs in band (the
suites share rows like `audit_events`). Each suite closes its `pg` client and the app's pool in
`afterAll`, and the run exits cleanly with `--detectOpenHandles`; `--forceExit` is kept in the
script only as a guard so a CI job can never hang on a stray handle. Other integration specs in the
repo (for example `tokens/meeting-extension-audit`, `public-profile.sentinel`) have their own env
and timeout needs and are not part of this script.
