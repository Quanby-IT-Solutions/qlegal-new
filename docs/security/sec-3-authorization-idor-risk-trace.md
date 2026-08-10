# SEC-3 — Authorization and IDOR risk trace

Date: 2026-08-10  
Method: read-only static source review  
Scope: Area 2 authorization and IDOR, using the validated SEC-1 inventory as the route denominator.

## Executive result

The pass found one Critical authorization defect and two defense-in-depth weaknesses. An authenticated platform `admin` can call `updateUserRole` and assign `super_admin`; the same class-level `admin, super_admin` policy also permits ordinary admins to grant compliance access and invoke several platform-wide identity, certificate, user-lifecycle, payment, and organization mutations. This is a direct privilege-escalation path and is release-blocking.

No cross-tenant read of a notarized document, government ID, or KYC selfie was confirmed. The reviewed user-facing file and notarized-document paths authorize the requested object before producing a URL or stream. WebSocket room joins and recording notices also bind the authenticated socket user to database-backed membership. These conclusions are static: no multi-principal runtime IDOR tests were executed, and internal service methods that intentionally accept a bare file ID remain safe only while every caller performs its preceding authorization query.

## Scope, method, and coverage

For every SEC-1 inventory entry, the controller/gateway and contract were inspected. A **full trace** was applied when client input contains a resource ID, the operation reads or mutates documents, PII, money, tickets, video/chat, credentials or administrative state, grants access/roles, or invokes a cost-bearing provider. The trace followed the handler into the service and through its Drizzle predicate or external dereference. A **handler-level** classification was used only where there is no sensitive identifier, sensitive read/mutation, or cost trigger.

Coverage accounting:

| Surface | SEC-1 entries | Full trace | Handler-level | Reconciled |
| --- | ---: | ---: | ---: | ---: |
| Active oRPC procedures | 320 | 303 | 17 | 320 |
| Direct Nest HTTP/webhook routes | 42 | 36 | 6 | 42 |
| WebSocket inbound events | 7 | 4 | 3 | 7 |
| **Total** | **369** | **343** | **26** | **369** |

The 17 handler-level oRPC procedures are `appointment.searchDirectory`, `appointment.listMeetingPaymentBrands`, `authProfile.me`, `certExam.listExams`, `emailMfa.status`, `emailMfa.getPreference`, `emailVerification.status`, `enbAccess.listPaymentBrands`, `enpDocumentTypes.listForEnp`, `example.todo.list`, `integration.progress`, `legalTemplates.listForms`, `maintenance.listForUser`, `maintenance.getStatus`, `messages.getFilterTerms`, `signed.listCtcPaymentBrands`, and `tokens.listPaymentBrands`. They return self/static/reference/status data without a foreign resource dereference. The six handler-level HTTP routes are metrics, the three health routes, email-verification status, and the public ENP-commission reference list. The three handler-level WebSocket events are `ping`, `leave-session`, and `leave-dm`; leaving only removes the caller's socket from a room. All remaining inventory entries received full traces. The Better Auth wildcard family is owned by SEC-2 and is not part of SEC-1's 369-entry Area-2 denominator.

Static inspection cannot prove deployment-time flags, database row-level security, or every provider response. In particular, `CERT_EXAM_DEV_ASSIST` and multi-tenant behavior must be exercised in pre-production. This limitation does not weaken the confirmed privilege escalation, whose controller and mutation path are explicit.

## Risk-triggered trace results

The full traces were grouped by shared authorization invariant; every route in a module is included in its SEC-1 module count.

| Module/surface | Verified invariant and representative controller → service → dereference evidence | Result |
| --- | --- | --- |
| admin (35) | Class policy admits `admin` and `super_admin` (`admin.controller.ts:16-17`). Only a subset has `@Roles("super_admin")` (`:40,48,56,199`). `updateUserRole` forwards an arbitrary target/role (`:66-73`) and persists `platformRole`, including `super_admin` (`admin.service.ts:323-338`). | **Gap: QL-AUTHZ-001** |
| auth-profile (11 full, 1 handler) | `bootstrapRole` derives the subject solely from the authenticated session (`auth-profile.controller.ts:47-63`) and creates only client/ENP profiles for that same user (`auth-profile.service.ts:284-353`); it cannot set a platform admin role. | Clean |
| appointments (40 full, 2 handler) | Resource methods pass session/Qlegal identity; participation checks bind appointment client/ENP or guest (`appointments/lib/meeting-participation.ts:19-31`). Attachment ownership and tenant predicates include appointment, file, owner/sub-org (`appointments.service.ts:5230-5248,5630-5669`). Payment intents are rebound to appointment/purpose (`:4028-4032,4081-4085`). | Clean; resolver drift noted below |
| commission hearings (20) | Controller passes Qlegal identity (`commission-hearings.controller.ts:43-55`); service authorization uses applicant, hearing administrator/reviewer and opposition membership before join token/chat/recording/payment mutations. | Clean; resolver drift noted below |
| ENP commission applications (8) | Review actions pass Qlegal context (`enp-commission-applications.controller.ts:74-118`); applicant access or reviewer role is checked, and `sub_org_admin` is restricted to `row.subOrgId` (`enp-commission-applications.service.ts:509-523`). | Clean |
| compliance audit (11 + 3 HTTP) | All controllers use `QlegalSessionGuard` plus `ComplianceAccessGuard` (`compliance-audit.controller.ts:27`, `compliance-document-notarized.controller.ts:24`, `compliance-av-recording.controller.ts:23`). The guard permits platform admins or an explicit grant (`shared/guards/compliance-access.guard.ts:9-18`). Data is intentionally platform-wide after the grant (`compliance-audit.service.ts:198-220`). | Policy gap is the grant mutation in QL-AUTHZ-001; no separate IDOR |
| files (8 HTTP) and notarized document controllers | User download/delete calls are protected by `FileObjectTenancyGuard` or service ownership (`files.controller.ts:240,264`; `files.service.ts:509-562,569-625`). Presigned URLs/streams are created only after those predicates. Bare-ID helpers (`files.service.ts:595-609,628-637,749-763`) are internal and callers first authorize the parent record, e.g. owned legal-template form/upload (`legal-templates.service.ts:506-520,976-988`). | Clean at reachable handlers; defense-in-depth D2 |
| cert exam (6 full, 1 handler) | Attempt operations pass authenticated `userId`; queries bind attempts to that user, and `devPerfectExam` is environment gated (`cert-exam.controller.ts:39-71`; `cert-exam.service.ts:774-823`). | Defense-in-depth D3 |
| events WebSocket (4 full, 3 handler) | `join-session` checks socket identity and DB room membership before join (`events.gateway.ts:142-166`); recording notice repeats participant lookup before broadcast (`:201-246`); `join-dm` checks conversation membership. Room membership joins session room to appointment and matches client/ENP/guest (`:390-426`). | Clean |
| money/documents: payments, wallet, tokens, signed, enb-access, quicksign, registry, verify, legal templates, document review | Services consistently take authenticated user/Qlegal context and bind requester/owner/sub-org/appointment/request before payment status, access grant, notarized content, template data, or provider call. Example: ENB granted views bind `requesterUserId` and request (`enb-access.service.ts:55-76`); file delivery is downstream of ownership checks above. | Clean |
| PII/session/chat: onboarding, messages, sessions, sub-orgs, tickets | Self/user membership or tenant predicates are applied before profile, KYC, session, chat, sub-org, and ticket dereferences. Session guest membership is explicitly included; DM files require conversation participant identity (`files.service.ts:542-558`). | Clean |
| Remaining active modules: content-filter, contract-ai, email MFA/verification, enp-document-types, examples, integration, livekit-usage, maintenance | Administrative modules have explicit role guards; self operations derive the subject from session; resource operations bind owner/admin context before DB/provider access. | Clean |

## Condensed gap matrix

Rate-limit status is included as requested but is not adjudicated here; `SEC-4` means that pass owns adequacy.

| Surface | Endpoint/event | Authn | Role check | Ownership scoping | Rate limit |
| --- | --- | --- | --- | --- | --- |
| oRPC admin | `updateUserRole` | Global Better Auth + Qlegal guard | **Gap:** class admits `admin`; no super-admin override | Target is intentionally arbitrary admin subject | SEC-4 |
| oRPC admin | `setComplianceAccess` | Global Better Auth + Qlegal guard | **Gap:** class admits `admin`; no super-admin override | Target is intentionally arbitrary user | SEC-4 |
| oRPC admin | `softDeleteUser`, `restoreUser`, identity/certificate/commission/payment/sub-org mutations lacking an override | Global Better Auth + Qlegal guard | **Gap:** only class-level `admin, super_admin` | Platform-wide by design | SEC-4 |
| oRPC cert exam | `devPerfectExam` | Authenticated | Any authenticated user when production flag is enabled | Self-only | SEC-4 |

Per-module verified-clean route counts (gap rows excluded) are: admin 22/35; appointments 42/42; auth-profile 12/12; cert-exam 6/7; commission-hearings 20/20; compliance-audit 14/14; content-filter 5/5; contract-ai 4/4; document-review-requests 13/13; email-MFA 6/6; email-verification 6/6; enb-access 9/9; ENP-commission-applications 8/8; ENP-document-types 5/5; examples 5/5; integration 8/8; legal-templates 14/14; livekit-usage 4/4; maintenance 7/7; messages 9/9; onboarding 8/8; payments 6/6; quicksign 17/17; registry 16/16; sessions 35/35; signed 6/6; sub-orgs 4/4; tickets 3/3; tokens 6/6; wallet 8/8; files 8/8; verify 4/4; health 3/3; common controllers 3/3; events 7/7. Counts include the direct routes attributed to their module. “Clean” means no confirmed Area-2 defect, not that SEC-4 rate limiting is adequate.

## Authentication-resolution divergence

| Copy/variant | Resolution behavior | Divergence/risk |
| --- | --- | --- |
| wallet | `context.qlegal` → request context → Better Auth user; checks ID mismatch; fallback role `none` (`wallet.controller.ts:13-41`) | Same core algorithm |
| tokens | Same (`tokens.controller.ts:13-41`) | Same core algorithm |
| signed | Adds `readQlegal`; otherwise same (`signed.controller.ts:13-47`) | Cosmetic divergence |
| enb-access | Same core algorithm (`enb-access.controller.ts:14-42`) | Same core algorithm |
| quicksign | Adds `readQlegal` and commentary; otherwise same (`quicksign.controller.ts:14-51`) | Cosmetic divergence |
| appointments | Reads only oRPC context, then uses `session.user!.id` in fallback (`appointments.controller.ts:12-40`) | Can throw if hydration and decorator state diverge; does not explicitly fail closed |
| commission hearings | Context → request → session, mismatch check, role-none fallback (`commission-hearings.controller.ts:12-47`) | Equivalent to five copies |
| ENP commission applications | Context → request → session, mismatch check, role-none fallback (`enp-commission-applications.controller.ts:12-50`) | Equivalent to five copies |

This is one systemic defense-in-depth issue, not eight separate vulnerabilities: eight local resolvers can drift, while the request already has a canonical awaited `SessionContextService`. Replace them with one injected `requireQlegalSession()` that accepts only the canonical context, verifies the Better Auth subject when present, and fails closed if hydration is absent. Do not synthesize role `none` for authorization-sensitive calls.

## Findings

| ID | Severity | Area | Finding | Exact evidence | Local patch | Architectural recommendation |
| --- | --- | --- | --- | --- | --- | --- |
| QL-AUTHZ-001 | **Critical** | Privilege escalation / admin authorization | An `admin` can promote any user, including self, to `super_admin`. The same insufficient boundary covers compliance-access grants and multiple platform-wide destructive/credential mutations. | `apps/backend/src/modules/v1/admin/admin.controller.ts:16-17,66-84,88-188`; `apps/backend/src/modules/v1/admin/admin.service.ts:323-338,385-397,582-600` | Add method-level `@Roles("super_admin")` to every privilege-grant, identity/certificate, user lifecycle, payment/refund, and organization mutation; prohibit self-role changes; enforce actor authority again in the service transaction and audit old/new values. | Adopt global default-deny authorization with explicit per-procedure capability metadata and explicit public/self opt-out. |
| QL-AUTHZ-002 | Low | Auth-resolution consistency | Eight controller-local auth resolvers duplicate policy; appointments can dereference `session.user!` when canonical hydration is absent, while the others synthesize a least-privileged context. | controller resolver lines listed in divergence table | Replace all copies with one canonical injected resolver that fails closed. | Same default-deny architecture; authorization consumes one immutable principal. |
| QL-AUTHZ-003 | Medium | Certification authorization / unsafe feature flag | If `CERT_EXAM_DEV_ASSIST=true` reaches production, every authenticated user can invoke a perfect-score path and receive the resulting certification state. | `apps/backend/src/modules/v1/cert-exam/cert-exam.controller.ts:66-71`; `apps/backend/src/modules/v1/cert-exam/cert-exam.service.ts:774-823` | Remove the route from production builds, or require `super_admin` plus a non-production environment; refuse startup if the flag is true in production. | Same default-deny architecture; debug capabilities are separately registered and absent in production. |

QL-AUTHZ-001 is confirmed and Critical. QL-AUTHZ-002 is reclassified as Low because canonical middleware is awaited and the observed consequence is fail/error or least privilege, not a demonstrated bypass. QL-AUTHZ-003 is Medium because exploitation requires a dangerous production flag, but its impact is unauthorized certification. No Critical cross-tenant document/PII finding was confirmed.

## Detailed remediation for Critical/High findings

### QL-AUTHZ-001

1. Immediately put `@Roles("super_admin")` on `updateUserRole`, `setComplianceAccess`, `softDeleteUser`, `restoreUser`, identity review, exam-retake/certificate changes, commission overrides/sync, payment/refund mutations, and create/update/delete organization operations. Review every AdminController method without an override; preserve ordinary-admin access only through an explicit written capability decision.
2. In `AdminService.updateUserRole`, load and lock actor and target in one transaction. Require the actor's persisted role to be `super_admin`, reject self-promotion/self-demotion, prevent removal of the last active super-admin, and write an immutable audit event containing old role, new role, actor, target, request correlation ID, and timestamp.
3. Apply the same persisted-actor check to compliance grants and user lifecycle mutations. Controller decorators are an outer control, not the sole authority for reusable service methods.
4. Add negative tests for `admin → super_admin`, admin compliance grant, admin delete/restore, self-role change, stale-session role changes, and direct service invocation. Add positive tests for an authorized super-admin.
5. Revoke suspicious sessions and inspect audit events after deployment because an already-promoted account retains authority until session/context refresh or revocation.

There are no separate High findings. The single architectural recommendation for all findings is a global default-deny authorization layer with explicit capabilities and explicit opt-out for public/self-only routes.

## G2 Criterion-4 mapping

G2 Criterion 4 requires remediation guidance to be actionable and tied to evidence. QL-AUTHZ-001 satisfies the mapping through the exact controller/service path, named method-level and transactional patches, required negative/positive tests, and post-deployment session/audit response. QL-AUTHZ-002 maps to consolidation on the canonical principal plus fail-closed tests. QL-AUTHZ-003 maps to production route removal/startup validation and role/environment tests. Every finding references the single default-deny architectural recommendation while retaining a local patch.

## Positive assurance for Area 2

The audit reconciled all 369 SEC-1 HTTP/oRPC/WebSocket entries and classified each as full trace or handler-level. Confirmed positive controls include default authentication on active Nest/oRPC routes; explicit role/tenancy guards on administrative and file surfaces; session-derived rather than client-supplied user identities; requester/owner/sub-organization predicates on money, document, ticket and PII reads and mutations; authorization before presigned-link or stream creation; scoped ENB grants; applicant/reviewer/sub-organization checks on commission applications; attempt ownership in certification flows; and database-backed session/DM membership checks before WebSocket join or broadcast. The high-value file trace at `files.service.ts:509-625` and WebSocket trace at `events.gateway.ts:142-246,390-426` specifically refute an unqualified ID-only dereference on reachable user handlers. Release approval remains blocked by QL-AUTHZ-001 and should require runtime two-user/two-tenant regression tests for notarized documents, KYC artifacts, file IDs, payment/request IDs, join tokens, and administrative mutations.
