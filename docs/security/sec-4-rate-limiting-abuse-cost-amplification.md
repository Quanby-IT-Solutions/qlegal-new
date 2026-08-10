# SEC-4 — Rate limiting, abuse prevention, and cost amplification audit

Date: 2026-08-10  
Method: static source inspection only; no live traffic or load testing was performed.  
Scope: Area 3 (P3), using the complete SEC-1 inventory: 320 active oRPC procedures, 42 direct HTTP/webhook routes, the Better Auth middleware family, and seven inbound WebSocket events. The disabled Contract Copilot module is noted but excluded from reachable-route totals.

## Executive result

Rate limiting is not a default control. Explicit application limits cover multipart uploads, public verification, Contract AI, and registry bulk Supreme Court sync. The remaining route surface—including authentication, payment creation, anonymous directory search and ticket submission, WebSocket messages, PDF rendering, KYC starts, LiveKit egress starts, and most email-triggering mutations—has no general limiter.

Three SEC-4 findings are confirmed: QL-RATE-001 (High), QL-RATE-002 (High), and QL-DOC-001 (Info). Release gate G2 Criterion 4 is not satisfied until both High findings are remediated or formally accepted with compensating edge controls and evidence.

## Scope and method

The review reconciled the SEC-1 route/event inventory with every production use of `SlidingWindowRateLimitService`, all rate-limit environment variables, client-IP derivation and Express proxy configuration. It then traced priority and cost-bearing handlers far enough to determine whether a limiter executes before costly or abuse-sensitive work. Authentication-provider defaults or undocumented ALB/WAF rules were not credited as controls. Provider webhook signature verification is authentication, not traffic shaping.

Coverage labels: **Yes** means an explicit application limiter executes; **Partial** means a business cooldown or narrow sub-operation limits one abuse mode; **No** means no application limiter was found. All line references are repository-relative and exact for this revision.

## Endpoint/event rate-limit coverage (shared gap-matrix rate-limit column)

| SEC-1 surface / endpoint class | Count or examples | Current coverage | Key / current limit | Gap and disposition |
| --- | ---: | --- | --- | --- |
| Better Auth `/api/v1/auth/*` | Runtime-generated login, sign-up, reset and OAuth routes | No explicit app limit | None in `packages/auth/src/config.ts:256-291` | High-priority credential and account-creation surface is unbounded. |
| Email verification and MFA OTP | 8 oRPC/direct HTTP operations | Partial | Database resend time (`apps/backend/src/modules/v1/email-verification/email-verification.service.ts:61-79`; `email-mfa.service.ts:130-158`) | Five-minute resend cooldown reduces email spam, but verify attempts have no attempt counter or IP/user limit. |
| Anonymous directory/search | `appointment.searchDirectory`, public lists | No | None; anonymous declaration begins at `apps/backend/src/modules/v1/appointments/appointments.controller.ts:50` | Enumeration and database amplification remain unbounded. |
| Anonymous ticket submission | `ticket.submit` | No | None (`apps/backend/src/modules/v1/tickets/tickets.controller.ts:28`) | Can be used for database/support-queue spam. |
| Payment-intent/payment creation | `payment.create` plus appointment, hearing, ENB, CTC and wallet payment creators | No | None; primary handler at `apps/backend/src/modules/v1/payments/payments.controller.ts:33` | Provider calls and duplicate intents can be amplified. Idempotency is not a rate limit. |
| Booking creation and quote/payment mutations | Appointment create/payment paths | No | None (`apps/backend/src/modules/v1/appointments/appointments.controller.ts:244-334`) | Database, payment and email work is unbounded. |
| Multipart file uploads | 8 active upload routes | Yes | Authenticated user; default 60/window, one hour (`apps/backend/src/modules/v1/files/files.controller.ts:56-77`; `meeting-documents.controller.ts:120-140`; env at `apps/backend/src/config/env.config.ts:362-369`) | Shared limiter can fail open under QL-RATE-001; byte-volume quota is still absent. |
| Public document/commission verification | 4 routes | Yes | IP; default 20/minute (`apps/backend/src/modules/v1/verify/verify.http.controller.ts:77-80`; `verify-enp-commission.http.controller.ts:38-41`; env at `apps/backend/src/config/env.config.ts:342`) | IP key is bypassable under QL-RATE-002. |
| Contract AI | 4 procedures | Yes | Authenticated user; default 60/hour (`apps/backend/src/modules/v1/contract-ai/contract-ai-rate-limit.service.ts:8-15`; calls at `contract-ai.service.ts:66-70,116,271,325`) | Covers calls, but not token/input-size budget; fail-open applies. |
| Registry bulk SC sync | One procedure | Yes | ENP/user; default 60/hour (`apps/backend/src/modules/v1/registry/registry.controller.ts:208-211`; env at `apps/backend/src/config/env.config.ts:345-352`) | Limit is generous for an external bulk operation and fails open. |
| PDF/DOCX rendering and document conversion/download generation | Legal-template render and notarized bundle/PDF routes | No | None; conversion at `apps/backend/src/modules/v1/legal-templates/legal-templates.service.ts:1053-1060` | CPU/memory/external conversion amplification is unbounded. |
| KYC/liveness/location external calls | Onboarding start and session verification paths | No | None; entry at `apps/backend/src/modules/v1/onboarding/onboarding.controller.ts:37-44` | Provider cost and retry storms are not bounded. |
| LiveKit token/recording/egress operations | Session join/recording procedures | No | None; recording entry at `apps/backend/src/modules/v1/sessions/sessions.controller.ts:183-185` | Authorized users can repeatedly trigger paid media operations. |
| Email-triggering business mutations | Invites, quotes, chat/session and document delivery | Partial | OTP resend cooldown only; no shared email recipient/sender budget | Authenticated accounts can become spam relays; one example sends on caller input at `apps/backend/src/modules/v1/sessions/sessions.service.ts:451-460`. |
| Other active oRPC procedures | Remainder of 320 | No general limit | None | Ordinary reads/mutations should receive a baseline global/user limit, with stricter overrides above. |
| Direct HTTP and signed webhooks | Remainder of 42 | No general limit | Provider signature/guards only | Add edge body/connection limits and endpoint budgets; keep webhook idempotency. |
| WebSocket `/events` | 7 inbound events plus connections | No | Authentication/room checks only; handlers at `apps/backend/src/modules/v1/events/events.gateway.ts:111-130,137-286` | No connection, per-socket, per-user, or per-event message budget. |

Only the explicitly listed uses exist in active source (`SlidingWindowRateLimitService` is defined at `apps/backend/src/common/rate-limit/sliding-window-rate-limit.service.ts:33-40`). This accounts for the entire SEC-1 inventory by assigning every surface either to an explicit limiter row or to the applicable unbounded remainder row.

## Recommended limits by endpoint class

Apply limits in a shared Redis-backed guard/interceptor and at the trusted edge. Return HTTP 429 with `Retry-After` and standard rate-limit headers; for WebSockets emit a bounded error then disconnect repeat violators. Values are starting points to validate against production telemetry.

| Class | Concrete starting limit | Keying strategy |
| --- | --- | --- |
| Login/password reset | 5 attempts/15 min/account and 20/15 min/source; progressive delay after 3 failures | HMAC-normalized account identifier **and** trusted-edge source IP; require both budgets to pass |
| Sign-up/OAuth initiation | 5/hour/source and 3/day/email/account | Trusted-edge IP plus normalized identifier/device cookie |
| OTP request/resend | 1/min, 5/hour, 10/day/user; 20/day/source | User/session **and** trusted-edge IP; retain DB cooldown |
| OTP verify | 5/OTP and 10/15 min/user/session; 30/15 min/source | User + session + OTP record, plus trusted-edge IP; invalidate OTP at threshold |
| Anonymous directory search | 30/min and 300/hour/source; cap page size/complexity | Trusted-edge IP plus anonymous device token; cache common searches |
| Anonymous ticket submit | 3/hour and 10/day/source; 3/day/email | Trusted-edge IP plus normalized email; CAPTCHA after first submission |
| Authenticated baseline API | 120/min/user and 300/min/source | User and trusted-edge IP, with endpoint overrides |
| Booking creation | 10/hour/user and 20/hour/source | User and trusted-edge IP; idempotency key per booking request |
| Payment creation | 5/10 min and 20/day/user; 20/10 min/source | User + payment subject/merchant plus trusted-edge IP; mandatory idempotency key |
| Uploads | 20/hour/user, 60/hour/source, 100 MiB/hour/user; existing per-file size caps | User plus trusted-edge IP, with byte and object-count quotas |
| Public verification | 10/min/source and 100/day/source; 20/day/access key | Trusted-edge IP plus hashed access key/document identifier |
| Contract AI | 10/min, 60/hour/user; daily token/cost ceiling per user and tenant | User + tenant; reserve/refund token budget atomically |
| PDF/document rendering | 5/min and 30/hour/user; concurrency 2/user | User + tenant; queue jobs and cap input/output size |
| KYC/liveness/location | 3/hour/user/workflow and 10/day/source | User + workflow/appointment and trusted-edge IP; idempotency key |
| LiveKit token/egress/recording | Tokens 10/min/user; recording start 3/hour/room and 10/day/user | User + appointment/room; enforce one active egress per room |
| Email business actions | 5/hour/actor, 3/hour/recipient, 50/day/tenant | Actor + normalized recipient + tenant; suppress duplicates |
| Webhooks | 60/min/provider/source and 10/min/event object | Verified provider identity + trusted-edge IP + event/object ID; queue after signature verification |
| WebSocket | 5 connections/min/user/source; 30 messages/10 s/socket, 120/min/user; typing 5/s | User + trusted-edge IP + socket/event; cap joined rooms and payload bytes |

Until QL-RATE-002 is fixed, raw `X-Forwarded-For` and `getClientIp` values must not be used as a security boundary. Prefer authenticated user/tenant/resource keys; anonymous IP controls must be enforced at an edge that overwrites forwarding headers.

## Findings (Area 3 / SEC-4 only)

| ID | Severity | Evidence | Finding | Impact | Remediation |
| --- | --- | --- | --- | --- | --- |
| QL-RATE-001 | High | `apps/backend/src/common/rate-limit/sliding-window-rate-limit.service.ts:41-58` | Any non-policy Redis error silently falls back to a per-process map. A one-shot `redisUnavailableLogged` latch at lines 48-55 suppresses every later warning and is never reset. | During Redis outage or attack, effective capacity multiplies by replica count and resets on restart; operators may see only one warning while expensive endpoints remain degraded. | Fail closed for cost/auth-sensitive classes; optionally use a separately configured conservative emergency budget for low-risk availability. Emit a metric/log on every state transition, reset the latch after recovery, alert on fallback, add Redis health/readiness, and test multi-replica outage/recovery behavior. |
| QL-RATE-002 | High | `apps/backend/src/bootstrap.ts:261-265`; `apps/backend/src/common/http/client-ip.ts:3-12`; IP-key uses at `apps/backend/src/modules/v1/verify/verify.http.controller.ts:77-80` | Express trusts every proxy and `getClientIp` independently takes the first caller-supplied `X-Forwarded-For` value. | A directly reachable client—or a forwarding chain that does not overwrite XFF—can rotate/spoof IP keys, bypass public limits, poison audit IPs, and evade IP-based abuse detection. | Set `trust proxy` to the exact hop count or approved proxy CIDRs; remove manual XFF parsing and use Express `req.ip` only after trust is constrained. At ALB/CDN/WAF, overwrite forwarding headers and block direct task access. Add integration tests for direct, one-proxy, multi-hop, malformed, IPv4 and IPv6 cases. Use dual keys for sensitive endpoints. |
| QL-DOC-001 | Info | `apps/backend/docs/g1-hardening-runbook.md:11`; Redis implementation at `apps/backend/src/common/rate-limit/sliding-window-rate-limit.service.ts:28-58` | The runbook says sliding-window counters are in-memory per instance, but Redis is used when configured. | Operators may misunderstand normal and degraded behavior or omit Redis alerting. | Document Redis-backed normal operation, in-process fallback semantics, failure policy, required `REDIS_URL`, dashboards, alert thresholds, and a safe outage procedure. |

## Detailed High-severity remediation

### QL-RATE-001

1. Classify policies as `failClosed`, `emergencyLocal`, or `edgeGuaranteed`. Login/OTP verification, payment creation, AI, PDF conversion, KYC, egress, email, and anonymous submissions must not silently fail open.
2. Make Redis failure an explicit limiter result. For fail-closed policies return 503/429 without starting paid work. If an emergency local budget is permitted, make it much stricter and expose the degraded response/header.
3. Track `healthy → degraded → recovered` transitions with counters and alerts. Do not use a permanent warning latch; log recovery and permit later outage warnings.
4. Require Redis health in production readiness where application limiting is the primary control. Document an edge/WAF fallback that remains shared across replicas.
5. Test Redis timeout, command failure, recovery, concurrent replicas, TTL/window correctness, policy 429 propagation and `Retry-After`.

### QL-RATE-002

1. Confirm the production request chain and whether the ALB is the sole backend peer. Configure a numeric hop count or CIDR/subnet trust function, never unconditional `true`.
2. Delete first-element XFF parsing. Consume the framework-resolved IP after the trust policy, normalize IPv4-mapped IPv6, and treat an unresolvable address as a restricted anonymous bucket rather than freely reusable `unknown` state.
3. Ensure the public edge removes client forwarding headers and writes its own canonical value; security groups must prevent direct backend access.
4. Use multiple independent keys: authenticated user/tenant/resource plus trusted source. The attacker must satisfy every relevant budget.
5. Add end-to-end proxy-chain tests and operational logging that records both trusted peer and resolved client without logging secrets.

## G2 Criterion-4 mapping

G2 Criterion 4 requires release-blocking security controls for abuse/cost amplification to be effective under production topology and their remaining risk to be evidenced.

| Finding | Criterion-4 status | Evidence required to close |
| --- | --- | --- |
| QL-RATE-001 | **Fail / release-blocking** | Shared limiter does not silently fail open; outage/recovery and multi-replica tests; metrics/alerts and runbook; edge compensating control if applicable. |
| QL-RATE-002 | **Fail / release-blocking** | Bounded proxy trust, canonical IP derivation, direct-access prevention, and proxy-chain integration tests; priority endpoints use dual keys. |
| QL-DOC-001 | Documentation follow-up | Correct runbook reviewed against env schema and deployed topology. |

## Environment-knob reconciliation

The runbook names five G1 knobs/classes. Four limiter classes are validated in `env.config.ts`: Contract AI (`apps/backend/src/config/env.config.ts:313-321`), verification (`:342`), registry bulk sync (`:345-352`), and uploads (`:362-369`). Payment intent maximum age (`:371-378`) is a cleanup scheduler, not a request rate limit. Contract Copilot knobs (`:333-340`) exist, but its module is disabled and therefore do not protect an active surface. The runbook's line-11 in-memory-only statement is QL-DOC-001.

## Positive assurance for Area 3

The application does contain a reusable sliding-window abstraction with an atomic Redis script and bounded environment schemas. Active upload routes consistently consume a user-keyed quota; both public verification controllers consume the configured IP quota; all four active Contract AI operations call the user-keyed limiter before remote/fixture work; and registry bulk sync is user/ENP-keyed. OTP generation uses a cryptographic RNG and database resend timestamps, limiting repeat sends for an active record. WebSocket connections authenticate and sensitive room joins perform membership checks. These are meaningful controls, but they do not offset the two High topology/failure-mode findings or the broad uncovered priority surface.

## Audit conclusion

SEC-4 is complete as a static audit. Area 3 does not pass G2 Criterion 4 in the reviewed revision. Remediate QL-RATE-001 and QL-RATE-002 first, then add shared baseline and priority cost/auth/WebSocket policies using trusted, dual-key identities. Validate the proposed starting limits with staging load tests and production telemetry before final enforcement.
