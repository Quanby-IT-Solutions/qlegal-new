# SEC-5 — Payments, wallet and inbound webhook audit

## Scope and method

This is the P4 static-analysis pass for Areas 8 (payments and wallet) and 9 (inbound webhooks). It is intentionally self-contained and does not modify application code. The review traced the anonymous generic, TLPE, HitPay, Hyperverge, and LiveKit webhook entry points from raw-body verification through persistence and side effects; traced payment creation and simulation paths for meetings, tokens, CTC, ENB access, commission hearings, and document-review quotes; and reviewed wallet debit, credit allocation, cancellation-fee, refund reservation, completion, and rejection flows. No runtime requests, provider calls, database concurrency tests, or application commands were executed, so runtime-dependent conclusions are identified below.

Critical and High findings are release blockers under G2 Criterion 4. Secret values and provider/dashboard configuration are external dependencies and residual risks; this report evaluates only the in-repo handling of those secrets.

## Executive result

**No-go for production sign-off.** This pass identifies two Critical and three High in-repo findings. The most serious issues are a production-registered generic stub-payment flow that accepts client-selected value and can be settled by a generic webhook, provider callbacks that do not bind settlement to authoritative amount/currency, non-atomic wallet debits and credit allocation, raceable refund reservation, and replayable rejected-refund restoration.

## Findings table

| ID | Severity | Area | Evidence | Issue | Required fix |
| --- | --- | --- | --- | --- | --- |
| QL-PAY-001 | Critical | Payment amount integrity | `packages/contracts/src/modules/v1/payments/payments.schema.ts:84-89`; `apps/backend/src/modules/v1/payments/payments.service.ts:65-79`; `apps/backend/src/modules/v1/payments/payment-webhook.controller.ts:7-29`; `apps/backend/src/modules/v1/payments/payment-webhook.service.ts:40-78` | A production-registered generic path accepts client-selected amount, currency, description, and purpose, creates a `stub` intent, and lets a generic signed callback settle the referenced intent without provider/value verification. | Remove it from production registration, or gate the entire create/webhook surface to an asserted disposable dev/test environment. Create real intents only from server-side purpose calculators and settle only from authoritative provider data. |
| QL-PAY-002 | Critical | Payment amount integrity | `apps/backend/src/modules/v1/payments/payment-tlpe-webhook.service.ts:52-117`; `apps/backend/src/modules/v1/payments/payment-hitpay-webhook.service.ts:37-93` | TLPE and HitPay callbacks authenticate the message and match a reference/provider, but capture the persisted intent without verifying the provider-authoritative amount and currency. The updates are also not conditional on an allowed prior state. | Fetch authoritative transaction/payment-request data server-to-server, compare provider, merchant reference, amount, and currency to the intent, then capture with a conditional monotonic update in one transaction. |
| QL-PAY-003 | High | Wallet integrity | `apps/backend/src/modules/v1/wallet/wallet.service.ts:744-775,1225-1255,1284-1317`; `packages/db/src/schema.ts:764-825` | Wallet balance and credit rows are read, calculated in JavaScript, then updated without row locks or conditional predicates. Concurrent debits can spend the same balance/credit and ledger `balanceAfterPhp` can diverge from the wallet row. The schema has no non-negative checks. | Serialize by wallet/credit row (`FOR UPDATE`) or use conditional arithmetic updates with `RETURNING`; retry serialization failures; keep allocation and ledger append in one transaction; add non-negative database checks. |
| QL-PAY-004 | High | Refund integrity | `apps/backend/src/modules/v1/wallet/wallet.service.ts:903-1002` | Refund eligibility and allocation are read outside a transaction; external refund-request rows are created before the wallet reservation; each stale allocation is then reserved in a separate transaction. Concurrent requests can reserve the same credit or create excess refund requests. | Select and lock credits, validate refundable totals, reserve credits, and insert refund requests in one transaction. Add idempotency/uniqueness for an open request per source allocation and enforce captured ≥ completed + pending refunds. |
| QL-PAY-005 | High | Refund integrity | `apps/backend/src/modules/v1/wallet/wallet.service.ts:1012-1036,1067-1104`; `packages/db/src/schema.ts:785-825` | Completion can append duplicate audit rows, and every repeated rejection call reuses the persistent `refund_pending` row to append value and increment the source credit again. Replaying rejection can mint wallet value. | Atomically transition the refund request from its expected state, create one terminal ledger entry uniquely keyed by `refundRequestId`, and restore value only when that transition wins. Add corresponding unique constraints. |
| QL-HOOK-001 | High | Generic webhook | `apps/backend/src/modules/v1/payments/payment-webhook.service.ts:23-38,40-107` | HMAC verification binds the raw body, but there is no event ID, timestamp/freshness window, replay ledger, or monotonic transition. A captured valid `failed` event can downgrade a succeeded intent, while replayed success can repeat email and socket side effects. | Remove the stub webhook from production. Otherwise require event ID and timestamp, persist a unique delivery claim, allow only explicit state transitions, and dispatch side effects through an idempotent outbox. |
| QL-HOOK-002 | Medium | TLPE/HitPay webhooks | `apps/backend/src/services/tlpe/tlpe-notify.ts:20-29,88-120`; `apps/backend/src/services/hitpay/hitpay-webhook-crypto.ts:5-25`; `apps/backend/src/modules/v1/payments/payment-tlpe-webhook.service.ts:104-118`; `apps/backend/src/modules/v1/payments/payment-hitpay-webhook.service.ts:83-93` | TLPE uses constant-time Authorization comparison plus a signed, expiring JWT; HitPay uses raw-body HMAC. Neither handler durably claims a delivery/event ID, and both implement idempotency as a pre-update status check followed by an unconditional update, so concurrent duplicates can both run side effects. | Persist a provider delivery ID or stable payload digest under a unique constraint and make capture/claim transactional. Keep TLPE expiry validation and add an explicit maximum accepted age if provider semantics allow it. |
| QL-HOOK-003 | Medium | Hyperverge webhook | `apps/backend/src/modules/v1/onboarding/hyperverge-webhook.service.ts:39-45,72-85,106-141,216-238` | Raw-body HMAC is verified in constant time, but replay handling is a non-atomic read of `webhookReceivedAt` and status. Concurrent duplicates can both update profiles, append audit events, increment retakes, and run post-transaction token/expiry side effects. No delivery freshness or unique event claim is present. | Claim a unique provider delivery ID or payload digest, condition the transaction-row transition on the prior state, and make downstream work idempotent/outbox-backed. Validate provider timestamp/freshness when available. |
| QL-HOOK-004 | Medium | LiveKit webhook | `apps/backend/src/modules/v1/livekit-usage/livekit-webhook.service.ts:15-41`; `apps/backend/src/modules/v1/livekit-usage/livekit-usage.service.ts:184-216`; `packages/db/src/schema.ts:2440-2448` | The official SDK verifies signatures and a primary-key event ID blocks replays, but the event marker commits before business processing. If processing fails, the retry is permanently suppressed. Missing credentials are logged and acknowledged without processing. | Claim and process in one transaction where feasible, or store `processing/failed/completed` states and retry incomplete events. Fail startup/health checks when LiveKit webhook handling is enabled without credentials. |

## Detailed Critical and High findings

### QL-PAY-001 — Generic stub payment path is production-reachable

The generic create contract permits caller-selected financial semantics. `payments.schema.ts:84-89` exposes `amount`, optional `currency`, free-form `description`, and optional `purpose`. `PaymentsService.create` copies those fields into a `provider: "stub"` intent and advertises webhook settlement in metadata (`payments.service.ts:65-79`). The anonymous controller is registered at `/v1/payments/gateway/webhook` with raw-body HMAC verification (`payment-webhook.controller.ts:7-29`), but the service then trusts only `intentId` and `status`, updating any matching intent without checking provider, purpose, amount, or currency (`payment-webhook.service.ts:40-78`).

The webhook secret is an external dependency and its secrecy is not assumed broken. The in-repo defect is that this development abstraction is a production settlement primitive: any authorized producer of the generic callback can settle caller-defined value, and the same callback accepts non-stub intents. This defeats the rule that payable amounts and purposes originate from server-owned business records.

**Remediation:** do not register generic create or gateway webhook controllers in production. Prefer compile/module-level exclusion; at minimum, assert `NODE_ENV` is `development` or `test` and the disposable-environment checks pass before the routes are usable. Remove arbitrary `purpose` from client input. Real payment creation must accept a business-resource identifier, load the owned resource, calculate price/currency server-side, and create a provider-specific intent. Reject generic settlement of non-stub intents even in development.

### QL-PAY-002 — Provider settlement is not bound to value

TLPE authentication is correctly layered: Authorization is compared in constant time and `parseTlpeNotifyBody` verifies the body JWT and expiry. HitPay verifies `Hitpay-Signature` over the exact raw bytes. These protections establish message origin/integrity; they do not establish that the local intent's financial value matches the gateway transaction.

The TLPE handler locates an intent by reference, ID, external ID, or metadata transaction ID, checks only `provider === "tlpe"`, then marks it captured (`payment-tlpe-webhook.service.ts:52-117`). The HitPay handler accepts `status === "completed"`, locates by reference or external ID, checks provider and a two-value purpose allowlist, then captures (`payment-hitpay-webhook.service.ts:37-93`). Neither path compares amount or currency, and neither performs an authoritative provider lookup at callback time. Both use a read-before-write status check and an update predicate containing only the intent ID.

**Remediation:** treat inbound callbacks as triggers. Fetch TLPE transaction/HitPay payment-request details using server credentials; require exact merchant reference, external transaction ID, provider, minor-unit amount, and normalized currency equality with the stored intent; reject discrepancies with a security log and no state change. Capture with `WHERE id = ? AND status IN ('pending','processing')` and verify one returned row. Store a unique provider event/delivery claim in the same transaction. Add tests for underpayment, currency mismatch, reference mismatch, duplicate concurrency, and invalid state transitions.

### QL-PAY-003 — Wallet debit and credit allocation are non-atomic

`applyToQuote` calculates already-applied value and available balance before entering its transaction (`wallet.service.ts:744-766`). Inside wallet helpers, `appendLedgerTx` reads the balance, adds in JavaScript, and unconditionally writes by user ID (`wallet.service.ts:1243-1255`). `allocateFromCreditsTx` similarly reads all positive credit rows and later overwrites `remainingPhp` by row ID without checking the value it read (`wallet.service.ts:1284-1317`). PostgreSQL's default isolation does not prevent two transactions from reading the same values and both succeeding. Application-level negative checks therefore do not prevent double spend.

**Remediation:** lock the wallet and selected credit rows in deterministic order, or use conditional arithmetic updates such as `available_balance_php = available_balance_php - :amount WHERE available_balance_php >= :amount RETURNING ...` and `remaining_php = remaining_php - :take WHERE remaining_php >= :take RETURNING ...`. Abort unless every expected row is returned. Keep the business-resource state transition, all allocations, balance mutation, and ledger appends in one transaction. Add database checks for non-negative wallet/remaining balances and concurrency tests with two simultaneous full-balance debits.

### QL-PAY-004 — Refund reservation is split across stale reads and transactions

`requestRefund` reads the aggregate balance and refundable credits outside a transaction, constructs allocations from those snapshots, then creates refund-request rows before reserving the corresponding wallet funds (`wallet.service.ts:903-1002`). Every allocation uses its stale `credit.remainingPhp` and is reserved in a separate transaction. Failure after request creation also leaves an external request without a matching reservation.

**Remediation:** redesign refund creation as a single unit of work: lock eligible credit rows, lock/read original intents and prior refunds, allocate under lock, conditionally decrement each credit, append `refund_pending`, and insert all local refund requests before commit. If provider submission must occur externally, use a local outbox/state machine after reservation rather than making it part of the database transaction. Enforce uniqueness for active `(source_ledger_id, refund_request_id)` relationships and an invariant preventing pending plus completed refunds from exceeding captured value.

### QL-PAY-005 — Rejected refund restoration is replayable

Both terminal handlers locate the durable `refund_pending` entry but do not consume or transition it. Completion repeatedly appends zero-value `refund_completed` rows (`wallet.service.ts:1012-1036`). Rejection is financially exploitable: each invocation appends a new positive `refund_rejected` entry and increments the original source credit (`wallet.service.ts:1067-1104`). There is no unique index on refund terminal ledger entries (`schema.ts:785-825`).

**Remediation:** place the refund request and ledger transition in one transaction. Update the request with a predicate on the sole valid source state (for example `processing -> rejected`) and continue only when one row is returned. Insert exactly one terminal ledger entry under a partial/compound unique constraint keyed by refund request and terminal type. Restore the source credit with atomic arithmetic once. Apply the same state-machine/idempotency rule to completion.

### QL-HOOK-001 — Generic webhook permits replay and non-monotonic state

The generic service authenticates an HMAC over raw bytes, but accepts only `intentId` and `status`; it has no delivery identity or time bound. A previously valid failure can overwrite a later success, clearing `paidAt` and settlement fields (`payment-webhook.service.ts:62-78`). Replayed success repeats exam email and meeting socket effects (`payment-webhook.service.ts:80-107`).

**Remediation:** removal from production is part of QL-PAY-001. If retained for controlled test environments, require a unique event ID and signed timestamp with a short skew window, persist delivery claims, enforce a transition table, and make email/socket work idempotent via a transactional outbox.

## Webhook signature, replay, and idempotency matrix

| Surface | Authentication / signature | Replay protection | Idempotency | Result |
| --- | --- | --- | --- | --- |
| Generic payment gateway | **Pass:** HMAC-SHA256 over raw body, constant-time compare (`payment-webhook.service.ts:23-38`) | **Fail:** no event ID or timestamp | **Fail:** unconditional transitions and repeatable side effects | QL-HOOK-001 / QL-PAY-001 |
| TLPE notify | **Pass:** constant-time Authorization plus verified signed/expiring JWT (`tlpe-notify.ts:20-29,88-120`) | **Partial:** JWT expiry bounds replay duration, but no durable event/transaction claim | **Partial:** pre-read succeeded check; capture update is not conditional | QL-PAY-002 / QL-HOOK-002 |
| HitPay payment request | **Pass:** HMAC-SHA256 over raw body, constant-time compare (`hitpay-webhook-crypto.ts:5-25`) | **Fail:** no timestamp or unique event claim | **Partial:** pre-read succeeded check; capture/side effects can race | QL-PAY-002 / QL-HOOK-002 |
| Hyperverge identity | **Pass:** configurable raw-body HMAC with constant-time compare (`hyperverge-webhook.service.ts:39-45,72-85`) | **Fail:** no freshness check or delivery claim | **Partial:** status/read-based skip races concurrent duplicates | QL-HOOK-003 |
| LiveKit usage/egress | **Pass:** official `WebhookReceiver` validates body and Authorization (`livekit-webhook.service.ts:23-39`) | **Pass:** provider event ID is a primary key (`schema.ts:2440-2448`) | **Partial:** marker-before-effects prevents duplicate work but poisons retries after failure (`livekit-usage.service.ts:184-216`) | QL-HOOK-004 |

No inbound DocOnChain webhook controller was found in the registered backend surface; DocOnChain interactions in this repository are outbound API/polling flows, so there is no DocOnChain row to assess on the three inbound-handler axes.

## Financial-logic coverage and positive assurance

### Area 8 — Payments and wallet

- Meeting gateway choice is server configuration, not client input (`appointments/lib/meeting-payment-provider.ts:11-20`). Although `meetingPaymentDevSkipConfigured` returns true for load-test mode before its local environment check (`:29-33`), bootstrap calls `assertSafeTestEnvironment` whenever load-test mode is enabled (`bootstrap.ts:303-305`), and that assertion rejects any `NODE_ENV` other than `development` or `test` (`safe-test-environment.ts:81-84`). This is positive assurance, not a production bypass, assuming production starts through the reviewed bootstrap.
- CTC and ENB access payment creation resolve fees from persisted server-side request/payment-option data; their simulations require the TLPE development test gate. Commission-hearing price is the server constant `HEARING_FEE_PHP`, and its simulation requires development plus HitPay sandbox (`commission-hearings.service.ts:613-660`).
- Token purchase input is contract-bounded and denominated in fixed increments; crediting derives from the persisted succeeded intent rather than a callback-supplied token count. Token-credit idempotency reduces duplicate-credit impact, but it does not replace provider value verification.
- Document-review and meeting quote totals are derived from persisted fee rows. Wallet access methods verify the authenticated client owns the appointment (`wallet.service.ts:730-737`) and reject a calculated negative balance (`wallet.service.ts:1243-1250`); QL-PAY-003 explains why those checks are insufficient under concurrency.
- Cancellation-fee creation no longer invents a succeeded stub payment when wallet funds are insufficient; it blocks instead (`wallet.service.ts:1039-1064`). No direct cancellation/no-show fee bypass was established in this pass.

### Area 9 — Inbound webhooks and integration credentials

- All reviewed payment-provider controllers require `req.rawBody` before verification (`payment-tlpe-webhook.controller.ts:15-21`, `payment-hitpay-webhook.controller.ts:14-20`, `payment-webhook.controller.ts:14-29`).
- TLPE validates both the integrator Authorization value and the signed, expiring notify JWT. HitPay and Hyperverge use raw-body HMAC and constant-time comparison. LiveKit uses the vendor SDK verifier and a database primary key for event replay deduplication.
- Missing signing secrets fail closed for generic payment, HitPay, TLPE, and Hyperverge verification. LiveKit currently logs and acknowledges missing credentials, captured as QL-HOOK-004.
- Provider credentials are read from server environment configuration rather than client input. Whether deployed secret values are strong, correctly scoped, rotated, and matched to the provider dashboard requires runtime/deployment verification and remains an external dependency/residual risk.

## Required verification after remediation

Static analysis cannot prove transaction isolation or provider behavior. Before sign-off, add and run tests covering: forged and byte-mutated raw bodies; expired/stale and replayed deliveries; concurrent duplicate callbacks; handler failure followed by provider retry; amount, currency, provider, and reference mismatches; attempted succeeded-to-failed downgrade; simultaneous full-balance wallet debits; simultaneous refund requests against one credit; repeated completion/rejection callbacks; and startup with simulation flags or enabled LiveKit webhook handling in production without valid configuration.

## G2 Criterion-4 mapping

| Finding | G2 security/privacy topic | Sign-off impact |
| --- | --- | --- |
| QL-PAY-001, QL-PAY-002 | Payment / integration security | Critical; blocks Criterion 4 until fixed and verified |
| QL-PAY-003, QL-PAY-004, QL-PAY-005 | Authorization / data integrity (financial ownership and accounting invariants) | High; blocks Criterion 4 until fixed and concurrency-tested |
| QL-HOOK-001, QL-HOOK-002, QL-HOOK-003, QL-HOOK-004 | Payment / integration security | High finding blocks; Medium findings belong in the hardening backlog with owners and dates |

External secret provisioning, provider-side webhook configuration, egress allowlisting, and credential rotation are residual operational risks and do not receive release-blocking severity in this in-repo audit.
