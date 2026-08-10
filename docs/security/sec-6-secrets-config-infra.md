# SEC-6 — Secrets, environment configuration, and in-repo infrastructure audit

## Scope and method

This is the exhaustive static-analysis pass for Areas 6 (secrets and configuration) and 12
(in-repo infrastructure). It covers the checked-in environment examples, environment schemas
and direct `process.env` reads; all three GitHub Actions workflows; all five Dockerfiles; all four
Compose files; `docker/nginx/staging-edge.conf`; and `apps/web/next.config.ts`.

The pass searched tracked source and configuration for credential-shaped values, connection
strings, private-key markers, and public environment variables, then compared every relevant
runtime read with the backend, web, and auth validation schemas. It reviewed CI triggers,
permissions, expression interpolation, secret flow, deployment controls, image/action pinning,
container users, port exposure, network isolation, resource limits, health checks, proxy
hardening, and browser security headers.

This was source review only. No application, infrastructure, audit, or runtime command was
executed. Cloud firewalls, security groups, IAM, SSM contents, GitHub Environment protection
rules, and the VPS scripts invoked by CI are external dependencies and require runtime or
platform verification.

### Inventory inspected

- Environment/configuration: `apps/backend/.env.example`, `apps/web/.env.example`,
  `apps/mobile/.env.example`, `packages/db/.env.example`, `.env.load-test.example`,
  `apps/backend/src/config/env.config.ts`, `apps/web/env.ts`, and
  `packages/auth/src/config.ts`, plus direct `process.env` reads under `apps/` and `packages/`.
- CI/CD: `.github/workflows/ci.yml`, `deploy-staging.yml`, and `deploy-production.yml`.
- Images: `Dockerfile`, `apps/backend/Dockerfile`, `apps/web/Dockerfile`,
  `apps/ai-service/Dockerfile`, and `docker/nginx/Dockerfile`.
- Runtime definitions: `docker-compose.yml`, `docker-compose.staging.yml`,
  `docker-compose.production.yml`, and `docker-compose.load-test.yml`.
- Edge/browser policy: `docker/nginx/staging-edge.conf` and `apps/web/next.config.ts`.

## Findings

| ID | Severity | Area | Evidence | Issue | Recommended fix |
| --- | --- | --- | --- | --- | --- |
| QL-INFRA-001 | High (conditional) | 12 | `docker-compose.staging.yml:73-76`; `docker-compose.production.yml:68-71`; `apps/backend/src/bootstrap.ts:261-265` | Staging and production publish the backend on every host interface while Nest trusts every forwarding proxy. If the host firewall/security group permits direct access, a caller can bypass edge policy and supply spoofed forwarding headers, including the IP input used by rate limits. | Remove the backend host publication and route through the edge on an internal network, or bind only to a deliberately private/loopback interface. Configure Express with the exact trusted proxy hop/CIDR and verify host firewall/security-group reachability before release. |
| QL-INFRA-002 | Medium | 12 | `apps/web/next.config.ts:16-85`; `docker/nginx/staging-edge.conf:18-50` | Neither Next nor the checked-in edge adds CSP, HSTS, anti-framing, MIME-sniffing, referrer, or permissions headers. The edge also has no request-body bound or request/connection limiting. | Add centrally tested application headers (including CSP `frame-ancestors`, HSTS for production HTTPS, `nosniff`, referrer and permissions policies) and explicit Nginx body, request, and connection limits. |
| QL-INFRA-003 | Medium | 12 | `apps/ai-service/Dockerfile:2-14`; `docker/nginx/Dockerfile:1-10` | The AI and edge images do not select a non-root runtime user, increasing impact if either process is compromised. | Create/use dedicated unprivileged users, copy files with appropriate ownership, and run Nginx on an unprivileged port/image. |
| QL-INFRA-004 | Medium | 12 | `docker-compose.staging.yml:23,46,71`; `docker-compose.production.yml:21,44,66`; `docker-compose.load-test.yml:23,42` | Deployment definitions accept mutable `latest` fallbacks and mutable third-party image tags, weakening reproducibility and supply-chain rollback evidence. | Require immutable application SHA tags and pin third-party images by digest in release environments. |
| QL-INFRA-005 | Medium | 12 | `.github/workflows/ci.yml:73-129,139-164,231-236` | The test job grants `pull-requests: write` while installing dependencies and executing checked-out PR code; the permission is only needed by later coverage-reporting steps. | Run untrusted build/test code in a read-only job and publish results from a separate least-privilege job/workflow that does not execute PR code. |
| QL-INFRA-006 | Medium | 12 | `.github/workflows/ci.yml:30,35,40,49,82,87,92,101,142,151,160,233,282,289,315,321,332,415`; `.github/workflows/deploy-staging.yml:31`; `.github/workflows/deploy-production.yml:31` | Third-party Actions are pinned to movable version tags rather than immutable commit SHAs. | Pin every Action to a reviewed full commit SHA and retain the human-readable release tag in a comment; automate reviewed updates. |
| QL-SECRET-001 | Medium | 6 | `apps/backend/src/config/env.config.ts:451-452`; `apps/web/env.ts:90-93`; `packages/auth/src/config.ts:38-39` | All environment validation is skipped whenever `CI` is set, including actual CI builds. This contradicts the web schema's build-time assurance and allows missing or malformed release configuration to pass CI. | Skip validation only for tasks proven not to load application configuration (for example lint), and add an explicit production-config validation step using non-secret placeholders or schema-only validation. |
| QL-SECRET-002 | Medium | 6 | `apps/backend/src/config/env.config.ts:48-60`; `packages/auth/src/config.ts:20-39` | Authentication and storage secrets are validated only as arbitrary strings; empty or trivially weak values satisfy the schema. | Add production-aware minimum length/entropy checks (at least 32 random bytes for `BETTER_AUTH_SECRET`) and paired-field refinements for optional credential sets. |
| QL-INFRA-007 | Low | 12 | All four Compose files; `docker-compose.staging.yml:18-155`; `docker-compose.production.yml:16-127` | Release containers have no explicit `read_only`, `cap_drop`, or `no-new-privileges` policy, and staging/production use one implicit default network. | Add compatible read-only filesystems/tmpfs, drop capabilities, enable `no-new-privileges`, and separate edge and internal networks. |
| QL-DOC-002 | Info | 12 | `.github/workflows/deploy-staging.yml:3-11`; `.github/workflows/deploy-production.yml:3-11` | No checked-in workflow implements the G2-referenced `AUTO_PROMOTE_STAGING_TO_PRODUCTION` / `PROMOTION_GITHUB_TOKEN` mechanism; staging and production deploy independently on branch pushes. | Reconcile the G2 documentation with the intended release process. If automation is added, use a narrowly scoped GitHub App/token and protected production environment approval. |

No Critical finding was identified. `QL-INFRA-001` is High only when the published backend host
port is reachable from an untrusted network. If platform evidence proves the port is restricted
to the intended ALB/edge proxy, retain it as a Medium defence-in-depth finding and record that
evidence. In either case, it chains with SEC-4's spoofable-client-IP finding.

## Evidence and analysis

### Area 6 — secrets and environment configuration

No checked-in live `.env` file was found in the tracked-file review; the tracked environment
files are examples. The sample database URLs use local placeholder accounts
(`packages/db/.env.example:5-8`), while the load-test credentials are explicitly local,
disposable, loopback-scoped values (`.env.load-test.example:1-25`). The backend example uses
blank or clearly labelled example values for provider credentials; no private-key body, AWS
access-key-shaped value, or live provider token was identified.

The browser-exposed variables are declared together at `apps/web/env.ts:39-60`. They contain
public URLs, feature/UI flags, GPS tolerance, and a Google Maps browser key. No server credential
is declared with `NEXT_PUBLIC_`. The Maps key is intentionally public but must be HTTP-referrer
and API restricted as its inline comment requires (`apps/web/env.ts:40-41`). The web Dockerfile
build arguments are limited to public configuration and a server-only backend origin
(`apps/web/Dockerfile:24-41`); no secret is accepted as a Docker build argument.

Backend validation is broad and fail-fast at module import (`apps/backend/src/config/env.config.ts:9-450`),
but `CI` disables it wholesale (`:451-452`). The same bypass exists for the web and shared auth
schemas. Several implementation paths also read validated names directly—for example Redis at
`apps/backend/src/common/redis/redis.service.ts:13-24` and the DocOnChain document password at
`apps/backend/src/utils/generate-doconchain-document-password.ts:9-14`. These reads do not by
themselves expose secrets, but they make schema enforcement dependent on some other module
having loaded first; new code should consume the validated `env` object or a typed provider.

The deploy workflows pass SSH credentials only through GitHub secret expressions and execute
fixed remote script paths (`deploy-staging.yml:30-40`; `deploy-production.yml:30-40`). The scripts
themselves (`/root/deploy-staging.sh` and `/root/deploy-prod.sh`) and their handling of runtime
secrets are not in the repository, so secret-at-rest permissions, redaction, rotation, rollback,
and command construction remain external residual risks.

### Area 12 — CI, containers, Compose, Nginx, and headers

The CI trigger is `pull_request`, not `pull_request_target` (`.github/workflows/ci.yml:3-15`), and
no PR title or head-branch value is interpolated into a shell command. The base SHA interpolated
at `ci.yml:111-125` is platform-generated. The remaining concern is job-wide write permission
during dependency installation and test execution, not event-trigger privilege escalation.

The root, backend, and web runtime stages select non-root users (`Dockerfile:29-43`,
`apps/backend/Dockerfile:35-39`, `apps/web/Dockerfile:54-58`). The Python AI image and checked-in
Nginx image do not. The broad Docker build context is partially protected by `.dockerignore`,
which excludes environment files; production images should nevertheless avoid mutable bases and
application tags.

Local Redis is loopback-bound (`docker-compose.yml:17-30`). The disposable Postgres and MinIO
ports are also loopback-bound, and the load-test network is internal
(`docker-compose.load-test.yml:4-20,22-39,56-58`). In contrast, release backend ports are bound to
`0.0.0.0`, alongside a separately published edge. This creates an edge-bypass path whenever the
host network admits it. The edge appends forwarded client headers
(`docker/nginx/staging-edge.conf:28-31,40-43`) while Nest trusts all proxies, so the allowed
network path and trusted-hop count must be made congruent.

Nginx's Socket.IO location keeps idle connections for 86,400 seconds without a connection limit
(`docker/nginx/staging-edge.conf:23-35`). A bounded timeout compatible with Socket.IO heartbeats
and an edge connection policy should replace the one-day retention. TLS terminates outside the
container according to the Compose comments (`docker-compose.production.yml:2-6`); certificate
and cipher policy therefore require external verification, but HSTS and the remaining browser
headers can still be emitted by the application/edge on externally HTTPS responses.

## Detailed remediation for the High finding

### QL-INFRA-001 — remove the direct backend path and constrain proxy trust

1. Remove the staging and production backend `ports` mappings unless the ALB architecture
   strictly requires them. Keep `expose` on an internal Docker network and route public HTTP and
   Socket.IO traffic through the edge.
2. If host publication is required, bind it to the exact private interface and restrict the host
   firewall/security group to the ALB/edge source. Do not rely on the Compose binding alone.
3. Replace `trust proxy: true` with the exact proxy hop count or trusted proxy CIDRs appropriate
   to each environment. Reject/overwrite inbound forwarding headers at the first trusted edge.
4. Verify from an external network that the backend host port is unreachable, then verify through
   the supported edge that `req.ip` cannot be changed by adding arbitrary `X-Forwarded-For`
   values. Record the security-group/firewall rule and test evidence for release sign-off.
5. Re-test all IP-based controls from SEC-4 after the topology change.

## G2 Criterion-4 mapping

| SEC-6 finding | G2 verification topic | Sign-off implication |
| --- | --- | --- |
| QL-INFRA-001 | API security posture and release-blocking findings | Blocks sign-off until direct reachability is disproved or remediated and proxy/IP behavior is verified. |
| QL-INFRA-002, QL-INFRA-003, QL-INFRA-004, QL-INFRA-007 | Infrastructure/container and transport hardening | Track as pre-production hardening; none independently meets the plan's release-blocking rubric. |
| QL-INFRA-005, QL-INFRA-006 | CI/CD and supply-chain controls | Require least-privilege and immutable-reference remediation planning. |
| QL-SECRET-001, QL-SECRET-002 | Secrets handling and environment validation | Confirm production schemas reject missing/weak secrets before deployment approval. |
| QL-DOC-002 | Release/cutover control evidence | The checklist cannot claim automated promotion until documentation and implementation agree. |

## Positive assurance

**Area 6.** All required env examples and source-level environment reads were inspected. No
tracked live `.env`, credential-shaped AWS key, embedded private key, or live provider secret was
identified. Test/load-test credentials are explicitly disposable and locally scoped. No sensitive
server value is exposed through a `NEXT_PUBLIC_` declaration, and Docker build arguments contain
only public web configuration plus the non-secret internal backend origin. GitHub deploy inputs
use secret contexts rather than literal credentials.

**Area 12.** All five Dockerfiles, four Compose files, three workflows, the edge Nginx file, and
the Next configuration were inspected. The root, backend, and web production stages run as
non-root users. Backend health checks exist in the image and all relevant Compose profiles;
release services have restart policies and resource limits. Local Redis and load-test data
services bind only to loopback, and the load-test network is internal. CI does not use
`pull_request_target`, and no PR-title or branch-name shell injection path was found. The
remaining cloud firewall, TLS termination, GitHub Environment protection, remote deployment
scripts, and secret-store controls are explicitly external residual risks requiring platform
evidence.
