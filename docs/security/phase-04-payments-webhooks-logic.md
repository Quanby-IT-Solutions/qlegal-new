# Phase 4 — Intermediate Findings: Payments, Webhooks/Integrations & Business-Logic Integrity

**Scope:** Audit Areas 8, 9 & 13. Read-only. No files were created or modified.

---

## 1. Executive summary (Phase 4 scope only)

**Provisional verdict for Areas 8–9–13: NO-GO.** One Critical, three High, all repo-fixable.

This phase produced the first directly exploitable financial vulnerability of the audit. `tokens.getPurchaseStatus` accepts a client-supplied `tlpeTransactionId` and passes it to the TLPE settlement path as an overriding hint. `resolveTlpeSyncTransactionIds` returns that hint ahead of the intent's own stored gateway id, and nothing afterwards verifies that the remote transaction actually corresponds to this payment intent — not the merchant reference, not the amount, not prior use. A single genuine ₱30 payment therefore settles an unlimited number of ₱49,980 token purchases.

What makes this finding unambiguous rather than theoretical is that the HitPay sync path in the same codebase does exactly the right thing: it rejects a remote payment whose `referenceNumber` or `amountPhp` does not match the intent (`appointments.service.ts:3511-3522`). The TLPE path is the same operation with both checks omitted.

Beyond that, the payment-intent creation endpoint accepts a client-supplied amount, purpose and description verbatim, and every wallet and token balance mutation is a read-modify-write without row locking.

### Top 5 risks in this phase

1. **PAY-01** — Client-supplied `tlpeTransactionId` settles arbitrary token purchases against one real payment (unlimited free tokens).
2. **PAY-02** — `payment.create` writes a client-controlled amount/purpose straight into `payment_intents`.
3. **PAY-03** — All wallet/token balance writes are non-atomic read-modify-write; concurrent requests lose updates.
4. **PAY-04** — The same unverified TLPE hint reaches the meeting-payment path.
5. **HOOK-01** — `getDoconchainSubOrgCredentials` returns plaintext `clientSecret` over the API.

**External dependency / residual risk (non-blocking):** TLPE `/sync` and `/report` semantics, LiveKit WebhookReceiver verification internals, and Hyperverge callback delivery guarantees are provider-side. The gaps below are all in this repository's own code.

---

## 2. Findings table

| ID | Sev | Area | File:Line | Issue | Fix | Conf |
|----|-----|------|-----------|-------|-----|------|
| PAY-01 | Critical | 8 | `tlpe-sync-transaction-ids.ts:70-71`; `tokens.service.ts:441-446, 1485-1536`; `tokens.schema.ts:137` | Client-supplied `tlpeTransactionId` overrides the intent's own gateway id; no reference/amount/reuse check before crediting | Reject hints that disagree with stored id; verify merchant reference + amount, as HitPay does | High |
| PAY-02 | High | 8 | `payments.schema.ts:84-89`; `payments.service.ts:65-83`; `payments.controller.ts:33-41` | `payment.create` persists client amount, purpose, description with no server-side pricing | Derive amount from a priced entity; drop amount/purpose from the input schema | High |
| PAY-03 | High | 8,13 | `tokens.service.ts:1807-1823, 637-649`; `wallet.service.ts:1283-1294, 1237-1248` | Balance read → compute in JS → absolute write, with no `FOR UPDATE`; lost updates under concurrency | Use atomic SQL (`availableTokens - ${n}`) with a `WHERE … >= n` guard, or `SELECT … FOR UPDATE` | High |
| PAY-04 | High | 8 | `appointments.service.ts:3544-3552`; `appointments.schema.ts:463`; `appointments.controller.ts:315-322` | Same unverified `transactionIdHint` on the meeting-session settlement path | Same fix as PAY-01; add the amount/reference check already present for HitPay | High |
| HOOK-01 | Medium | 9 | `admin.service.ts:1304-1324`; `admin.controller.ts:333-349` | Per-sub-org DocOnChain `clientSecret` stored plaintext and returned in an API response | Encrypt at rest; return a masked value plus an explicit reveal action | High |
| HOOK-02 | Medium | 9 | `tlpe-jwt.ts:156-161`; `tlpe-notify.ts:117-128` | Notify JWT has no nonce/jti and no iat window — replayable until exp | Persist processed jti/transaction ids; add an iat freshness window | High |
| HOOK-03 | Medium | 9 | `payment-webhook.service.ts:23-38, 40-53` | Generic gateway webhook has no replay/idempotency guard | Require a timestamp header in the HMAC; store processed event ids | Medium |
| LOGIC-01 | Medium | 13 | `payment-tlpe-webhook.service.ts:107-118, 152-161` | Capture update and downstream credit are not in one transaction | Wrap capture + side effects in a transaction, or make the reconciler authoritative | Medium |
| LOGIC-02 | Medium | 13 | `wallet.service.ts:500-512`; `tokens.service.ts:1639-1650` | Balance sufficiency checked then spent without locking — the PAY-03 pattern applied to spend paths | Same atomic-guard fix | High |
| LOGIC-03 | Medium | 13 | `wallet.service.ts:1324-1358` | Credit rows selected without `FOR UPDATE`; concurrent allocations can double-spend the same `remainingPhp` | Add `.for("update")` on the credit select | High |
| HOOK-04 | Low | 9 | `payment-tlpe-webhook.service.ts:83-95` | Intent lookup falls back to a JSONB metadata match on `tlpeTransactionId`, which PAY-01 lets a client write | Restrict to id/externalId; drop the metadata fallback once PAY-01 is fixed | Medium |
| LOGIC-04 | Low | 13 | `tokens.service.ts:196-198, 168`; `tlpe-intent-sync.ts:26` | Sync cooldown and in-flight maps are per-process; multi-replica deployments bypass both | Move the throttle to Redis | High |
| PAY-05 | Low | 8 | `payments.service.ts:86-115` | `createAdminRetakeGrant` inserts an already-succeeded intent; audit written by the caller, not atomically | Insert intent and audit row in one transaction | High |

---

## 3. Detailed findings

### PAY-01 — Client-controlled transaction hint settles arbitrary token purchases · Critical

The contract exposes the hint to the browser:

```ts
// packages/contracts/src/modules/v1/tokens/tokens.schema.ts:131-139
tlpeTransactionId: z.string().min(1).optional(),
```

It is passed through untouched into the resolver, which gives it absolute precedence:

```ts
// tlpe-sync-transaction-ids.ts:69-75
const hinted = input.transactionIdHint?.trim()
if (isUsableTlpeGatewayId(hinted, intentId)) return [hinted]  // ← wins over externalId/metadata
```

`isUsableTlpeGatewayId` only checks the string is non-empty and differs from the intent id. On a paid result the intent is captured and credited with no verification that the remote transaction belongs to it. The unique index only prevents crediting the same intent twice — it does not prevent one gateway transaction from settling many intents.

**Attack scenario.** Attacker buys ₱30 of tokens, captures the gateway transaction id from the return URL, creates a new high-value intent, and calls `getPurchaseStatus` with the paid ₱30 id. Unlimited free tokens.

**Fix.** Hint may only confirm, never override. Add merchant-reference and amount verification (mirror HitPay at `appointments.service.ts:3511-3522`). Add unique index on settled `external_id`.

### PAY-02 — Client-supplied amount and purpose on payment-intent creation · High

`CreatePaymentIntentSchema` accepts client amount, description and purpose including `exam_retake` and `token_purchase`, persisted verbatim with no server-side pricing. Reachable by any authenticated user.

**Fix.** Remove client pricing from the contract and compute from the priced entity. If this endpoint is a development stub, gate it on `NODE_ENV !== "production"`.

### PAY-03 — Non-atomic balance mutation across every wallet and token path · High

Every balance mutation reads without a lock and writes an absolute value. Under READ COMMITTED two concurrent transactions both read the same starting balance and the second write silently overwrites the first.

**Attack scenario.** A user with 1 token fires N concurrent requests that each debit a token. Every transaction reads 1, each passes the guard, each writes 0. N chargeable operations for the price of one.

**Mitigating factor:** The four unique indexes keep the ledger correct even when the cached balance drifts — why this is High rather than Critical.

**Fix.** Atomic SQL decrement with `WHERE … >= n` guard, or add `.for("update")` to the load helpers.

### PAY-04 — Same unverified hint on the meeting-payment path · High

Same root cause as PAY-01, applied to booking-quote settlement. A client can settle a ₱2,000 session payment with a ₱30 token-purchase gateway id.

### HOOK-01 / HOOK-02 / HOOK-03 — Integration and webhook gaps · Medium

- DocOnChain per-sub-org credentials plaintext at rest and returned in API response (gated to operators, but combined with AUTH-08 and PII-01 is a chain).
- TLPE notify JWT has no jti/nonce and no iat window — replayable until exp.
- Generic gateway webhook verifies HMAC correctly but has no replay/idempotency guard.

---

## 4. Positive assurance — what was verified as correct

| # | Control | Evidence |
|---|---------|----------|
| A1 | HitPay sync validates reference and amount before capture | The exact control missing from TLPE |
| A2 | All four inbound webhooks verify authenticity before doing work | TLPE, generic gateway, Hyperverge, LiveKit |
| A3 | Every signature comparison is constant-time with a length pre-check | All webhook paths |
| A4 | Webhook HMACs are computed over exact raw request bytes | `express.json({ verify })` captures `req.rawBody` |
| A5 | Webhook routes are `@AllowAnonymous()` but never unvalidated | Signature verification substitutes for session auth |
| A6 | Token purchase amounts are server-validated against a pricing invariant | Unlike `payment.create` |
| A7 | Ledger idempotency is enforced at the database | Four partial/unique indexes |
| A8 | Signup-bonus farming is prevented structurally | Unique index + `onConflictDoNothing` |
| A9 | Token credit application is a pure, tested function | Debt repaid before balance; negatives clamped |
| A10 | Session token charges are server-computed from participants and documents | Never client-supplied |
| A11 | Hyperverge webhook is explicitly idempotent | Before mutating identity state |
| A12 | Cancellation-fee policy is server-side and cannot be dodged via reason code | Atomic increment in SQL |
| A13 | Deferred cancellation fees are collected on the next quote checkout | Closes the avoidance path |
| A14 | No-show fee allocation is idempotent per appointment | Guard + in-transaction re-check |
| A15 | Cron jobs are protected by a correct distributed lock | SET NX PX + compare-and-delete Lua |
| A16 | Compliance access log serialises writes with a Postgres advisory lock | Explicit concurrency control |
| A17 | Concurrent TLPE syncs are de-duplicated by an in-flight promise map | Prevents provider stampede |
| A18 | Stale checkouts are reaped rather than left settleable | `expireStalePendingIntents` |
| A19 | Admin payment override is state-guarded and attributed | Rejects non-pending; records actor |
| A20 | Exam-retake grant is single-use | `consumedAt` inside same transaction |
| A21 | Browser never asserts payment success | Only refetches; all transitions server-side |
| A22 | Payment-intent reads are owner-scoped | Filtered on `userId` |

---

## 5. Open questions carried into later phases

- **Phase 5:** LiveKit token minting and livekit-usage metering; `livekit-webhook.service.ts` returns silently when keys unconfigured.
- **Phase 6:** `PAYMENT_WEBHOOK_SECRET`, `TLPE_SECRET`, etc. are `.optional()` — throws at request time rather than boot time.
- **Phase 7 consolidation:** PAY-01 and PAY-04 are one root cause; PAY-03/LOGIC-02/LOGIC-03 are the same read-modify-write defect; HOOK-01 overlaps PII-01 and AUTH-08; PAY-02 overlaps INJ-02.
- **Not exhaustively read:** visa-src (gated off by default) and full payment-refund approval chain.

---

**Phase 4 complete.** No files were created or modified. Awaiting your review before starting Phase 5.
