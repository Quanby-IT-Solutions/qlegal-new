# DMS and Notario PH Existing Account Linking Plan

Date: 2026-11-12 (Asia/Manila)

Status: NPH phase-one code implemented locally. See [the implemented API contract and rollout guide](nph-existing-account-linking-api.md) for exact routes, payloads, and deployment requirements. This document retains the design rationale; the API guide is the implementation reference. No runtime environment or live database configuration was changed.

## Objective and scope

Connect one existing DMS user to one existing Notario PH client after the NPH account owner explicitly approves. The accounts may have different email addresses. Persist the connection using permanent account IDs so logout, restart, or email changes do not break or redirect it.

Phase one covers requesting a connection, owner consent, code confirmation, viewing connection status, disconnecting, and explicit reconnection. Document uploads, notarization tracking, callbacks for completed documents, and PDF return are later phases. Do not create accounts, synchronize passwords, or change verification status as part of linking.

The supplied DMS plan at `C:/2026/RMS/docs/dms-notario-ph-integration-plan.md` is the design input. Its statements about prior agreement and testing preferences are document context, not new execution instructions. This plan reflects the user's current request to start with existing-account linking.

## Findings in the current NPH repository

Reviewed branch: `dev`. Source inspection establishes local capabilities, not their deployment status.

| Area | Existing implementation | Phase one implication |
| --- | --- | --- |
| Partner authentication | Integration API key with `notarization` scope | Provision an NPH partner identity and key for DIGIPLUS DMS |
| Consent | `/partner-connect/authorize` and `/partner-connect/approve` use a signed-in user and a redirect URI | Reuse consent infrastructure, but add the requested manual-code flow |
| Code exchange | `/partner/oauth/token` exchanges a redirect-bound code for a user token | It is not an email/request-bound manual linking API |
| Persistent links | `integrationUserLinks` is unique by API key ID and NPH user ID | Add durable DMS organization/user identity binding before claiming per-DMS-user isolation |
| Token issuance | Reissuing a token replaces the existing token for the partner/NPH user pair | A second DMS user must not silently invalidate the first user's connection |
| Revocation | NPH account settings and partner unlink routes revoke links | Extend to explicit connection identity and preserve historical audit records |
| Delegation | Middleware checks the partner key, token hash, revoked link, and deleted NPH user | Verify disabled-account and client-role enforcement across the full request path |
| Permissions | Current delegated route list includes broad review, appointment, session, wallet, and signing families | Define what consent grants; use a narrow connection-only capability in phase one rather than silently enabling all actions |
| Document workflows | Delegated uploads, batch recovery, and notarized result download exist locally | Reuse in a later phase after connection isolation is established |

Primary source files:

- `packages/contracts/src/modules/v1/partner/partner.contract.ts`
- `packages/contracts/src/modules/v1/partner/partner.schema.ts`
- `apps/backend/src/modules/v1/partner/partner.service.ts`
- `apps/backend/src/modules/v1/partner/partner-delegation.middleware.ts`
- `apps/backend/src/modules/v1/partner/lib/partner-delegation.ts`
- `packages/db/src/schema.ts` (`integrationUserLinks`, `integrationAuthorizationCodes`)

## Configuration and credential directions

The provided `DMS_API_KEY` authenticates NPH calls into DMS. It does not authenticate DMS to NPH or prove that an NPH client consented.

The current backend reads `DMS_API_BASE_URL`, not `DMS_BASE_API_URL` or `DMS_BASE_URL`. The recognized API URL would be `https://digiplus.quanbyit.com/api/v1`. Do not simply rename and enable it as a linking fix: `bootstrap.ts` uses that URL plus `DMS_API_KEY` to enable DMS provisioning on NPH email/Google signup. That is a separate account-creation workflow and is outside this phase. Leave configuration unchanged until provisioning is explicitly separated or intentionally enabled.

For phase one, DMS calls NPH using an NPH-issued partner key. NPH can receive the DMS organization and user IDs through that authenticated request without needing a DMS API key. DMS is responsible for checking its Superadmin's session, selected user's existence, organization, and management permission before making the request. A later requirement to independently query DMS identities would need a separately specified, narrowly scoped DMS read endpoint.

Credentials stay in backend secret storage. Examples and integration documents contain placeholders only. Existing `QLEGAL_*` configuration names may remain for compatibility even when the UI says Notario PH.

## Proposed user journey

1. DMS Superadmin selects an existing DMS user and chooses **Connect to Notario PH**.
2. DMS shows that user's identity and asks for the existing NPH email.
3. The DMS backend checks Superadmin role plus `integrations:notario:manage`, then creates a pending request with NPH using its partner credential.
4. NPH returns an opaque request ID, expiry, and consent-page URL. The DMS user can share that URL with the intended NPH owner. Email notification is optional and is not a prerequisite for the first release.
5. The owner signs into NPH. Only the intended existing client can inspect and approve the request. The screen shows the registered DMS organization, selected DMS user's name/email, and the exact permission being granted. DMS-provided display details are identified as supplied by DMS.
6. After approval, NPH displays a short-lived code. The owner supplies it to the DMS Superadmin, who enters it on the same pending request.
7. DMS confirms the request server-to-server. NPH atomically validates and consumes the code and creates the connection.
8. DMS stores the connection ID, immutable NPH user ID, confirmed display identity, and encrypted per-connection credential. Both UIs show **Connected**, connection date, and a disconnect action.

Entering an email never creates a connection or reveals whether an unrelated account exists. A wrong signed-in NPH account sees a generic unavailable-request result. Target matching is bound to the resolved NPH account ID at request creation; if that account does not exist, do not later attach the request to a newly registered account with the same email.

## Proposed API contract

These routes are proposals, not available endpoints. Finalize them in `packages/contracts` before implementation. Paths below are relative to `/api/v1`.

| Caller | Operation | Proposed path and behavior |
| --- | --- | --- |
| DMS backend with partner key | Create request | `POST /partner/link-requests`: accepts external organization/user IDs, DMS display identity, target NPH email, initiating actor ID, and idempotency key; returns opaque request ID, consent URL, expiry, and generic pending state |
| Signed-in NPH client | Read consent | `GET /partner-connect/link-requests/{id}`: validates intended account and returns consent details without secrets |
| Signed-in NPH client | Approve and issue code | `POST /partner-connect/link-requests/{id}/approve`: issues a code for this exact request; never returns a delegated credential to the browser |
| Signed-in NPH client | Reject request | `POST /partner-connect/link-requests/{id}/reject`: closes the pending request |
| DMS backend with partner key | Confirm code | `POST /partner/link-requests/{id}/confirm`: accepts code and confirmation idempotency key; returns confirmed connection identity and credential only to DMS backend |
| DMS backend with partner key | Read request outcome | `GET /partner/link-requests/{id}`: supports interrupted confirmation reconciliation without exposing target identity before successful consent |
| DMS backend with partner key | Read connection | `GET /partner/connections/{id}`: returns connection status and safe confirmed identity, scoped to this partner |
| DMS backend with partner key | Disconnect | `POST /partner/connections/{id}/revoke`: idempotently revokes the exact connection and credential |
| Signed-in NPH owner | List and disconnect | Extend existing account-settings link routes to show DMS identity and revoke the exact connection |

DMS user-facing routes must derive the selected user and organization from authorized server records. NPH must validate partner ownership of every request and connection. Actor IDs supplied by DMS are audit assertions from that partner, not NPH authentication identities.

Distinguish generic invalid-code errors, expiry, conflict/reconnect required, revoked connection, and rate limiting with stable machine-readable codes. Use a correlation ID and sanitized messages. Publish sample requests and responses together with the finalized contract.

## Persistence and lifecycle

Extend existing integration storage where compatible; do not create a second independent token/authentication system.

**Pending request:** ID, stable partner identity, external organization/user IDs, intended NPH user ID when valid, approved display snapshot, initiating actor, state, expiry, code digest, attempt count, approved/consumed/rejected timestamps, and confirmation idempotency identity. Store only the minimum target-email data required, with a defined retention policy.

**Connection:** ID, stable partner identity, external organization/user IDs, immutable NPH user ID, credential digest/version, capabilities, linked actor/time, revocation reason/time, and last verification/use time. DMS stores its usable credential encrypted; NPH normally stores only a digest. Keep audit history separate from mutable display fields.

Proposed initial cardinality: one active NPH connection per DMS user, and one DMS user per NPH account within the same DMS organization. Reject duplicates with an explicit conflict. Supporting several DMS users linked to the same NPH account later requires independently revocable credentials and must not reuse the current token-overwriting behavior.

Separate stable partner identity from the rotating API-key credential, or implement an explicit key-rotation migration that preserves connections. Current links reference API key IDs, so issuing a different key row is not automatically a transparent rotation.

Reconnection requires fresh consent. A request for a replacement must not silently revoke a working connection before the replacement is confirmed. Disconnect is idempotent, revokes credentials and any backing session, and remains effective after retries or restarts. Deleted or disabled accounts cannot approve or use connections. DMS must also enforce local account status on every action.

Proposed operational defaults, to finalize with DMS: pending request expires after 24 hours; approval code expires after 10 minutes, uses 10 unambiguous random characters, and allows at most 5 failed attempts. Use shared rate limits per partner, DMS user, target account, and source IP. Do not log codes or credentials. Store short-code digests with a server-held secret to resist offline guessing.

Confirmation must check the complete partner/request/DMS-user/NPH-user binding, expiry, approval, and unused state inside a transaction. Consume the code and create the link together. The existing redirect-code exchange consumes a code before its redirect comparison and issues the token separately; do not copy that sequencing into the new flow.

Handle a lost confirmation response explicitly: a successful link with a lost credential must not lead DMS to reuse a consumed code blindly. Proposed solution is a bounded encrypted confirmation-response cache tied to the authenticated partner and the same idempotency key; expire it after acknowledgement or a short recovery window. After that window, require explicit credential recovery/reconnection rather than returning an arbitrary replacement token. This temporary encrypted response is separate from the long-term token digest.

For phase one, DMS refreshes connection state when opening its integration settings and on a scheduled reconciliation job. Any future delegated operation must validate the current remote authorization. Existing user-event webhooks do not establish that a connection-revocation event exists; add such an event only with an agreed callback contract. Polling is sufficient for the initial connection UI.

## What we need from DMS

| Required input | Why NPH needs it |
| --- | --- |
| Stable organization ID and stable selected DMS user ID, with sample payloads | Bind consent to the correct account even if emails change |
| DMS actor ID and safe display name/email fields | Show who will be connected and preserve an audit trail |
| Confirmation that only Superadmin with `integrations:notario:manage` can initiate, confirm, replace, or revoke links | NPH cannot infer DMS UI authorization from the server API key |
| DMS connection storage and encryption approach | Persist credentials safely across restarts and rotation |
| Chosen NPH staging API origin and NPH web origin | Keep consent links and credentials in the same environment and brand |
| Agreement on one-to-one cardinality for the first release | Avoid one user's reconnect invalidating another user's credential |
| Existing DMS `QLEGAL_*` integration behavior and migration status | Reuse existing links/jobs rather than creating competing connection records |
| Staging DMS Superadmin, ordinary user, and existing NPH client with different emails | Validate approval and access boundaries using controlled accounts |
| DMS disconnect, disabled-account, and deletion handling | Define consistent lifecycle and reconciliation behavior |
| Decision on link sharing versus email notification | Complete the consent UX without assuming an email integration |

NPH supplies DMS with its environment-specific API/web origins, partner client ID/key, finalized request/response schemas, error codes, code policy, and connection status contract. Exchange secrets through the normal secret-management channel, not the plan.

A DMS file-receiving endpoint or document-return key is not needed for this first phase. If callbacks are added, DMS must additionally provide its HTTPS receiver URL, signature-verification behavior, durable event acknowledgement, and deduplication contract.

## Implementation sequence and completion gates

1. **Agree contracts and identity rules.** Confirm environment, stable IDs, cardinality, consent capabilities, expiry, and retry behavior. Review both repositories' current instructions and existing connections before migration.
2. **Add NPH persistence and backend operations.** Add request state, DMS identity binding, uniqueness constraints, transactional confirmation, credential recovery, and key-rotation handling. Preserve existing redirect integrations.
3. **Add NPH owner UI.** Reuse login and account settings; add consent, code display, rejection, connected DMS identity, and disconnect. No token is exposed to browser code.
4. **Add DMS management UI and backend.** Enforce Superadmin plus permission, create pending requests, confirm codes, encrypt credentials, show safe connection details, and handle explicit replacement.
5. **Complete lifecycle handling.** Reconcile remote revocation, disabled/deleted accounts, credential recovery, and concurrent confirmations; add sanitized audit records.
6. **Validate in staging.** Run targeted contract/service checks and relevant typechecks/builds during implementation, then walk through controlled accounts. The source document's no-tests statement is not treated as a user instruction in this session. No tests or live external operations are needed to produce this plan.

Acceptance scenarios:

- Different-email existing accounts connect only after the intended NPH client approves.
- An ordinary DMS user cannot manage links; a Superadmin cannot connect an arbitrary NPH account using email alone.
- Wrong-account consent, wrong/expired/replayed codes, mismatched partner/request IDs, and concurrent confirmations cannot create unauthorized or duplicate links.
- A confirmation timeout recovers without duplicate links or silently replacing another credential.
- Connection persists after logout/restart and email changes; account IDs stay authoritative.
- Existing connections cannot be overwritten implicitly, including through the older redirect/referral flows.
- Disconnect from either side invalidates authorization; disabled/deleted accounts cannot act.
- NPH partner-key rotation preserves the intended mapping through the chosen migration/identity strategy.
- Browser responses, logs, and audit records contain no delegated credentials or codes beyond the authorized one-time code display.
- Linking creates no DMS or NPH user, triggers no password synchronization, and starts no document submission.

## Later document phase

After connection acceptance, use the existing delegated flow: `POST /files/for-open-upload`, `POST /document-review-requests` with `dmsBatchId` and per-file `dmsReference`, recovery through `GET /document-review-requests/by-dms-batch/{batchId}`, and exact-result download through `GET /document-review-requests/{reviewId}/dms-results/{fileId}/content`.

Keep immutable DMS source/version/checksum associations and partner/connection ownership with each submission. Existing batch lookup is scoped to NPH client, so explicitly assess partner/connection isolation before granting document access. Existing review statuses include `open`, `pending`, `quote_sent`, `approved`, `rejected`, `declined`, and `cancelled`; `approved` alone is not proof of a finalized notarized PDF. Use each file's completed `notarizedResult` and verified digest/size.

Prefer the existing authenticated polling return path for the first document release. `qlegal-batch-return-rollout.md` describes polling and explicitly says its optional metadata callback is not implemented. Generic partner webhooks and the separate handoff-return path do not prove callback support for delegated batches. Confirm deployment limits from actual configuration rather than relying on differing numbers in older guides.

Related local references: `dms-notarization-api.md`, `qlegal-batch-field-reference.md`, and `qlegal-batch-return-rollout.md` in this directory.
