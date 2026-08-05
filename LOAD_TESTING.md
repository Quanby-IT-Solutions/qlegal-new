# Safe load-test environment

This profile is disposable and local-only. It uses PostgreSQL on `127.0.0.1:55432`
and MinIO on `127.0.0.1:59000` (`59001` for the console). Both use `tmpfs`, so
stopping the Compose project destroys the data.

## Commands

```bash
pnpm db:assert:disposable  # Fail fast if DATABASE_URL is not disposable
pnpm load-test:reset   # Start infra, wipe it, migrate, and seed deterministic users
pnpm load-test:backend # Start the backend with safe local provider settings
pnpm load-test:down    # Stop services and remove any Compose volumes
```

Run the web app normally in another terminal with `pnpm dev:web`. The backend is
available on port `3080`.

The deterministic seed accounts come from `packages/db/src/seed.ts`, including:

- `admin@qlegal.local` / `admin12345`
- `principal1@qlegal.local` / `principal12345`
- `principal2@qlegal.local` / `principal12345`
- `lawyer@qlegal.local` / `lawyer12345`

## Safety properties

See also `SCALING.md` for Redis, pool sizing, and multi-replica gates.

- The backend starts only when `DATABASE_URL` points to the local
  `qlegal_load_test` database and `S3_ENDPOINT` points to local MinIO.
- Email uses the console adapter, even if inherited mail credentials exist.
- Payment simulation is enabled for every meeting payment path while
  `LOAD_TEST_MODE=true`.
- LiveKit join tokens are deterministic mocks with a local websocket URL.
- Payment, identity, LiveKit, LMS, DocOnChain, Supreme Court, AI, maps, and VPN
  provider credentials/endpoints are removed by the launcher.
- Backend startup fails if any external provider credential or endpoint is
  reintroduced while `LOAD_TEST_MODE=true`.
- MinIO objects and the PostgreSQL `public` schema are cleared on every reset.

`.env.load-test.example` documents the effective environment. Never copy real
credentials into it.
