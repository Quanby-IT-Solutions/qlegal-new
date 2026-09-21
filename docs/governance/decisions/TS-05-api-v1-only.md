# TS-05 — The app consumes `/api/v1` published contracts only

**Status:** Accepted · **Decided:** 2026-08-27 (M0) · **Owner:** GOV-1 · **TOR:** TS-05, INT-01, SEC-01

## Decision

The application consumes **only** the Client's versioned REST/oRPC API at `/api/v1/...`, using the contracts
published in `packages/contracts/src/modules/v1/`. Undocumented and development-only endpoints are
prohibited.

Specifically prohibited in shipped code, at any build flavour:

| Endpoint | Why |
|---|---|
| `/api/v1/spec.json`, `/api/v1/docs` | Dev-only OpenAPI/Scalar; disabled when `NODE_ENV === "production"`. Anything depending on them breaks in production by construction. |
| `/api/v1/auth/open-api` | Better Auth's OpenAPI reference — documentation, not a contract. |
| Any route not present in `packages/contracts` | Not a published contract. |

## Context

TS-05 fixes both halves: the versioned prefix *and* the prohibition on dev-only routes. The backend sets URI
versioning in `apps/backend/src/bootstrap.ts`; business features are contract-typed in `@repo/contracts` and
served under `/api/v1`.

## Consequences

- **Contract drift is a backend conversation, not a client workaround.** Where the mobile app needs a shape
  `/api/v1` does not expose, the requirement is raised with the Client's backend team and tracked in the risk
  register — the four Sec. 3.5 gaps (R-01..R-04) are exactly this, and TOR Sec. 3.5 forbids working around
  them with insecure client-side substitutes.
- **The current template violates this and must be fixed.** `apps/mobile` targets
  `/api/v1/example/todos`, a contract with no backend controller (`v1.module.ts` registers no
  `ExampleModule`). Removed with the template scaffolding (see `TS-01`, risk R-12).
- **Base URL is environment-injected, never hard-coded** (TS-08). Note the known default mismatch: the
  backend's `.env.example` uses `PORT=3080` while `apps/mobile/.env.example` points at `:3000`; an Android
  emulator should target `http://10.0.2.2:3080/api`. REL-1 owns per-environment configuration.
- **Auth transport follows the published contract, not convenience.** The backend is cookie-session based
  today (`SessionContextService`, Better Auth) with no documented bearer path. AUTH-1 specifies the bearer
  interface it requires (R-01) and, until that lands, uses the *published* cookie mechanism with secure
  persistence — it does **not** store raw credentials to replay sign-in, which TOR Sec. 3.5 names explicitly
  as an unacceptable substitute.
