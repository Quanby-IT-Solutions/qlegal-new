# QLegal Remediation — Domain Model (shared vocabulary)

One page so every ticket names the same controls the same way. Entity/file names are the codebase's own, per the audit.

## Glossary (ubiquitous language)

- **Payment intent** — `payment_intents` row; the app-side record a gateway transaction may settle. Settlement = status → `succeeded` + downstream credit.
- **Gateway transaction id** — TLPE/AltPayNet-side id. **Settlement invariant (Flow A):** a client-supplied id may *confirm* a stored id, never *override* it; before capture, `remote.merchantReferenceId === intent.id` and remote amount === intent amount; one gateway id settles at most one intent (partial unique index on settled `external_id`).
- **Balance mutation** — any wallet/token ledger write. Must be an atomic guarded SQL update (`SET balance = balance - n WHERE balance >= n`) or `SELECT … FOR UPDATE` in a transaction. Never read-modify-write.
- **Platform role** — `users.platformRole` ∈ `user | admin | super_admin`, derived server-side per request. This is the enforcement vocabulary: stories say "as a user with role `admin`", and criteria assert the guard, never a job title.
- **Guard stack** — `QlegalSessionGuard` (authn) → `RoleGuard` + `@Roles(…)` (authz) → `EmailVerifiedGuard` / MFA state. Guards **fail closed**: an unresolvable session context is a denial, not a pass-through.
- **Session context middleware** — resolves the session before guards. Route matching is on **parsed pathname only** (Flow C), never on `originalUrl` (which includes the query string).
- **SlidingWindowRateLimitService** — the single Redis Lua sliding-window limiter. Owned by epic THR; consumed by ATH-4, THR-4..7. Gains a `failClosed` option: auth-class limits deny on Redis failure; convenience limits may fail open.
- **Client IP** — derived by `getClientIp` from the **right-hand** trusted hop of `X-Forwarded-For` with `trust proxy: 1`. Every IP-keyed limit depends on this (THR-2 precedes IP-keyed limit tickets).
- **Scan pipeline** — ClamAV worker consuming uploads and writing `files.virusScanStatus`. Serve predicates (`getActiveRecordForUser` / `ForTenant`) admit only `clean | skipped` (Flow B).
- **Trusted-caller boundary** — the four `…ById` file methods that skip ownership checks. Convention: rename `…Unchecked`, require a `TrustedInternalCaller` marker argument, lint-forbid outside whitelisted internal call sites.
- **Env gating convention** — all environment checks read the validated env object (`env.NODE_ENV`), and dev-only modules are excluded from the Nest module graph in production (`… === "production" ? [] : […]`) — not guarded inside handlers.
- **Audit helper / audit row** — existing interceptor; PRV-2 makes `targetId` real. Denials and privileged actions are audited.
- **Edge** — the Nginx config in `docker/nginx/`. The **only** public reach path: backend containers `expose:` internally, never `ports:` on 0.0.0.0. Edge owns deny rules for `/api/v1/(metrics|docs|spec.json|internal/)`, `limit_req`, `client_max_body_size`, `server_tokens off`.
- **Retention class** — per-data-class purge window config. `non_notarial_user_data: 30d`; `notarial_record: exempt (legal review pending)`.

## State machines

### virusScanStatus (Flow B — the heart of FIL-1/FIL-2)
```
upload ──► pending ──worker──► clean ────────► servable
                    │
                    ├────────► infected ─────► blocked (403 on serve; owner notified)
                    └────────► error ──retry──► pending   (max N retries → infected-by-policy? No: → error, blocked, alert)
backfill (pre-worker rows) ──► skipped ──────► servable
```
Enforcement lives in the shared serve predicates only. `error` and `pending` are **not servable** once FIL-2 ships.

### Payment intent settlement (Flow A)
```
created ──► pending ──sync/webhook──► [verify: ref match + amount match + external_id unused] ──► succeeded ──► credited (same transaction)
                                   └─ any check fails ──► pending (no capture, discrepancy logged + audited)
```

## Cross-epic ownership (watch these)
- **`SlidingWindowRateLimitService`** — owned by THR (THR-3 adds `failClosed`); ATH-4 consumes it. Rule: only THR tickets change the limiter itself; consumers pass options.
- **Edge config** — owned by EDG-3 as one consolidated change (absorbs RL-08, INFRA-04, API-08, API-11). Rule: FIL-5's body-size limits must reconcile with EDG-3's `client_max_body_size`, decided in EDG-3.
- **`packages/auth/src/config.ts`** — touched by ATH-5, ATH-6, ATH-11, THR-1, CFG-1. Rule: land in build order; each PR rebases on the previous; one reviewer owns the file across the wave.
- **`files.service.ts` predicates** — FIL-2 owns the gate; FIL-3 owns the trusted-caller boundary; FIL-4/FIL-5 extend validation. Rule: FIL-2's predicate signature is the contract; later tickets extend, never fork.
