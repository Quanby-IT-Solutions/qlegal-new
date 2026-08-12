# Phase 6 — Intermediate Findings: Secrets & Config, Dependencies/Supply Chain, Docker/Nginx/CI

**Scope:** Audit Areas 6, 11 & 12. Read-only. No files were created or modified. `pnpm audit` was not run — this phase is a read-only inspection, so dependency risk below is derived from manifests, the workspace catalog, and version analysis rather than a live advisory scan.

---

## 1. Executive summary (Phase 6 scope only)

**Provisional verdict for Areas 6–11–12: NO-GO.** Three High findings, all repo-fixable.

The picture is mixed but the failures are structural. Secret hygiene is good — `.env` is gitignored and dockerignored in every location, no live credential appears in any tracked file, and the load-test profile has a genuinely rigorous fail-closed guard. But secret validation is weak: `BETTER_AUTH_SECRET` is typed as an unconstrained `z.string()`, the committed example sets it to `default-secret-for-testing-change-in-production`, and all three env validators disable themselves entirely whenever `CI` is set in the environment.

The two most consequential findings are infrastructure and supply chain. The staging and production compose files publish the backend container directly to `0.0.0.0` on the host, bypassing the nginx edge entirely — this is the concrete reachability path for Phase 5's public docs and metrics endpoints. And the root postinstall hook executes `pnpm dlx sherif@latest` on every install, including CI and Docker builds: unpinned remote code execution at install time.

### Top 5 risks in this phase

1. **INFRA-01** — Backend published on `0.0.0.0:3000` in staging and production compose, bypassing the edge proxy.
2. **DEP-01** — postinstall runs `pnpm dlx sherif@latest`, fetching and executing an unpinned remote package during every install.
3. **SEC-01** — `BETTER_AUTH_SECRET: z.string()` with no minimum length, plus a weak committed default in `.env.example`.
4. **SEC-02** — `skipValidation: !!process.env.CI` in all three env validators silently disables every check.
5. **SEC-03** — `verify-manual-unlock.ts` is an unauthenticated server action performing a timing-unsafe staff-password comparison.

**External dependency / residual risk (non-blocking):** Actual values injected into `${DATABASE_URL}`, `${BETTER_AUTH_SECRET}`, `${TLPE_SECRET}` etc. come from SSM Parameter Store and the VPS host environment. Host-level firewalling of the published backend port, ALB listener rules, and TLS termination are outside the repo. INFRA-01 remains blocking because the compose file that publishes the port is a tracked repository file.

---

## 2. Findings table

| ID | Sev | Area | File:Line | Issue | Fix | Conf |
|----|-----|------|-----------|-------|-----|------|
| INFRA-01 | High | 12 | `docker-compose.production.yml:68-69`; `docker-compose.staging.yml:73-74` | Backend published to `0.0.0.0:${BACKEND_HOST_PORT:-3000}`, bypassing the nginx edge | Replace `ports:` with `expose:` only; route all ingress through edge | High |
| DEP-01 | High | 11 | `package.json:34-35` | postinstall → `pnpm lint:ws` → `pnpm dlx sherif@latest` executes unpinned remote code on every install | Pin the version and move to an explicit CI step, not postinstall | High |
| SEC-01 | High | 6 | `env.config.ts:48`; `.env.example:27` | `BETTER_AUTH_SECRET: z.string()` — no `.min()`; example ships `default-secret-for-testing-change-in-production` | `z.string().min(32)`; remove the default from the example | High |
| SEC-02 | Medium | 6 | `env.config.ts:482`; `apps/web/env.ts:102`; `packages/auth/src/config.ts:39` | `skipValidation: !!process.env.CI` disables all env validation whenever CI is set | Gate on `npm_lifecycle_event` only, never on CI | High |
| SEC-03 | Medium | 6 | `verify-manual-unlock.ts:6-10` | Unauthenticated server action; `password === expected` is timing-unsafe and unthrottled | Require a session, use `timingSafeEqual`, rate-limit | High |
| SEC-04 | Medium | 6 | `cert-exam.service.ts:776-784`; `env.config.ts:415` | `CERT_EXAM_DEV_ASSIST=true` enables `/cert-exam/dev-perfect` in production | Make the endpoint unavailable when `NODE_ENV === "production"`, no override | High |
| DEP-02 | Medium | 11 | `pnpm-workspace.yaml:26`; `packages/db/package.json:78` | drizzle-orm / drizzle-kit pinned to `1.0.0-beta.9-e89174b` — a pre-release git build | Pin to a stable 0.x release, or document an explicit acceptance | High |
| DEP-03 | Medium | 11 | `.github/workflows/ci.yml` + deploy-*.yml | Third-party actions pinned to mutable tags, not commit SHAs (incl. `tj-actions/changed-files@v46`) | Pin every third-party action to a full commit SHA | High |
| INFRA-02 | Medium | 12 | `apps/ai-service/Dockerfile:1-14` | Runs as root; base image not digest-pinned; no healthcheck | Add a non-root USER; pin by digest | High |
| INFRA-03 | Medium | 12 | `docker-compose.production.yml:72-105` | Omits `S3_*` (required in prod) and `COMPLIANCE_EXPORT_SIGNING_KEY` | Add the required variables, or document the host `.env` | High |
| INFRA-04 | Medium | 12 | `docker/nginx/staging-edge.conf:18-51` | No `client_max_body_size`, no `limit_req`, no `server_tokens off`, no security headers, no deny rules | Add all four; consolidated fix | High |
| DEP-04 | Medium | 11 | `apps/ai-service/requirements.txt:1-8` | Exact pins are good, but all early-2025; pymupdf parses untrusted PDFs | Run a Python advisory scan; refresh pymupdf, fastapi, openai | Medium |
| INFRA-05 | Low | 12 | backend / root Dockerfiles | Runner stages copy full `node_modules` including devDependencies | Install with `--prod` in a dedicated deps stage | High |
| INFRA-06 | Low | 12 | `docker-compose.production.yml:26` | Production edge mounts `staging-edge.conf` | Add a `production-edge.conf` | High |
| INFRA-07 | Low | 12 | `docker-compose.yml:51, 78` | Dev compose binds web/backend to all interfaces | Prefix both with `127.0.0.1:` | High |
| INFRA-08 | Low | 12 | `docker-compose.production.yml:32-37` | Edge healthcheck is `nginx -t` — validates config syntax, not serving | Use the existing `/healthz` endpoint | High |
| SEC-05 | Low | 6 | `docker-compose.yml:61-62, 79-80` | Dev compose loads entire `apps/*/.env` into containers via `env_file` | Enumerate variables explicitly | High |
| SEC-06 | Low | 6 | `ci.yml:77-78` | test job grants `pull-requests: write` while running third-party actions on PR code | Move commenting to a separate minimal-permission job | Medium |
| DEP-05 | Info | 11 | `tlpe-probe-brands.mjs:10-24` | Dev script parses `../.env` and calls the live TLPE API; not excluded from the backend build context | Move under a gitignored path or add to `.dockerignore` | High |

---

## 3. Detailed findings

### INFRA-01 — Backend container published directly to the host, bypassing the edge · High

Both deployment compose files publish the backend on a host interface:

```yaml
# docker-compose.production.yml:65-71 (staging identical)
backend:
  ports:
    - "0.0.0.0:${BACKEND_HOST_PORT:-3000}:${BACKEND_PORT:-3100}"  # ← host-wide bind
  expose:
    - "${BACKEND_PORT:-3100}"
```

The `expose:` directive alone satisfies the architecture. The `ports:` mapping creates a second, unproxied ingress path on host port 3000.

**Attack scenario.** An attacker scans the EC2 public address, finds port 3000 speaking the NestJS API, and bypasses nginx entirely: public OpenAPI (API-02), public metrics (API-03), internal AI route (API-11). Direct connection also lets the attacker set `X-Forwarded-For` freely, defeating every IP-keyed rate limit (RL-02).

**Fix.** Remove the `ports:` block; keep `expose:` only.

### DEP-01 — postinstall executes an unpinned remote package · High

```json
"lint:ws": "pnpm dlx sherif@latest",
"postinstall": "node -e \"try { require('node:child_process').execSync('pnpm lint:ws', { stdio: 'inherit' }) } catch { ... }\""
```

Runs on every `pnpm install`: developer machines, all three CI install steps, and inside every Docker build. Not in the lockfile, so `--frozen-lockfile` provides no protection.

**Attack scenario.** Compromise the sherif package → next CI run or image build fetches `@latest` and executes it with the runner's full environment (including secrets via `secrets: inherit` on deploy runs).

**Fix.** Pin the version and move out of postinstall to an explicit CI step. Better: add sherif as a root devDependency so it is lockfile-pinned.

### SEC-01 — Auth secret has no strength constraint and ships a weak default · High

```ts
BETTER_AUTH_SECRET: z.string(),  // no .min()
```

`.env.example` ships `default-secret-for-testing-change-in-production`. This secret is also the pepper for both OTP hash functions.

**Attack scenario.** A deployment stood up by copying `.env.example` misses the secret line and boots without complaint. Attacker forges a valid Better Auth session cookie for any userId as super_admin, and precomputes the OTP pepper offline.

**Fix.** `z.string().min(32)` + placeholder-rejection refine; blank the example value.

### SEC-02 / SEC-03 / SEC-04 — Configuration-driven bypasses · Medium

- All three env validators share `skipValidation: !!process.env.CI` — every check disappears wherever CI is set.
- The sole server action is an unauthenticated, timing-unsafe password oracle (corrects Phase 5 positive-assurance item A24).
- `CERT_EXAM_DEV_ASSIST=true` can enable perfect-score submission in production (staging compose sets `NODE_ENV=production`).

### DEP-02 / DEP-03 / DEP-04 — Supply-chain posture · Medium

- Drizzle is a beta/git-hash build for notarial records and payment ledgers.
- Third-party GitHub Actions are tag-pinned (including `tj-actions/changed-files@v46`, subject of a 2025 supply-chain compromise).
- Python deps are exact-pinned but all early-2025; pymupdf parses untrusted PDFs and has a recurring CVE history.

### INFRA-02 / INFRA-03 / INFRA-04 — Container and edge configuration · Medium

- AI service runs as root, floating base tag, no healthcheck.
- Production compose omits required `S3_*` and `COMPLIANCE_EXPORT_SIGNING_KEY`.
- Nginx missing `client_max_body_size`, `limit_req`, `server_tokens off`, security headers, and deny rules for metrics/docs/internal.

---

## 4. Positive assurance — what was verified as correct

### Area 6 — Secrets & Configuration

| # | Control | Evidence |
|---|---------|----------|
| A1 | No live secret is committed anywhere | All `.env.example` values are placeholders or commented blanks |
| A2 | `.env` is excluded from git and from every Docker build context | |
| A3 | `.git` is excluded from build contexts | |
| A4 | No secrets are baked into image layers | No `COPY .env`; no secret as ARG |
| A5 | No `NEXT_PUBLIC_*` variable is sensitive | |
| A6 | Backend application code has zero direct `process.env` reads for secrets | All via validated env object |
| A7 | No insecure `?? "fallback-secret"` pattern anywhere | |
| A8 | CI contains no real credentials | Disposable placeholder credentials only |
| A9 | CI uses `pull_request`, never `pull_request_target` | |
| A10 | No script-injection sink in CI | No untrusted interpolation into `run:` blocks |
| A11 | Deploy workflows do not check out untrusted code | |
| A12 | Load-test profile fails closed and is genuinely rigorous | Rejects presence of 47 external provider credentials |
| A13 | Destructive DB scripts are guarded | |
| A14 | Turbo does not leak secrets into cache keys or task env | |
| A15 | Visa sandbox key material is gitignored and read from disk | |

### Area 11 — Dependency & Supply Chain

| # | Control | Evidence |
|---|---------|----------|
| A16 | `--frozen-lockfile` is used in every install path | Three CI jobs, three Dockerfiles |
| A17 | Install-time build scripts are allowlisted, not blanket-enabled | `onlyBuiltDependencies` names exactly ten packages |
| A18 | Versions are centrally pinned via the workspace catalog | |
| A19 | `packageManager` is pinned exactly and matches all Dockerfiles | |
| A20 | Python dependencies use exact `==` pins | |
| A21 | Pre-push hook runs tests only | No network fetch, no install |
| A22 | No prepare/postinstall in any workspace package | Only the root one flagged as DEP-01 |

### Area 12 — Infrastructure configs in the repository

| # | Control | Evidence |
|---|---------|----------|
| A23 | Four of five images run as an explicitly created non-root user | |
| A24 | Multi-stage builds with `turbo prune --docker` keep source out of runtime image | |
| A25 | Base images are tag-pinned to minor versions, never `latest` | |
| A26 | Healthchecks exist on the meaningful services | |
| A27 | `restart: unless-stopped` and explicit CPU/memory limits on the backend | |
| A28 | No privileged containers, no added capabilities, no host-path volume mounts | |
| A29 | `depends_on` uses `condition: service_healthy` | |
| A30 | Load-test compose is properly isolated | Internal network, loopback ports, tmpfs, MinIO anonymous disabled |
| A31 | Dev Redis is loopback-bound and gated behind a compose profile | |
| A32 | No database or Redis service is defined in staging or production compose | |
| A33 | Nginx edge forwards the correct proxy headers and handles WebSocket upgrade properly | |

---

## 5. Open questions carried into Phase 7

- **Corrections to earlier phases:** Phase 5 item A24 is superseded by SEC-03 (unauthenticated password oracle).
- **Merge candidates:**
  - INFRA-01 is the reachability root cause for API-02, API-03, API-11, and enables RL-02.
  - INFRA-04 consolidates RL-08, API-01 (edge headers), and API-08 (deny rules).
  - SEC-01/SEC-02 are the Area 6 home for Phase 1's AUTH-14.
  - FILE-05 vs RL-08 still need one reconciled body-size number.
- **Not verified:** `pnpm-lock.yaml` was not parsed for transitive advisories — a live `pnpm audit --prod` and `pip-audit` remain outstanding.
- **Out of scope residual risk:** Deploy workflows invoke `/root/deploy-staging.sh` and `/root/deploy-prod.sh` on the VPS — unauditable here.

---

**Phase 6 complete.** No files were created or modified. Awaiting your review before starting Phase 7 (Consolidation).
