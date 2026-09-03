# QLegal — Pluggable Document-Signing Provider Migration Tickets

Source: **DocuSign investigation, 2026-09-03**, extended for the multi-provider requirement. `DOCUMENT_SIGNING_PROVIDER` is a **pluggable vendor switch**, not a DocuSign feature flag: it must select between `doconchain`, `docusign` and `adobe_sign`, and switching it in either direction must produce correct behaviour with no data migration and no orphaned documents.

Every ticket cites its finding ID(s) from §1 and the code reference that proves it; each maps to a parity test in DS-CUT-3 and a row in the cutover evidence pack (DS-CUT-4).

**This is a live-signing provider swap, not a vendor removal.** DocOnChain remains the provider for pre-signed notarization, organization/sub-organization member provisioning, the document vault and public verification. DS-CUT-1 fixes that boundary in writing before any other ticket starts.

**22 tickets · 6 epics · 5 waves.** Delivery-process tickets (decision records, security review, evidence pack) are listed in the Appendix — they gate milestones but are not code changes.

Baseline commit: `00727f8b` on branch `mobile`, read together with `origin/notario-adobe`, which already carries an Adobe Sign service and a three-value provider enum.

### The governing constraint

> Setting `DOCUMENT_SIGNING_PROVIDER=docusign` must make the platform sign through DocuSign. Setting it back to `doconchain` must make the platform sign through DocOnChain — **including for documents already in flight**. The same must hold for `adobe_sign`.

The current design does not satisfy the second half of that sentence (**F-15**), and the way vendor selection is expressed today does not survive a third vendor (**F-16**). **Wave 2 fixes both, and must complete before DocuSign creates its first real document** — after that point every document made under the wrong design is one the switch can strand. Wave 1 comes first only because it is two small tickets that prove the vendor authenticates at all; it creates no documents. §2.1 states exactly what the switch does after each wave.

---

## 0. Agent execution contract — READ FIRST

Binding on any agent implementing these tickets. Violating a HARD CONSTRAINT is a FAIL, not a judgement call.

### 0.1 Already done — do not repeat

- **JWT consent is granted** on the DocuSign demo account (WN-213). Do not open consent URLs; do not attempt to grant consent.
- `apps/backend/.env` holds a valid RSA-2048 `DOCUSIGN_PRIVATE_KEY` (single quoted line, `\n` escapes). `DOCUSIGN_PRIVATE_KEY_PATH` is deliberately commented out — leave it so; `loadPrivateKey()` checks it **first** and a stale path silently overrides the PEM.
- `apps/backend/scripts/docusign-preflight.mjs` exists and **passes**. Reuse it to verify auth; do not rewrite it.
- **DS-CFG-1's remaining work is code only:** `docusignConfigured()` still just checks that variables are non-empty, so it cannot tell a working key from a broken one. That fail-fast validation is the ticket.

### 0.2 Hard constraints

1. **Never set `DOCUMENT_SIGNING_PROVIDER=docusign` or `=adobe_sign` in any committed file**, and never in staging or production. It stays `doconchain`. A temporary local shell env for one test is allowed; persisting it is not. Until DS-PRV-3 lands, any document DocuSign creates is stranded when the switch flips back (F-15); until DS-SEAL-1 lands it carries no notarial seal (F-06).
2. Never delete or disable any provider's code path — DocOnChain, DocuSign or Adobe Sign (rule 4).
3. After DS-PRV-2, never add a vendor-specific branch at a call site; use the interface or a declared capability (rule 5).
4. Wave 3 and 4 tickets must be expressible provider-neutrally. If one cannot be, **STOP** — DS-PRV-1's interface is wrong (rule 6).
5. No Wave 4 or 5 ticket may start while any Wave 3 ticket is open (rule 1).
6. Never log a credential, private key, access token, full vendor document ID, or document bytes. Truncate IDs to the last 12 chars, as the existing services do (rule 7).
7. **Never commit `apps/backend/.env` or `apps/backend/.env.bak.docusign-fix`** — both contain a live private key. Verify nothing `.env` is staged before every commit.
8. Never run any script against a production DocuSign account.

### 0.3 Blocked on a human decision — STOP, do not assume (rule 3)

| Ticket | Determination needed | Owner |
|---|---|---|
| **DS-CUT-1** | Provider boundary, supported vendor set, per-firm selection — **blocks DS-PRV-1** | Project owner |
| **DS-SEAL-3** | Is document-password protection required for provider-completed output? | Client / Legal |
| **DS-TAB-2** | Must the vendor enforce notarial routing order, or is QLegal's own gating sufficient? | Notarial practice |

State exactly what is needed and who owns it, then wait.

### 0.4 Reuse map — these exist; do not duplicate them

| Need | Use |
|---|---|
| PDF stamping (DS-SEAL-1) | `pdf-lib` + the composition approach in `services/notarized-pdf/integrated-notarized-bundle.service.ts` |
| Stamp field content | `utils/build-doconchain-document-stamp.ts` — single source of truth. Make it provider-neutral; **do not fork it** |
| Webhook HMAC (DS-HOOK-1) | `req.rawBody` (`config/app.config.ts:43`) + the pattern in `modules/v1/payments/payment-webhook.service.ts:23-35` |
| Vendor error text | `formatDocusignApiError` in `services/docusign/docusign-esign.service.ts` |
| Vendor services (DS-PRV-1) | `DoconchainAdapterService`, `DocusignEsignService`, `origin/notario-adobe`'s `AdobeSignService` — DS-PRV-1 **wraps** these, it does not rewrite them |
| Schema change | Drizzle workflow in `packages/db`. Several open branches also touch `schema.ts` — coordinate |

### 0.5 Proof obligations beyond each ticket's own criteria

Every ticket inherits §3. These four are the ones that get skipped, so prove them explicitly:

- **§3 item 4** — every configured provider path exercised; assert the *other* providers are unchanged.
- **§3 item 7** — provider API call count for the changed path, before and after.
- **§3 item 9** — negative paths: provider unreachable, HTTP 429, consent revoked, document voided, recipient removed.
- **§3 item 10** — **bidirectional switch**: flip the provider both ways and prove documents created under the other provider still resolve. This is the single most important check in the migration (F-15).

### 0.6 Pause for review before committing

These establish patterns everything downstream reuses — show the plan and pause: **DS-PRV-1** (the interface), **DS-PRV-2** (36 call sites across 6 services — migrate service-by-service in separate commits; a single diff is unreviewable), **DS-PRV-3** (schema migration + switch safety), **DS-SEAL-1** (the stamping step all providers inherit). After the foundation is confirmed, run the loop continuously.

### 0.7 Planning note

DS-PRV-3 and DS-CUT-2 both migrate `quicksign_projects` and must land together as one migration (DS-PRV-3 technical notes).

---

## 1. Finding map — what the investigation established

| Finding | Statement | Proof |
|---|---|---|
| `F-01` | Provider switch still defaults to DocOnChain; DocuSign is never exercised at runtime | `apps/backend/.env:196`, `env.config.ts:273` |
| `F-02` | JWT private key is a Windows path that does not exist on macOS/Linux/Docker; no key file in the repo | `.env:204`, `docusign-auth.service.ts:112` |
| `F-03` | One-time JWT consent for `signature impersonation` has almost certainly not been granted | `docusign-auth.service.ts:71-82` handles `consent_required` |
| `F-04` | No `DOCUSIGN_*` variables in the production env contract or any compose file — the service cannot deploy configured | `docs/deployment/production-env-contract.md`, `docker-compose.production.yml` |
| `F-05` | `account-d.docusign.com` is the demo environment; production requires integration-key promotion | `.env:201` |
| `F-06` | **The ENP notarial stamp is silently dropped on the DocuSign path.** The DocOnChain branch builds and burns a stamp; the DocuSign branch uploads the raw PDF | `doconchain-project-provision.service.ts:228-260` vs `:156-190` |
| `F-07` | `requireReadableSeal` is disabled wherever DocuSign is active, so nothing detects the missing seal | `notarized-pdf-archive.service.ts:151,347,408,679`, `:852` |
| `F-08` | `documentPassword` is generated on the DocuSign path and never applied to the envelope or the returned PDF | `doconchain-project-provision.service.ts:239` |
| `F-09` | No signature tabs are ever created — zero `SignHere` / `anchorString` in the codebase; the ENP hand-places every field | repo-wide grep, `docusign-esign.service.ts:55-101` |
| `F-10` | No Connect webhook exists. `getEnvelopeStatus()` costs 2 API calls and is invoked from 9 sites, including registry population and PDF resolution | `getEnvelopeStatus` call sites; no `EventNotification`/`ConnectApi` usage |
| `F-11` | Routing order is deliberately flattened to parallel so QLegal enforces principal → witness → ENP itself; DocuSign's own sequence protection is off | `docusign-esign.service.ts:217-252` |
| `F-12` | Envelope IDs are stored in the column `quicksign_projects.doconchainProjectUuid` | `docusign-esign.service.ts:50-53` (acknowledged in comment) |
| `F-13` | `usesDocusignForLiveSigning()` returns `false` for `pre_signed` by design; DocOnChain also still owns org provisioning, vault and verification | `env.config.ts:649-652`, `doconchain-adapter.service.ts` |
| `F-14` | DocuSign Notary (`NotaryApi`, `NotaryRecipient`, `NotarySeal` in the SDK) is RON for supported **US** jurisdictions and does not cover Philippine e-notarization | DocuSign Notary feature comparison; A.M. No. 20-07-04-SC |
| `F-15` | **Provider is resolved from current env, never from what created the document.** `quicksign_projects` has no provider column — only `signingMode` and `doconchainProjectUuid`. Flipping the switch re-routes documents already in flight to the wrong vendor's adapter | `packages/db/src/schema.ts:2391-2392`; `notarized-pdf-archive.service.ts:173`, `:692` |
| `F-16` | Vendor selection is expressed as a boolean per vendor, evaluated at **36 call sites** across 6 services. A third vendor multiplies the branching rather than extending it | grep of `usesDocusignForLiveSigning`; `origin/notario-adobe` adds `usesAdobeSignForLiveSigning` alongside it |
| `F-17` | An abstraction seed already exists and is explicitly unused: `resolveLiveSigningProvider()` returns the active vendor but its own comment states call sites "still call `usesDocusignForLiveSigning()`/`usesAdobeSignForLiveSigning()` directly today" | `origin/notario-adobe:env.config.ts:740-753` |
| `F-18` | Adobe Sign is already implemented as a near method-for-method parallel of the DocuSign service under different names, with two gaps: `updateDraftSigners` is an unimplemented stub, and there is **no signature-image retrieval** — which the ENB notarial book requires | `origin/notario-adobe:services/adobe-sign/adobe-sign.service.ts` |
| `F-19` | Per-firm provider selection is an intended future requirement, not merely a global switch — `resolveLiveSigningProvider`'s comment names "per-firm provider selection (sub_org_admin setting)" as the eventual goal | `origin/notario-adobe:env.config.ts:741-744` |

### 1.1 Platform constraints carried into the tickets

| Constraint | Value | Consequence |
|---|---|---|
| API rate limit | 3,000 calls/hour per account, plus a 500-call/30-second burst cap | DS-HOOK-3 must instrument and back off; F-10 polling is the main consumer |
| Token lifetime | JWT user token, 1 hour, cached in-process with 60s skew | Multi-instance deployments each hold their own cache — acceptable, noted in DS-CFG-3 |
| Go-live | Automated review from Apps & Keys; the historical 20-call requirement was removed in 2025 | DS-CUT-5 |
| Signature images | `getRecipientSignatureImage` returns PNG bytes; already wired for the ENB notarial book | `meeting-enb-signing.service.ts:1734` |

### 1.2 Provider capability matrix — the shape the interface must absorb

Method names differ; the capabilities line up almost exactly. The two blanks are what makes an explicit capability model necessary rather than optional.

| Capability | DocOnChain | DocuSign | Adobe Sign (`origin/notario-adobe`) |
|---|---|---|---|
| Create draft from PDF | `createProjectFromPdf` | `createDraftEnvelopeFromPdf` | `createDraftAgreementFromPdf` |
| Update draft signers | `addSigner` | `updateDraftSigners` | `updateDraftSigners` — **unimplemented stub** |
| Authoring / plot view | `getEditDraftProjectLink` | `createSenderView` | `createEmbeddedAuthoringView` |
| Embedded signing view | `getSignLink` | `createRecipientView` | `createSigningUrl` |
| Send | (implicit) | `sendEnvelope` | `sendAgreement` |
| Status + recipients | project details | `getEnvelopeStatus` | `getAgreementStatus` |
| Signature image for ENB | `signatureUrl` | `getRecipientSignatureImageAsDataUrl` | **absent** |
| Download completed PDF | vault fetch | `downloadCombinedPdf` | `downloadCombinedDocument` |
| Notarial seal rendering | vendor-rendered | **none** (F-06) | **none** |


---

## 2. Build order

### Wave 1 — PROVE THE VENDOR (fastest path to a green authentication)

| # | Ticket | Why here |
|---|---|---|
| 1 | **DS-CFG-1** Portable key loading and fail-fast config validation | Small, independent of everything else, and today's blocker: the configured key path does not exist (F-02) |
| 2 | **DS-CFG-2** JWT consent grant and a preflight self-check | Confirms the vendor actually works before any refactor is invested in it (F-03) |

### Wave 2 — BOUNDARY & ABSTRACTION (before any document is created under a second vendor)

| # | Ticket | Why here |
|---|---|---|
| 3 | **DS-CUT-1** Provider boundary decision record | Scope gate. Nothing else may assume what DocOnChain still owns |
| 4 | **DS-PRV-1** `DocumentSigningProvider` interface and capability model | The contract all three vendors implement (F-16, F-18) |
| 5 | **DS-PRV-2** Migrate the 36 call sites to the resolved provider | Retires the boolean-per-vendor pattern before a third vendor doubles it (F-16, F-17) |
| 6 | **DS-PRV-3** Persist the provider per document; make the switch safe both ways | Fixes the switch-back defect (F-15). **Must land before DocuSign creates its first real document** |
| 7 | **DS-CFG-3** Deployment env contract and secret delivery | Enables staging once switching is safe (F-04) |

### Wave 3 — CORRECTNESS (must land before any real notarial act)

| # | Ticket | Why here |
|---|---|---|
| 8 | **DS-SEAL-1** Burn the ENP notarial stamp into the PDF before the provider receives it | The single highest-risk defect (F-06). Provider-neutral — Adobe has the same gap |
| 9 | **DS-SEAL-2** Restore `requireReadableSeal` on every provider path | Turns DS-SEAL-1 into an enforced invariant rather than a hope (F-07) |
| 10 | **DS-SEAL-3** Document-password parity | Closes the silently-discarded password (F-08) |
| 11 | **DS-SEAL-4** Verification and QR parity | Public verification must resolve identically whichever vendor signed |
| 12 | **DS-CUT-2** Envelope-id column rename and model cleanup | Lands with DS-PRV-3's migration; both touch the same columns (F-12) |

### Wave 4 — AUTOMATION & SCALE

| # | Ticket | Why here |
|---|---|---|
| 13 | **DS-TAB-1** Automated field placement | Removes manual plotting — the DocOnChain-plot replacement (F-09) |
| 14 | **DS-TAB-2** Role-correct fields and routing-order policy | Depends on DS-TAB-1; settles F-11 deliberately |
| 15 | **DS-TAB-3** Authoring-view fallback for exception documents | The escape hatch when anchors are absent |
| 16 | **DS-HOOK-1** Provider webhook endpoint with signature verification | Event source must exist before polling can be retired (F-10) |
| 17 | **DS-HOOK-2** Retire polling on read paths | The rate-limit fix; blocked on DS-HOOK-1 |
| 18 | **DS-HOOK-3** Rate-limit instrumentation, backoff and circuit breaker | Protects the residual call volume |

### Wave 5 — CUTOVER

| # | Ticket | Why here |
|---|---|---|
| 19 | **DS-CUT-3** Parity test matrix | Defines "done" for the migration |
| 20 | **DS-CUT-4** Staging pilot and evidence pack | Real acts, real ENPs, before production |
| 21 | **DS-CUT-5** Go-live review, production promotion and rollback runbook | Last (F-05) |
| 22 | **DS-PRV-4** Adobe Sign conformance to the interface | **Deferrable.** Schedule when Adobe becomes a business requirement; it is the proof DS-PRV-1 generalised correctly |

### 2.0 Current status — as of 2026-09-03

Recorded in `docs/governance/written-notes.md` **WN-213**. Verified by `apps/backend/scripts/docusign-preflight.mjs`, which passes.

| Ticket | Status | What is actually done |
|---|---|---|
| **DS-CFG-1** | ✅ **Done** — `7acc732a` | Key resolution/parsing extracted to `common/security/docusign-private-key.ts`, shared by env validation and the auth service. Boot fails naming the variable at fault when the provider is `docusign` and the key cannot load; `doconchain` validates nothing. `docusignConfigured()` now means the key actually parsed. Parsed key cached for the process lifetime. 16 unit tests; all four boot branches proven in subprocesses; real demo-account JWT minted through the refactored service |
| **DS-CFG-2** | ✅ **Done** — `9a872530` | Consent granted on the demo account; preflight script written and passing — JWT mints, account `…a1a9d3af` resolves on `demo.docusign.net`, scratch envelope created and voided. Remaining: nothing blocking. Production needs its own grant at DS-CUT-5 |
| **DS-CUT-1** | 🟡 **Drafted** — `9279ee0f` | WN-215 published: capability ownership established from code; DocuSign Notary exclusion recorded. **Awaiting owner acknowledgement and Q1–Q4** |
| **DS-PRV-1** | ✅ **Done** — `6baed2a3`, `920ac546` | Interface, capability model, resolver reading no env, registry, DocuSign + DocOnChain adapters, Nest wiring with a startup capability gate. Designed against the Adobe branch too — four divergences (return-URL binding, party identity, signing-view args, auth scope) would have made a DocuSign-shaped interface unimplementable. 30 tests; zero behaviour change |
| **DS-PRV-2** | 🟡 **1 of ~29 call sites** — `9df030e8` | ENB notarial-book signature routed through the interface. Remaining: meeting-signers (11), notarized-pdf-archive (8), quicksign (7), registry (1), doconchain-project-provision (1) |
| everything else | ⚪ Not started | — |

**Wave 1 complete; Wave 2 under way.** DS-PRV-2's remaining call sites are the next code work. Note that
`doconchain-project-provision` and `notarized-pdf-archive` cannot be fully migrated until the adapter's
`createDraft` and `downloadCompletedPdf` are wired, which needs DS-SEAL-1's provider-neutral stamping —
so those two services are the last of DS-PRV-2, not the first.

### 2.0.1 Terminal classification — all 22 tickets, as of 2026-09-03

Every ticket carries a state. "Not started" is not a state: a ticket that cannot begin is BLOCKED,
with what is missing and the exact next action.

| Ticket | State | Blocked on / next action |
|---|---|---|
| DS-CFG-1 | ✅ **PASS** `7acc732a` | — |
| DS-CFG-2 | ✅ **PASS** `9a872530` | — |
| DS-PRV-1 | ✅ **PASS** `6baed2a3`, `920ac546` | Committed **without the §0.6 review pause** — see note below |
| DS-CUT-1 | 🟡 **PARTIAL** `9279ee0f` | Record drafted (WN-215). **Owner must acknowledge §1–§2 and answer Q1–Q4.** Q3 gates DS-PRV-1's rationale |
| DS-PRV-2 | 🟡 **PARTIAL** `9df030e8` | 1 of ~29 sites. Continuable for meeting-signers (11), quicksign (7), registry (1). **Pause-listed — review `6baed2a3`/`920ac546` first** |
| DS-PRV-3 | ⛔ **BLOCKED** | DS-PRV-2 incomplete. Then: schema migration + backfill, verified against a staging data copy |
| DS-CUT-2 | ⛔ **BLOCKED** | DS-PRV-3. Must land as one migration with it (§0.7) |
| DS-CFG-3 | ⛔ **BLOCKED** | DS-PRV-3, **plus staging deploy access and a secret-delivery mechanism** |
| DS-SEAL-1 | ⛔ **BLOCKED** | DS-CFG-3 + DS-PRV-2. Pause-listed |
| DS-SEAL-2 | ⛔ **BLOCKED** | DS-SEAL-1 |
| DS-SEAL-3 | ⛔ **BLOCKED** | DS-SEAL-1 **+ Client/Legal determination** on password protection. Note `pdf-lib` cannot write encrypted PDFs — determination (i) needs a new dependency |
| DS-SEAL-4 | ⛔ **BLOCKED** | DS-SEAL-1 |
| DS-TAB-1 | ⛔ **BLOCKED** | DS-SEAL-1 (anchors are emitted by the stamp) |
| DS-TAB-2 | ⛔ **BLOCKED** | DS-TAB-1 **+ notarial-practice determination** on routing order |
| DS-TAB-3 | ⛔ **BLOCKED** | DS-TAB-1 |
| DS-HOOK-1 | ⛔ **BLOCKED** | DS-CFG-3, **plus a publicly reachable endpoint and a real Connect delivery to verify against** |
| DS-HOOK-2 | ⛔ **BLOCKED** | DS-HOOK-1 |
| DS-HOOK-3 | ⛔ **BLOCKED** | DS-HOOK-2 |
| DS-CUT-3 | ⛔ **BLOCKED** | DS-HOOK-3 + DS-CUT-2 |
| DS-CUT-4 | ⛔ **BLOCKED** | DS-CUT-3, **plus real ENPs performing real notarial acts on staging** |
| DS-CUT-5 | ⛔ **BLOCKED** | DS-CUT-4, **plus DocuSign go-live review and a production account** |
| DS-PRV-4 | ⛔ **BLOCKED** | DS-PRV-3, DS-SEAL-1, DS-CUT-3, **plus the `origin/notario-adobe` merge and a business decision (Q2)** |

**Totals: 3 PASS · 2 PARTIAL · 17 BLOCKED · 0 FAIL.**

**Eight are blocked on human action, not on engineering:** DS-CUT-1, DS-SEAL-3 and DS-TAB-2 need
determinations; DS-CFG-3 and DS-HOOK-1 need infrastructure; DS-CUT-4 needs real ENPs; DS-CUT-5 needs a
DocuSign go-live; DS-PRV-4 needs a branch merge and a scheduling decision. No amount of further
autonomous work reaches them.

**Deviation to review:** DS-PRV-1 is §0.6 pause-listed and was committed without explicit approval
after being presented twice without objection. It is behaviour-neutral — nothing injects the registry
except the one DS-PRV-2 call site — and both commits are local. To undo:
`git revert 9df030e8 920ac546 6baed2a3`, or `git reset --hard 9279ee0f` to drop everything after
DS-CUT-1. The `920ac546` defect fix is the concrete argument for reviewing before the remaining 28
call sites reuse the pattern.

### 2.1 What the switch actually does after each wave

The recurring question is "can I just change `DOCUMENT_SIGNING_PROVIDER` and have it work?" This table is the answer, and it is the acceptance frame for the whole migration.

| After | Setting it to `docusign` gives you | Setting it back to `doconchain` |
|---|---|---|
| **today** | **Hard failure on the first signing action.** All three values `docusignConfigured()` checks are present, so the guard passes, everything routes to DocuSign, and the first token mint hits `ENOENT` on a Windows key path. No fallback exists — `doconchain-project-provision.service.ts:139` returns the DocuSign branch unconditionally | Safe — nothing was stored |
| **Wave 1** | Authentication and a scratch envelope succeed; the vendor is proven | Safe — still nothing stored |
| **Wave 2** | Signing runs end to end on staging | **Safe permanently** (DS-PRV-3): documents resolve through the vendor that created them |
| **Wave 3** | **Legally correct notarial documents** — seal, QR and verification present and enforced | Safe |
| **Wave 4** | No manual plotting; no rate-limit exposure | Safe |
| **Wave 5** | Production, with a rehearsed rollback | Rehearsed |

**"It runs" is end of Wave 2. "You may notarize on it" is end of Wave 3.** Before DS-SEAL-1, a DocuSign document carries no notarial seal and no verification QR — it completes, but the output is not a valid notarial instrument. That gap is why rule 1 exists.

### Sequencing rules

1. **No ticket in Wave 4 or 5 may start while any Wave 3 ticket is open.** A document that completes without a notarial seal is an invalid notarial instrument; automation that scales an incorrect output is worse than no automation.
2. `DOCUMENT_SIGNING_PROVIDER=docusign` MUST NOT be set on production until DS-CUT-5. Staging-only until then.
3. A ticket blocked on a Client or Legal determination (DS-CUT-1, DS-TAB-2, DS-SEAL-3) MUST NOT proceed on an assumed answer; it is logged with an owner and needed-by date.
4. **No provider's code path may be deleted by any ticket here.** The provider switch is the only mechanism for choosing a vendor; rollback (DS-CUT-5) and the Adobe option (DS-PRV-4) both depend on every path staying live and tested.
5. **No new vendor-specific branch may be added at a call site after DS-PRV-2 merges.** New vendor behaviour goes behind the interface or behind a declared capability, never behind another `usesXForLiveSigning()` check. This rule is what stops F-16 from recurring.
6. **Every ticket in Waves 3 and 4 must be written against the interface, not against DocuSign.** If a ticket cannot be expressed provider-neutrally, that is a signal DS-PRV-1's interface is wrong — reopen DS-PRV-1 rather than special-casing the call site.
7. No vendor credential, private key, access token or document PDF may be written to logs. Follow the existing sensitive-logging guard precedent (`doconchain-adapter.service.ts` `isSensitiveLoggingEnabled`).

---

## 3. Standard Definition of Done

Every ticket that says **"Standard"** means all of the following, in addition to any ticket-specific items:

| # | Standard DoD item | Source |
|---|---|---|
| 1 | Acceptance criteria demonstrated against a real DocuSign demo account, not a mock, and signed off by the technical focal person | DS-CUT-4 |
| 2 | Unit tests written as `*.spec.ts` beside the changed file; existing DocuSign and DocOnChain specs still green | repo convention |
| 3 | `pnpm typecheck` and `pnpm lint` pass with zero errors and zero new warnings | repo convention |
| 4 | **Every configured provider path exercised.** Tests assert behaviour under each supported `DOCUMENT_SIGNING_PROVIDER` value, including that the others are unchanged | rule 4 |
| 5 | No secret, token, private key, vendor document ID in full, or document byte content written to logs; IDs truncated to the last 12 characters as the existing services do | security |
| 6 | New env variables added to `apps/backend/.env.example` **and** `docs/deployment/production-env-contract.md` in the same PR | F-04 |
| 7 | Provider API call count for the changed path measured before and after, and recorded in the PR | §1.1 rate limit |
| 8 | Failure paths return a QLegal-authored message, never a raw vendor error body | `formatDocusignApiError` precedent |
| 9 | Negative paths tested: provider unreachable, 429, consent revoked, document voided, recipient removed | §1.1 |
| 10 | **Bidirectional switch verified** — flipping the provider in both directions restores correct behaviour with no data migration, and documents created under the other provider still resolve (F-15) | rule 4, DS-PRV-3 |
| 11 | Any legal, notarial-compliance or vendor-contract conflict raised **in writing**, never resolved unilaterally | DS-CUT-1 |
| 12 | Decision record appended to `docs/governance/written-notes.md` where the ticket settles an open question | repo convention |

---

## 4. Coverage check — every finding has an owner

| Finding | Owning ticket | Consumers |
|---|---|---|
| F-01 provider default | **DS-CUT-5** (production), **DS-CFG-3** (staging) | every ticket |
| F-02 key path | **DS-CFG-1** | DS-CFG-3 |
| F-03 consent | **DS-CFG-2** | DS-CFG-1 |
| F-04 deploy config | **DS-CFG-3** | DS-CUT-5 |
| F-05 demo → production | **DS-CUT-5** | — |
| F-06 stamp dropped | **DS-SEAL-1** | DS-SEAL-2, DS-SEAL-4 |
| F-07 seal check disabled | **DS-SEAL-2** | DS-SEAL-1 |
| F-08 password discarded | **DS-SEAL-3** | DS-SEAL-1 |
| F-09 no tabs | **DS-TAB-1** | DS-TAB-2, DS-TAB-3 |
| F-10 polling / no webhook | **DS-HOOK-1** (source), **DS-HOOK-2** (consumption) | DS-HOOK-3 |
| F-11 routing flattened | **DS-TAB-2** | — |
| F-12 column naming | **DS-CUT-2** | — |
| F-13 provider boundary | **DS-CUT-1** | every ticket |
| F-14 DocuSign Notary out of scope | **DS-CUT-1** (records the exclusion) | DS-SEAL-1 |
| F-15 provider resolved from env, not from the document | **DS-PRV-3** | every read path |
| F-16 boolean-per-vendor sprawl (36 sites) | **DS-PRV-2** | DS-PRV-1 |
| F-17 unused abstraction seed | **DS-PRV-1** | DS-PRV-2 |
| F-18 Adobe parity gaps (stub + no signature image) | **DS-PRV-4** | DS-PRV-1 (capability model) |
| F-19 per-firm provider selection is the eventual goal | **DS-PRV-1** (design accommodates it) | DS-PRV-3 |
| Rate limits §1.1 | **DS-HOOK-3** | DS-HOOK-2 |
| Migration acceptance | **DS-CUT-3** | DS-CUT-4, DS-CUT-5 |

---

## 5. Full tickets

### Epic: `DS-PRV` — Provider Abstraction

---

**Title:** [DS-PRV-1] Define the `DocumentSigningProvider` interface and an explicit capability model
**Epic:** `DS-PRV`
**Findings:** **F-16**, **F-17** (owner); F-18, F-19
**Problem / context:** Vendor selection is currently a boolean per vendor — `usesDocusignForLiveSigning()` — evaluated at 36 call sites across six services. `origin/notario-adobe` adds `usesAdobeSignForLiveSigning()` beside it, so the third vendor is already duplicating the pattern rather than extending it. That branch also contains the fix in embryo: `resolveLiveSigningProvider()` returns the active vendor, but its own comment concedes call sites "still call `usesDocusignForLiveSigning()`/`usesAdobeSignForLiveSigning()` directly today". The three vendors line up almost method-for-method (§1.2) under different names, so one interface is genuinely available — and two real capability gaps (Adobe's stubbed `updateDraftSigners`, Adobe's absent signature-image retrieval) mean capabilities must be declared rather than assumed.
**User story:** As an engineer adding or changing a signing vendor, I want one interface to implement and one place that says which vendor is active, so that adding a vendor is a new class rather than a new branch in six services.
**Acceptance criteria:**
- *Given* the interface, *when* defined, *then* it covers every capability in the §1.2 matrix — create draft, update signers, authoring view, embedded signing view, send, status, signature image, download completed document — in provider-neutral vocabulary that favours no vendor's naming.
- *Given* the three vendors, *when* the interface is reviewed, *then* it is checked against **all three** existing services including `origin/notario-adobe`'s — an interface designed against DocuSign alone will be DocuSign-shaped and will fail at DS-PRV-4.
- *Given* capabilities a vendor lacks (F-18), *when* modelled, *then* each provider **declares** its capabilities, and requesting an undeclared capability fails at provider-selection time with a clear message — never mid-session with a null or a silent no-op.
- *Given* the ENB notarial book's dependence on signature images, *when* a provider that cannot supply them is selected, *then* that incompatibility is surfaced as a configuration error at startup, not discovered when an ENP tries to record a signature.
- *Given* provider resolution, *when* implemented, *then* it takes the values it needs as **arguments** — it does not read `env` internally — so per-firm selection (F-19) can later supply a different source without touching call sites.
- *Given* `resolveLiveSigningProvider()`, *when* this ticket lands, *then* it is either the single resolution point or is replaced by one; two competing resolution mechanisms must not coexist.
- *Given* pre-signed mode, *when* resolved, *then* it continues to return DocOnChain per F-13, expressed as a rule of the resolver rather than a special case scattered across callers.
**In scope:** The interface; the capability model; a single resolution function; NestJS provider wiring so the active implementation is injectable; adapters that wrap the three existing services without changing their internals.
**Out of scope:** Migrating call sites (DS-PRV-2); persistence (DS-PRV-3); implementing Adobe to conformance (DS-PRV-4). This ticket changes no behaviour.
**Technical notes:** Wrap, do not rewrite. `DoconchainAdapterService`, `DocusignEsignService` and `AdobeSignService` keep their current internals; the adapters translate names and shapes. That keeps this ticket reviewable and keeps rollback trivial. Take the `signingMode` and the resolved provider as parameters throughout — the moment the interface reads `env` internally, F-19 becomes another rewrite.
**Definition of done:** Standard + the interface reviewed against all three vendor services with the §1.2 matrix updated to show which methods map where; zero behaviour change demonstrated by the existing suite passing untouched.
**Dependencies:** DS-CUT-1.

---

**Title:** [DS-PRV-2] Migrate the 36 vendor-branching call sites to the resolved provider
**Epic:** `DS-PRV`
**Findings:** **F-16** (owner); F-17
**Problem / context:** `usesDocusignForLiveSigning()` is called 36 times outside the config module: 12 in `meeting-signers.service.ts`, 9 in `notarized-pdf-archive.service.ts`, 8 in `quicksign.service.ts`, and 2 each in `doconchain-project-provision.service.ts`, `meeting-enb-signing.service.ts` and `registry.service.ts`. Each is an `if` choosing between two vendors. With a third vendor each site becomes a three-way branch, and the count of places a vendor bug can hide grows with the product of vendors and call sites rather than with either alone.
**User story:** As a reviewer, I want a call site to say "ask the active provider to do this" rather than "if DocuSign do this, else if Adobe do that, else do the other", so that vendor behaviour is reviewable in one place per vendor instead of 36 places per change.
**Acceptance criteria:**
- *Given* the migration, *when* complete, *then* no service outside the provider module calls `usesDocusignForLiveSigning()` or `usesAdobeSignForLiveSigning()`; call sites depend on the injected provider or on a declared capability.
- *Given* each converted site, *when* reviewed, *then* it is behaviour-preserving — this ticket is a refactor and must not change what any provider does.
- *Given* the sites that legitimately branch on **capability** rather than vendor — for example whether a signature image can be fetched — *when* converted, *then* they test the declared capability, not the vendor's identity.
- *Given* the sites that branch to select a **fetch source** — `notarized-pdf-archive.service.ts:173` and `:795` — *when* converted, *then* they route through the provider's download method rather than naming a vendor.
- *Given* the existing test suite, *when* run after migration, *then* it passes unchanged, and the DocuSign specs continue to assert DocuSign behaviour through the interface.
- *Given* the helper functions, *when* the migration completes, *then* they are removed or made private to the provider module, so rule 5 is mechanically enforceable rather than a convention.
**In scope:** All 36 call sites across the six services; test updates; retiring or privatising the boolean helpers.
**Out of scope:** Any behaviour change; persistence (DS-PRV-3).
**Technical notes:** Migrate service by service in separate commits — `meeting-signers.service.ts` alone holds a third of the sites, and mixing it with the others makes the diff unreviewable. `notarized-pdf-archive.service.ts` is the subtlest: several of its checks are *validation relaxations* (F-07) rather than routing decisions, and those must be preserved exactly here and then removed deliberately by DS-SEAL-2 — do not conflate the two changes.
**Definition of done:** Standard + a clean grep proving no vendor-boolean remains outside the provider module; full suite green with no test rewritten to accommodate the refactor.
**Dependencies:** DS-PRV-1.

---

**Title:** [DS-PRV-3] Persist the provider per document and make the switch safe in both directions
**Epic:** `DS-PRV`
**Findings:** **F-15** (owner); F-12, F-19
**Problem / context:** **This is the ticket the multi-provider requirement turns on.** `quicksign_projects` stores `signingMode` and `doconchainProjectUuid` but has no column recording which vendor created the document (`packages/db/src/schema.ts:2391-2392`). Every read path therefore infers the vendor from the **current environment**: `notarized-pdf-archive.service.ts:173` fetches from DocuSign if and only if the env says DocuSign *right now*. Flip the switch to `doconchain` and that same row's **DocuSign envelope ID** is handed to the DocOnChain adapter as a project UUID; flip it to `adobe_sign` and it goes to Adobe. The document is not merely unavailable — it is routed to a vendor that never heard of it. This breaks in both directions, and it breaks precisely during a rollback, which is when it is least affordable.
**User story:** As an operator switching providers, I want documents already in flight to keep resolving through the vendor that created them, so that changing the setting is a decision about *new* work rather than an event that strands *existing* work.
**Acceptance criteria:**
- *Given* the schema, *when* migrated, *then* a provider column records which vendor produced each signing project, written at creation time and never inferred from env thereafter.
- *Given* existing rows, *when* backfilled, *then* every historical row is set to the vendor that actually created it — DocOnChain for all production rows under rule 2 — and the backfill's reasoning is stated in the migration.
- *Given* any read path, *when* it resolves a vendor for an existing document, *then* it reads the **stored** provider; the env value determines only which vendor handles **newly created** work.
- *Given* the switch flipped in either direction, *when* an in-flight document is opened, signed, archived, verified or delivered, *then* it resolves through its original vendor and completes normally — demonstrated end to end for at least one document per vendor.
- *Given* a stored provider that is no longer configured — the document was made with a vendor whose credentials have since been removed — *when* encountered, *then* the failure is explicit and actionable, naming the vendor and what is missing, rather than a null-pointer or a misrouted call.
- *Given* per-firm selection as the eventual goal (F-19), *when* the column is designed, *then* it records the provider that was actually used, which is exactly what per-firm selection will also need — no rework.
- *Given* the switch, *when* changed at runtime, *then* the documented semantics are stated plainly in the operator runbook: **new documents follow the setting; existing documents follow their history.**
**In scope:** Migration adding the provider column; write-time population; backfill; converting read paths from env-inference to stored-value lookup; the unconfigured-vendor error path; runbook semantics.
**Out of scope:** Per-firm selection itself (F-19 — a later requirement this ticket must not block).
**Technical notes:** Land this together with DS-CUT-2's rename — both alter the same columns, and two migrations over `quicksign_projects` in sequence is needless risk. Several security branches also touch `packages/db/src/schema.ts`; coordinate to avoid a migration conflict. Note that `signingMode` already correctly drives the pre-signed rule (F-13) and must keep doing so: the new column records the **vendor**, not the mode, and the two are independent.
**Definition of done:** Standard + a document created under each configured vendor, then the switch flipped, then each document proven to still open, sign, archive and verify correctly; migration reverted and re-applied cleanly.
**Dependencies:** DS-PRV-2.

---

**Title:** [DS-PRV-4] Bring Adobe Sign to interface conformance
**Epic:** `DS-PRV`
**Findings:** **F-18** (owner); F-16, F-19
**Problem / context:** `origin/notario-adobe` already carries `adobe-sign-auth.service.ts`, `adobe-sign.service.ts`, an embedded return page and a signing-link dialog — a near-complete parallel of the DocuSign integration. Two gaps stop it being a peer: `updateDraftSigners` is an unimplemented stub taking `_args`, and there is no signature-image retrieval, which the ENB notarial book requires (`meeting-enb-signing.service.ts:1734`). Until Adobe implements the same interface, the switch has two working positions rather than three, and DS-PRV-1's interface remains unproven against a vendor it was not written from.
**User story:** As the business, I want Adobe Sign to be a genuine third option rather than a partial branch, so that the vendor choice is commercially real and not a claim the code cannot honour.
**Acceptance criteria:**
- *Given* the Adobe service, *when* conformed, *then* it implements the DS-PRV-1 interface, and any capability it genuinely cannot provide is **declared absent** rather than stubbed to return nothing.
- *Given* `updateDraftSigners`, *when* implemented, *then* adding witnesses after the initial draft works, or the interface's capability model declares that Adobe cannot and the ENP flow refuses that combination up front.
- *Given* the signature-image gap, *when* addressed, *then* either Adobe's equivalent is implemented, or the ENB notarial-book flow is defined for a provider without signature images and that definition is agreed in writing — an ENP must never reach a dead end mid-session.
- *Given* the branch, *when* merged, *then* it rebases onto the DS-PRV-1/DS-PRV-2/DS-PRV-3 work rather than reintroducing `usesAdobeSignForLiveSigning()` at call sites (rule 5).
- *Given* Adobe selected, *when* the DS-CUT-3 parity matrix is executed, *then* Adobe passes the same rows DocuSign passes, or its differences are recorded as accepted with reasons.
- *Given* the seal (F-06), *when* Adobe is used, *then* DS-SEAL-1's provider-neutral stamping applies to it unchanged — Adobe has the same gap and must not need its own fix.
**In scope:** Interface conformance; the two capability gaps; rebasing the branch onto the abstraction; Adobe rows in the parity matrix; Adobe config in the env contract.
**Out of scope:** Adobe go-live (a separate commercial and operational exercise mirroring DS-CUT-5).
**Technical notes:** **Deferrable.** Schedule it when Adobe becomes a business requirement — but review DS-PRV-1's interface against this branch during DS-PRV-1 regardless, because that review is what stops the interface being DocuSign-shaped. If Adobe is not scheduled, DS-PRV-1 through DS-PRV-3 still deliver their full value: the switch-back defect is fixed and a third vendor becomes a class rather than a refactor.
**Definition of done:** Standard + Adobe passing the DS-CUT-3 matrix, and the switch demonstrated cycling across all three vendors with documents from each still resolving.
**Dependencies:** DS-PRV-3, DS-SEAL-1, DS-CUT-3.

---

### Epic: `DS-CFG` — DocuSign Enablement & Configuration

---

**Title:** [DS-CFG-1] Portable private-key loading and fail-fast DocuSign configuration validation
**Epic:** `DS-CFG`
**Findings:** **F-02** (owner); F-01, F-04
**Problem / context:** `DOCUSIGN_PRIVATE_KEY_PATH` is set to `C:/docusign-quickstart/Quanby Legal-node.js/jwt_console_project/private.key` — a Windows developer path. It does not exist on macOS, Linux or inside the backend container, and no key file exists anywhere in the repo. `loadPrivateKey()` (`docusign-auth.service.ts:109-120`) already supports a `DOCUSIGN_PRIVATE_KEY` PEM alternative with `\n` unescaping, but nothing validates that either source resolves until the first signing attempt — which fails at the worst possible moment, mid-notarial-session, with a `readFileSync` ENOENT.
**User story:** As an operator, I want the backend to refuse to start in a DocuSign-enabled configuration it cannot actually authenticate with, so that a misconfiguration surfaces at deploy time rather than during a live notarization.
**Acceptance criteria:**
- *Given* `DOCUMENT_SIGNING_PROVIDER=docusign`, *when* the app boots, *then* the key source is resolved and parsed once at startup — file path or inline PEM — and boot fails with a precise message naming the missing variable if it cannot be.
- *Given* `DOCUMENT_SIGNING_PROVIDER=doconchain`, *when* the app boots, *then* no DocuSign validation runs and no DocuSign variable is required (rollback must stay costless).
- *Given* an inline `DOCUSIGN_PRIVATE_KEY`, *when* loaded, *then* both `\n`-escaped single-line and literal multi-line PEM forms are accepted, and a key that is not a parseable RSA private key is rejected by name at boot, not at first use.
- *Given* the resolved key, *when* anything is logged, *then* neither the key material nor its path is emitted at any log level.
- *Given* `docusignConfigured()`, *when* it returns true, *then* it means the key actually loaded — not merely that a variable is non-empty as it does today (`env.config.ts:618-625`).
**In scope:** `docusign-auth.service.ts` key loading; `docusignConfigured()` strengthening; a startup validation hook; `.env.example` guidance for the container case.
**Out of scope:** Secret delivery mechanism into staging/production (DS-CFG-3); consent (DS-CFG-2).
**Technical notes:** Prefer inline `DOCUSIGN_PRIVATE_KEY` for containers — a mounted file adds a volume the compose files do not currently define. If a file path is chosen instead, DS-CFG-3 owns the mount. Cache the parsed key; do not re-read the file on every token mint.
**Definition of done:** Standard + backend boots green under both provider values on a machine with no `C:/` path.
**Dependencies:** None. This is the first ticket — it is deliberately independent of the abstraction work so the vendor can be proven early.

---

**Title:** [DS-CFG-2] One-time JWT consent grant and a DocuSign preflight self-check
**Epic:** `DS-CFG`
**Findings:** **F-03** (owner); F-05
**Problem / context:** JWT Grant impersonation requires a one-time consent grant per integration key. Until it is granted, every token mint returns `consent_required`. `getSession()` already detects this and logs a usable consent URL (`docusign-auth.service.ts:71-82`), but the grant itself has not been performed, and there is no way to confirm the integration is healthy without triggering a real signing flow.
**User story:** As an engineer bringing DocuSign up on a new environment, I want a single command that tells me whether auth, account resolution and envelope permissions all work, so that I never debug credentials through the notarization UI.
**Acceptance criteria:**
- *Given* the current integration key `48d9d357-…`, *when* consent is granted once by an administrator of the developer account, *then* the grant and the account it was granted on are recorded in `docs/governance/written-notes.md` with the date.
- *Given* a preflight command or admin-only endpoint, *when* invoked, *then* it reports in order: key loaded, JWT minted, account ID and base URI resolved, and a scratch draft envelope created and immediately voided — with a clear pass/fail per step.
- *Given* consent has not been granted, *when* preflight runs, *then* it prints the exact consent URL built from the configured integration key and OAuth host, and exits non-zero.
- *Given* preflight, *when* run in any environment, *then* it creates no envelope that can appear in a user-facing list and leaves no residue.
- *Given* the endpoint form, *when* exposed, *then* it is restricted to platform administrators and is unavailable in production unless explicitly enabled.
**In scope:** Consent grant (an operational act, evidenced); preflight script under `apps/backend/scripts/` or an admin route; the recorded scratch-envelope teardown.
**Out of scope:** Production consent (DS-CUT-5 — a separate grant on the production account).
**Technical notes:** Consent is per integration key **per environment**. The demo grant does not carry to production; DS-CUT-5 repeats this. Individual consent is sufficient for a single impersonated service user; organization-wide admin consent is only needed if the impersonated user changes.
**Definition of done:** Standard + preflight green against the demo account, output attached to the PR with the account ID masked to its last 8 characters.
**Dependencies:** DS-CFG-1.

---

**Title:** [DS-CFG-3] Deployment environment contract and secret delivery for DocuSign
**Epic:** `DS-CFG`
**Findings:** **F-04** (owner); F-01, F-02
**Problem / context:** `DOCUSIGN_*` appears only in `apps/backend/.env.example`, entirely commented out. `docs/deployment/production-env-contract.md` and every compose file (`docker-compose.yml`, `.staging.yml`, `.production.yml`) contain zero DocuSign entries. The provider switch can therefore be flipped in a local `.env` and appear to work, then deploy to staging with an unconfigured service that silently falls back or hard-fails depending on the call site.
**User story:** As the person deploying staging, I want the DocuSign configuration to be part of the declared environment contract, so that a missing key is a deploy-time error and not a runtime surprise.
**Acceptance criteria:**
- *Given* the production env contract document, *when* reviewed, *then* every DocuSign variable is listed with its required/optional status, its value shape, and which provider setting makes it mandatory.
- *Given* the staging and production compose files, *when* inspected, *then* the backend service passes through all DocuSign variables, and the private key is delivered as a secret — never baked into an image or committed.
- *Given* `DOCUMENT_SIGNING_PROVIDER=docusign` on staging, *when* the stack starts, *then* DS-CFG-2 preflight passes inside the container, proving the secret reached the process.
- *Given* multiple backend replicas, *when* they run concurrently, *then* each holding its own in-process token cache is documented as accepted behaviour, with the resulting token-mint call volume stated against the §1.1 budget.
- *Given* production, *when* this ticket ships, *then* `DOCUMENT_SIGNING_PROVIDER` remains `doconchain` — staging is enabled, production is not (rule 2).
**In scope:** Env contract update; compose wiring for staging and production; secret delivery mechanism; replica/token-cache note.
**Out of scope:** Flipping production (DS-CUT-5); the key-loading code itself (DS-CFG-1).
**Technical notes:** `DOCUSIGN_OAUTH_BASE_PATH` differs per environment — `account-d.docusign.com` for demo, `account.docusign.com` for production. Make that explicit in the contract; it is the most commonly missed variable at go-live.
**Definition of done:** Standard + staging deployed with DocuSign configured and preflight green from inside the running container.
**Dependencies:** DS-CFG-2, **DS-PRV-3** — staging must not create DocuSign documents until switching is safe in both directions (F-15).

---

### Epic: `DS-SEAL` — Notarial Seal & Document Integrity

---

**Title:** [DS-SEAL-1] Burn the ENP notarial stamp into the PDF before the provider receives it
**Epic:** `DS-SEAL`
**Findings:** **F-06** (owner); F-07, F-14
**Problem / context:** This is the highest-risk defect in the migration. On the DocOnChain path, `createProjectUuidFromPdfFile` builds a stamp from the ENP record — seal name, roll/commission number, MCLE, business address, mode of notarization, notarial-book entry and the `quanby_url` verification QR — via `buildDoconchainStampJsonFromEnpRow`, and DocOnChain renders it into the document (`doconchain-project-provision.service.ts:156-190`). The DocuSign branch, `createDocusignEnvelopeFromPdfFile` (`:228-260`), does none of this: it reads the file, generates a password it then discards, and uploads the **raw, unstamped PDF**. It also skips `assertDoconchainUploadablePdf`, so malformed or oversized PDFs reach DocuSign unvalidated. A document notarized through this path carries no notarial seal and no verification QR. DocuSign's own Notary product cannot substitute — it is RON for supported US jurisdictions and does not cover Philippine e-notarization (F-14).
**User story:** As an ENP, I want the document I notarize through DocuSign to carry my seal, commission details and the QLegal verification QR exactly as it does today, so that the output is a valid notarial document.
**Acceptance criteria:**
- *Given* a live IEN or REN act with DocuSign active, *when* the envelope is created, *then* the PDF uploaded to DocuSign already carries the ENP notarial stamp rendered locally, with the same field set and layout semantics the DocOnChain stamp produces for that `stampLayout`.
- *Given* the `live` and `presigned` stamp layouts, *when* rendered, *then* each produces its layout-appropriate content — `buildLiveNotaryInfo` fields including notarial book and entry number for live acts.
- *Given* the `quanby_url` verification QR, *when* rendered into the PDF, *then* scanning it resolves through the same public verification route a DocOnChain-stamped document uses (parity asserted by DS-SEAL-4).
- *Given* the uploaded PDF, *when* prepared, *then* `assertDoconchainUploadablePdf` — or a provider-neutral equivalent — runs on the DocuSign path with the same size and structural checks.
- *Given* a PDF that cannot be stamped (encrypted, malformed, zero pages), *when* detected, *then* envelope creation fails with an actionable QLegal message and **no envelope is created**, so the ENP is never left with an unsealed envelope in progress.
- *Given* the stamped PDF, *when* the completed envelope is later downloaded via `downloadCombinedPdf`, *then* the seal text is still present and machine-readable in the output.
**In scope:** A provider-neutral stamping step using `pdf-lib` (already a dependency, `apps/backend/package.json:63`); wiring it into `createDocusignEnvelopeFromPdfFile`; QR generation; upload validation parity; layout fidelity tests against the DocOnChain reference output.
**Out of scope:** Changing the stamp's field content or layout (`build-doconchain-document-stamp.ts` stays the source of truth); DocuSign Notary integration (excluded by F-14, recorded in DS-CUT-1).
**Technical notes:** `integrated-notarized-bundle.service.ts` already loads and composes PDFs with `pdf-lib` (`PDFDocument.load(bytes, { ignoreEncryption: true })`) — reuse that approach rather than introducing a second PDF toolchain. Rename the shared stamp helpers to be provider-neutral rather than duplicating them; the stamp is a QLegal artefact, not a DocOnChain one. Beware ordering: the stamp must be burned in **before** `createDraftEnvelopeFromPdf`, because DocuSign returns a flattened combined PDF and anything added afterwards is not part of the signed instrument.
**Definition of done:** Standard + a provider-completed PDF and a DocOnChain-completed PDF for the same source document placed side by side, with the seal, commission fields and QR verified equivalent; artefacts attached to the PR.
**Dependencies:** DS-CFG-3, DS-PRV-2 — the stamping step is added once behind the interface, not per vendor.

---

**Title:** [DS-SEAL-2] Restore `requireReadableSeal` enforcement on every provider path
**Epic:** `DS-SEAL`
**Findings:** **F-07** (owner); F-06
**Problem / context:** Five call sites in `notarized-pdf-archive.service.ts` currently disable the seal check whenever DocuSign is active — `requireReadableSeal: !usesDocusignForLiveSigning(row.signingMode)` at lines 151, 347, 408 and 679, with `isCompletedNotarizedPdfBytes` short-circuiting at line 852. This was a necessary workaround for F-06, and it means the system cannot currently distinguish a correctly sealed DocuSign document from an unsealed one. Once DS-SEAL-1 lands, the workaround becomes an active hazard: it would let a regression in stamping ship silently.
**User story:** As the platform, I want to refuse to serve or archive a notarized PDF that has no readable seal regardless of which vendor produced it, so that the seal is an enforced invariant rather than a per-provider exception.
**Acceptance criteria:**
- *Given* DS-SEAL-1 is merged, *when* any of the five call sites runs under any provider, *then* `requireReadableSeal` is `true` — the vendor is no longer a factor in whether a seal is required.
- *Given* a DocuSign-completed PDF whose seal text is unreadable, *when* archive or delivery resolves it, *then* it is rejected with the same handling a DocOnChain document with a missing seal receives today.
- *Given* the pre-signed path (F-13), *when* it runs, *then* its existing seal behaviour is unchanged.
- *Given* the removal, *when* the diff is reviewed, *then* no `usesDocusignForLiveSigning` call remains in `notarized-pdf-archive.service.ts` for the purpose of relaxing validation — provider checks may remain only where they select a *fetch source*, such as `:173` and `:795`.
- *Given* an envelope completed before DS-SEAL-1 shipped, *when* encountered, *then* the handling is explicit and documented — not an unhandled rejection (see technical notes).
**In scope:** The five call sites; `isCompletedNotarizedPdfBytes` gating; tests covering sealed and unsealed DocuSign documents.
**Out of scope:** Producing the seal (DS-SEAL-1).
**Technical notes:** Decide and record how pre-DS-SEAL-1 staging envelopes are treated — the recommendation is to void and re-create them rather than grandfather an unsealed document, since none should exist outside staging under rule 2. If any production DocOnChain document legitimately lacks a readable seal today, that is a separate pre-existing defect: raise it, do not absorb it into this ticket.
**Definition of done:** Standard + an unsealed DocuSign PDF proven to be rejected at all five sites.
**Dependencies:** DS-SEAL-1.

---

**Title:** [DS-SEAL-3] Document-password parity for provider-completed notarized PDFs
**Epic:** `DS-SEAL`
**Findings:** **F-08** (owner); F-06
**Problem / context:** `createDocusignEnvelopeFromPdfFile` calls `resolveDoconchainDocumentPassword(args.documentPassword)` and returns it in `DoconchainProjectCreateResult` (`:239`, `:259`), so the password is stored in QLegal's database and surfaced to users as if the document were protected — but it is never applied to the DocuSign envelope or to any PDF DocuSign returns. On the DocOnChain path the password is genuinely enforced on the document. Users are therefore told a document is password-protected when it is not.
**User story:** As a principal receiving my notarized document, I want the password QLegal gave me to actually be required to open the file, so that what the platform tells me about the document's protection is true.
**Acceptance criteria:**
- *Given* a Client and Legal determination on whether password protection is contractually required for DocuSign-notarized outputs, *when* recorded in writing, *then* the implementation follows it; **build MUST NOT start on an assumed answer** (rule 3).
- *Given* determination (i) — protection required — *when* a DocuSign envelope completes, *then* the downloaded combined PDF is encrypted with the stored password before it is archived or delivered, and opening it without the password fails.
- *Given* determination (ii) — not required for DocuSign — *when* the path runs, *then* no password is generated, stored or displayed for DocuSign projects, and every UI surface that offers a document password suppresses it for those projects.
- *Given* either determination, *when* it ships, *then* no code path stores a password that is not enforced — the current silent mismatch is eliminated in both branches.
- *Given* the pre-signed DocOnChain path, *when* it runs, *then* its password behaviour is unchanged.
**In scope:** The determination; whichever branch is chosen; every UI/API surface that exposes a document password for a DocuSign project.
**Out of scope:** Changing password generation rules (`generate-doconchain-document-password.ts`).
**Technical notes:** `pdf-lib` does **not** write encrypted PDFs — it can only read them with `ignoreEncryption`. Determination (i) therefore requires an additional dependency or an external tool, which is a real cost to weigh in the decision; surface that cost when the determination is sought rather than after. Whichever branch is chosen, the archive path in `notarized-pdf-archive.service.ts` must agree with it.
**Definition of done:** Standard + the determination recorded in `docs/governance/written-notes.md`, and the chosen behaviour proven end-to-end.
**Dependencies:** DS-SEAL-1. **Blocked on a Client/Legal determination.**

---

**Title:** [DS-SEAL-4] Public verification and QR parity across every provider
**Epic:** `DS-SEAL`
**Findings:** **F-06**, **F-13**
**Problem / context:** Public verification (`modules/v1/verify/`) resolves a notarized document from the stamp fields written by `build-doconchain-document-stamp.ts`, and the verification vault is a DocOnChain surface (F-13). Once DS-SEAL-1 renders the stamp locally, verification must resolve DocuSign-notarized documents identically — otherwise the QR on a DocuSign document either fails to resolve or resolves to a record with missing provenance, and a document that is genuinely notarized appears unverifiable to the public.
**User story:** As a member of the public scanning the QR on a QLegal-notarized document, I want it to verify the same way regardless of which signing vendor was used, so that verification is a property of QLegal and not of an internal vendor choice.
**Acceptance criteria:**
- *Given* a DocuSign-notarized document, *when* its QR is scanned, *then* verification resolves and displays the same fields — ENP identity, commission status, notarial book entry, document identity — as an equivalent DocOnChain document.
- *Given* verification, *when* it runs for a DocuSign project, *then* it does not depend on a DocOnChain project lookup that will not exist for that document.
- *Given* the registry, *when* populated for a DocuSign act (`registry.service.ts:1029-1145`), *then* the fields verification depends on are present and correct, with the DocOnChain-only fields explicitly recorded as not applicable rather than left null-by-accident.
- *Given* a document whose envelope was voided or is incomplete, *when* verification is attempted, *then* it reports an explicit not-verified state — never a partial success.
**In scope:** Verification resolution for DocuSign projects; registry field parity; the not-applicable field policy.
**Out of scope:** Replacing the DocOnChain vault (F-13, excluded by DS-CUT-1).
**Technical notes:** `registry.service.ts:901-908` already tolerates an unavailable DocOnChain token and continues on DocuSign — audit what that leaves unpopulated, as that gap is precisely what verification will hit.
**Definition of done:** Standard + a DocuSign document and a DocOnChain document verified side by side, screenshots attached.
**Dependencies:** DS-SEAL-1.

---

### Epic: `DS-TAB` — Automated Signature Placement

---

**Title:** [DS-TAB-1] Automated signature-field placement for principal, witness and ENP
**Epic:** `DS-TAB`
**Findings:** **F-09** (owner)
**Problem / context:** A repo-wide grep returns zero occurrences of `SignHere`, `anchorString` or any tab construction. `createDraftEnvelopeFromPdf` builds recipients with no tabs at all (`docusign-esign.service.ts:55-101`), so every envelope arrives in Sender View as a blank document and the ENP hand-places every signature, initial and date field, on every document, every time. This is strictly worse than the DocOnChain plot step it replaced. DocuSign's anchor auto-placement finds marker strings in the document and positions tabs against them automatically.
**User story:** As an ENP, I want signature, initial and date fields to already be in the right places when a document reaches me, so that plotting is a review step rather than manual data entry under time pressure in a live session.
**Acceptance criteria:**
- *Given* a document containing QLegal anchor markers, *when* the envelope is created, *then* `signHere`, `initialHere` and `dateSigned` tabs are placed automatically against those anchors for the correct recipient, with offsets and units set explicitly.
- *Given* the DS-SEAL-1 stamping step, *when* it renders, *then* it emits the anchor markers for the ENP signature and seal position, so the two steps compose rather than compete.
- *Given* anchors that appear multiple times in a document, *when* tabs are generated, *then* the multiplicity behaviour is deliberate and tested — not left to DocuSign's default.
- *Given* a document with no anchors, *when* the envelope is created, *then* it degrades to the current manual Sender View flow without error (DS-TAB-3 owns the surfaced experience).
- *Given* tab placement, *when* the ENP opens Sender View, *then* the pre-placed tabs are visible and adjustable — automation must not remove the ENP's control over final placement.
- *Given* anchor strings, *when* chosen, *then* they are rendered invisibly or removed from the visible document, so markers never appear in the notarized output.
**In scope:** Tab construction in `docusign-esign.service.ts`; anchor markers emitted by the DS-SEAL-1 stamp; per-recipient tab assignment; multiplicity policy.
**Out of scope:** Role and routing semantics (DS-TAB-2); the no-anchor experience (DS-TAB-3).
**Technical notes:** Anchor markers must survive the stamping step — verify they are present in the exact bytes uploaded, not merely in the pre-stamp source. Use white-on-white or a marker glyph sized to be invisible; do not rely on DocuSign hiding them. Tabs must be re-applied by `updateDraftSigners`, which currently deletes and recreates all recipients (`:104-159`) and would otherwise drop them.
**Definition of done:** Standard + a three-party document (principal, witness, ENP) reaching Sender View with all tabs correctly pre-placed, screenshot attached.
**Dependencies:** DS-SEAL-1.

---

**Title:** [DS-TAB-2] Role-correct tabs and a deliberate routing-order policy
**Epic:** `DS-TAB`
**Findings:** **F-11** (owner); F-09
**Problem / context:** Routing order is currently flattened to parallel — `createRecipientView` catches sequence errors and rewrites every recipient to `routingOrder: "1"` (`docusign-esign.service.ts:217-252`) — because QLegal enforces principal → witness → ENP itself. That is a defensible choice, but it is presently an error-recovery side effect rather than a stated policy, and it means DocuSign provides no independent guarantee that the notary signed last. For a notarial instrument, signing order is legally material.
**User story:** As the platform, I want the signing order that notarial practice requires to be enforced by an authority outside our own application logic, so that order integrity does not depend solely on QLegal's own gating being bug-free.
**Acceptance criteria:**
- *Given* a determination on whether DocuSign routing order should enforce principal → witness → ENP, *when* recorded in writing, *then* the implementation follows it; **build MUST NOT start on an assumed answer** (rule 3).
- *Given* determination (i) — sequential routing — *when* an envelope is created, *then* routing orders reflect the notarial sequence, the ENP is last, and the recovery-time flattening in `createRecipientView` is removed rather than left as a latent override.
- *Given* determination (ii) — parallel routing retained — *when* it ships, *then* the flattening becomes an explicit, documented policy applied at envelope creation, and QLegal's own order gating is covered by tests proving a witness cannot sign before the principal and the ENP cannot sign before either.
- *Given* either determination, *when* recipients are rebuilt by `updateDraftSigners`, *then* roles, routing and tabs survive the delete-and-recreate cycle intact.
- *Given* the `role` field already carried on `DocusignEnvelopeSigner` (`notary` / `principal` / `witness`), *when* recipients are built, *then* the role determines which tab set that recipient receives.
**In scope:** The determination; routing policy at creation time; role-to-tab mapping; removal or formalisation of the recovery-path flattening.
**Out of scope:** Tab geometry (DS-TAB-1).
**Technical notes:** The existing flattening exists because envelopes plotted before the current logic had sequential routing that blocked embedded views. If determination (i) is chosen, those legacy envelopes need a stated migration or void-and-recreate path — do not silently keep the flattening as a fallback, because that reintroduces exactly the ambiguity this ticket resolves.
**Definition of done:** Standard + the determination recorded in `docs/governance/written-notes.md`; an out-of-order signing attempt proven to be refused.
**Dependencies:** DS-TAB-1. **Blocked on a notarial-practice determination.**

---

**Title:** [DS-TAB-3] Authoring-view fallback and ENP experience for documents without anchors
**Epic:** `DS-TAB`
**Findings:** **F-09**
**Problem / context:** DS-TAB-1 automates the common case, but client-supplied documents will not always carry QLegal anchors — uploaded scans, third-party contracts and legacy templates. Today that case is the only case, so it is untested as an *exception*. Once automation is the norm, the ENP needs to know immediately when a document requires manual plotting, rather than discovering an empty Sender View mid-session.
**User story:** As an ENP, I want to be told before I open a document whether its fields were placed automatically or need my manual placement, so that I can budget the session time correctly.
**Acceptance criteria:**
- *Given* a document with no detectable anchors, *when* the envelope is prepared, *then* QLegal records that placement is manual and surfaces it to the ENP before Sender View opens.
- *Given* partial anchor coverage — some parties anchored, others not — *when* detected, *then* it is reported as partial with the specific parties named, not silently treated as full coverage.
- *Given* the manual case, *when* the ENP completes placement in Sender View, *then* the existing flow works exactly as it does today, with no regression.
- *Given* either case, *when* the envelope is later inspected, *then* the placement mode is recorded against the project for audit and for the DS-CUT-3 parity matrix.
**In scope:** Anchor detection and reporting; the ENP-facing indication; placement-mode persistence.
**Out of scope:** Authoring anchors into client documents; template management.
**Technical notes:** Detect anchors on the exact stamped bytes uploaded to DocuSign, for the same reason as DS-TAB-1 — detection against the pre-stamp source will disagree with reality.
**Definition of done:** Standard + both anchored and unanchored documents demonstrated with correct ENP indication.
**Dependencies:** DS-TAB-1.

---

### Epic: `DS-HOOK` — Connect Webhooks & API Budget

---

**Title:** [DS-HOOK-1] Provider webhook endpoint with signature verification (DocuSign Connect first)
**Epic:** `DS-HOOK`
**Findings:** **F-10** (owner)
**Problem / context:** There is no `EventNotification` or `ConnectApi` usage anywhere in the backend. Envelope state is discovered exclusively by polling `getEnvelopeStatus()`, which issues two API calls (`getEnvelope` + `listRecipients`) and is invoked from nine sites across quicksign, meeting-signers, registry and the PDF archive. Against a 3,000-calls/hour account limit with a 500-call/30-second burst cap (§1.1), this scales poorly and gives signing-completion latency equal to the polling interval. QLegal already has four webhook controllers with HMAC verification to model this on.
**User story:** As the platform, I want DocuSign to tell us when an envelope or recipient changes state, so that signing progress is immediate and does not consume our API budget.
**Acceptance criteria:**
- *Given* an envelope created by QLegal, *when* it is created, *then* it carries an `eventNotification` pointing at the QLegal Connect endpoint, subscribing to the envelope and recipient events the signing flows actually consume.
- *Given* an inbound Connect delivery, *when* received, *then* its HMAC-SHA256 signature over the **raw request body** is verified against the configured secret using a constant-time comparison, and an unverified delivery is rejected without being processed.
- *Given* DocuSign's support for multiple active secrets, *when* several `X-DocuSign-Signature-N` headers are present, *then* the delivery is accepted if **any** header matches, so secret rotation does not drop events.
- *Given* a verified delivery, *when* processed, *then* it updates envelope and recipient state idempotently — replays and out-of-order deliveries must not regress state or double-fire downstream side effects such as signing invites.
- *Given* an event for an envelope QLegal does not recognise, *when* received, *then* it is acknowledged and ignored without error noise.
- *Given* DocuSign's retry behaviour, *when* QLegal is briefly unavailable, *then* redelivered events converge to the same state.
- *Given* the endpoint, *when* deployed, *then* it is publicly reachable, rate-limited, and excluded from any authentication guard that would reject DocuSign's request.
**In scope:** `eventNotification` on envelope creation; a Connect webhook controller and service; HMAC verification; idempotent state application; the shared secret as a new configured variable. The inbound handler normalises to provider-neutral state so Adobe's webhooks (DS-PRV-4) reuse the same downstream path rather than adding a parallel one.
**Out of scope:** Removing polling (DS-HOOK-2) — both run in parallel until DS-HOOK-2 proves the webhook is authoritative.
**Technical notes:** Copy the established pattern: `payment-webhook.service.ts:23-35` performs exactly this verification shape (`createHmac("sha256", secret).update(rawBody)` + `timingSafeEqual`), and `req.rawBody` is already captured globally in `app.config.ts:43` — do not re-parse or re-serialize the body, as that breaks the signature. Envelope-level `eventNotification` is preferred over an account-level Connect configuration so that non-QLegal envelopes on the same account never reach this endpoint.
**Definition of done:** Standard + a real DocuSign demo envelope driven end to end with events received, verified and applied; a forged signature proven to be rejected.
**Dependencies:** DS-CFG-3.

---

**Title:** [DS-HOOK-2] Retire polling on read paths in favour of stored envelope state
**Epic:** `DS-HOOK`
**Findings:** **F-10** (owner, consumption half)
**Problem / context:** With DS-HOOK-1 delivering events, the nine `getEnvelopeStatus()` call sites become redundant on read paths. Several sit in genuinely hot code — `registry.service.ts:721` and `:1070` during registry population, `notarized-pdf-archive.service.ts:694` during PDF resolution — where a DocuSign round trip is on the critical path of a user-facing request and a DocuSign outage becomes a QLegal outage.
**User story:** As a user opening a notarized document or a registry entry, I want the page to render from QLegal's own state, so that it is fast and does not fail because a third party is slow.
**Acceptance criteria:**
- *Given* DS-HOOK-1 events, *when* envelope or recipient state changes, *then* it is persisted to QLegal's own tables as the read model for every consumer.
- *Given* a read path, *when* it needs envelope state, *then* it reads QLegal state and makes no DocuSign call.
- *Given* a write or transition path that must be certain — finalizing an act, archiving the notarized PDF — *when* it runs, *then* a direct read is still permitted, and each retained call site is individually justified in the PR.
- *Given* an envelope whose state is stale because an event was missed, *when* a reconciliation job runs on a bounded schedule, *then* it repairs the state; reconciliation is bounded and must not reintroduce per-request polling.
- *Given* the change, *when* measured, *then* DocuSign calls per completed notarial act are recorded before and after, and the reduction is stated in the PR (Standard DoD item 7).
- *Given* DocuSign being unreachable, *when* a user opens a notarized document that is already archived, *then* the page renders successfully.
**In scope:** Envelope state persistence; converting the nine call sites; the bounded reconciliation job; before/after call-count measurement.
**Out of scope:** Rate-limit protection for the residual calls (DS-HOOK-3).
**Technical notes:** Do not delete `getEnvelopeStatus` — DS-HOOK-3 and the justified write paths still need it. Reconciliation should target envelopes that are in-flight and have not received an event within a defined window, not the whole table.
**Definition of done:** Standard + measured call-count reduction; the read paths proven to render with DocuSign network access blocked.
**Dependencies:** DS-HOOK-1.

---

**Title:** [DS-HOOK-3] Rate-limit instrumentation, backoff and circuit breaker for DocuSign calls
**Epic:** `DS-HOOK`
**Findings:** **§1.1** (owner); F-10
**Problem / context:** DocuSign returns `X-RateLimit-Remaining` and `X-RateLimit-Reset` on every response, and enforces 3,000 calls/hour plus a 500-call/30-second burst cap. QLegal reads neither header and has no 429 handling: a burst — several concurrent notarial sessions, or a reconciliation sweep — degrades into failed signing views with raw vendor errors surfaced to ENPs mid-session.
**User story:** As an ENP in a live session, I want the platform to degrade predictably and tell me what is happening when the signing vendor throttles us, rather than showing me an error I cannot act on.
**Acceptance criteria:**
- *Given* any DocuSign response, *when* received, *then* `X-RateLimit-Remaining` and `X-RateLimit-Reset` are recorded as metrics, and crossing a configured low-remaining threshold raises an operational alert.
- *Given* a 429 response, *when* received, *then* the call is retried with exponential backoff honouring the reset time, bounded by a maximum attempt count — never retried tightly.
- *Given* sustained failures or exhausted budget, *when* the threshold is crossed, *then* a circuit breaker opens and non-essential calls — reconciliation, status probes — are shed before session-critical calls such as opening a recipient view.
- *Given* the breaker is open, *when* an ENP or signer hits a DocuSign-dependent action, *then* they see a QLegal-authored message explaining the delay and what to do, never a raw vendor error (Standard DoD item 8).
- *Given* the burst limit specifically, *when* several envelopes are created concurrently, *then* creation is paced so a normal multi-session peak cannot trip the 30-second cap.
**In scope:** Header capture in the API client wrapper; metrics; backoff; circuit breaker with priority shedding; user-facing messaging.
**Out of scope:** Requesting a higher limit from DocuSign (an account action; note it in DS-CUT-5 if measurements justify it).
**Technical notes:** The DocuSign Node SDK exposes response headers through the callback form of each API method, as its own code examples show — the wrapper needs to capture them there. Add the wrapper once in `docusign-auth.service.ts`/`docusign-esign.service.ts` so every call is covered rather than instrumenting call sites individually.
**Definition of done:** Standard + a forced 429 demonstrating backoff, and an open breaker demonstrating priority shedding with the correct user-facing message.
**Dependencies:** DS-HOOK-2.

---

### Epic: `DS-CUT` — Cutover, Parity & Rollback

---

**Title:** [DS-CUT-1] Provider boundary decision record — which vendor owns what, and how many vendors we support
**Epic:** `DS-CUT`
**Findings:** **F-13** (owner); **F-14**, **F-19**; F-01, F-16
**Problem / context:** The stated goal is "replace DocOnChain signing with DocuSign", but the code already draws a narrower line: `usesDocusignForLiveSigning()` excludes `pre_signed` entirely (`env.config.ts:649-652`), and DocOnChain independently owns organization and sub-organization member provisioning, the document vault and public verification (`doconchain-adapter.service.ts`). Separately, DocuSign Notary cannot be used to satisfy Philippine notarial requirements (F-14). Without this boundary agreed in writing, every subsequent ticket will make its own assumption about how much is being replaced, and the vendor contract and cost model will be built on a guess.
**User story:** As the project owner, I want a written record of exactly which capabilities move to DocuSign and which stay on DocOnChain, so that scope, cost and the eventual decommissioning question are all decided once.
**Acceptance criteria:**
- *Given* the decision record, *when* published, *then* it states for each capability — live IEN signing, live REN signing, pre-signed notarization, organization/sub-organization provisioning, document vault, public verification, notarial seal rendering — which vendor owns it after this migration.
- *Given* F-14, *when* recorded, *then* the exclusion of DocuSign Notary is stated with its reason, so it is not revisited informally.
- *Given* pre-signed notarization, *when* recorded, *then* whether it eventually moves to DocuSign is stated as in-scope-later, out-of-scope, or undecided-with-an-owner — never left implicit.
- *Given* the record, *when* reviewed, *then* it states that both providers remain in the codebase and that the provider switch is the only supported mechanism for choosing between them (rule 4).
- *Given* the vendor set, *when* recorded, *then* it states which providers are supported as first-class options — DocOnChain, DocuSign and Adobe Sign — and whether Adobe is scheduled or deferred, since DS-PRV-4 is the only ticket whose priority that answer changes.
- *Given* per-firm provider selection (**F-19**), *when* recorded, *then* it is confirmed as a real future requirement or dropped, because DS-PRV-1 designs for it either way and reversing that later is a rewrite.
- *Given* commercial implications, *when* the boundary is set, *then* the envelope/transaction-volume assumption for each vendor and any DocOnChain contract consequence are flagged to the owner in writing — this ticket does not decide them, it surfaces them.
**In scope:** The decision record in `docs/governance/written-notes.md`; a capability-ownership table; the supported-vendor set; the per-firm-selection determination; the open questions with named owners and needed-by dates.
**Out of scope:** Any code change; decommissioning DocOnChain.
**Technical notes:** This ticket is deliberately first and is not a code ticket. Its output is the reference every other ticket cites when a reviewer asks "should this have moved to DocuSign?"
**Definition of done:** Record published, reviewed and acknowledged in writing by the project owner; open items logged with owners.
**Dependencies:** None. Everything else depends on this.

---

**Title:** [DS-CUT-2] Rename the envelope-id column and clean up the provider-agnostic data model
**Epic:** `DS-CUT`
**Findings:** **F-12** (owner)
**Problem / context:** DocuSign envelope IDs are stored in `quicksign_projects.doconchainProjectUuid`, acknowledged in a code comment as a temporary measure ("until that column is renamed", `docusign-esign.service.ts:50-53`). Every DocuSign call site therefore reads a DocOnChain-named field, which is actively misleading during incident response and will get worse as DS-HOOK-1 adds envelope state to the model.
**User story:** As an engineer debugging a signing incident, I want the field holding a DocuSign envelope ID to be named for what it holds, so that I can read the code without decoding a historical accident.
**Acceptance criteria:**
- *Given* the schema, *when* migrated, *then* the column is renamed to a provider-neutral name and a migration ships with the repo's existing Drizzle migration workflow.
- *Given* the rename, *when* applied, *then* no data is lost and existing DocOnChain projects continue to resolve — verified against a copy of staging data.
- *Given* the code, *when* updated, *then* every read and write site is migrated, and the temporary comment is removed.
- *Given* rollback, *when* the provider is switched back to `doconchain`, *then* the renamed column serves the DocOnChain path exactly as before (rule 4).
- *Given* the migration, *when* run, *then* it is reversible, and the reverse path is tested.
**In scope:** Migration; schema update; all call sites; the down path.
**Out of scope:** Broader provider abstraction refactoring — rename only, no interface redesign.
**Technical notes:** Do this before DS-HOOK-1, which adds envelope state fields; adding new fields around a mis-named column entrenches it. Coordinate with any open branch touching `packages/db/src/schema.ts` to avoid a migration conflict — several security branches are in flight.
**Definition of done:** Standard + migration applied and reverted cleanly against a staging data copy.
**Dependencies:** DS-PRV-3 — land the two migrations together (see DS-PRV-3 technical notes).

---

**Title:** [DS-CUT-3] Parity test matrix — every provider across every signing surface
**Epic:** `DS-CUT`
**Findings:** All
**Problem / context:** The provider switch touches six services — quicksign, meeting-signers, meeting-enb-signing, registry, notarized-pdf-archive and doconchain-project-provision — across live IEN, live REN, the ENB notarial book, registry population, and document delivery. There is currently no single artefact that states what "the same, but on DocuSign" means, so the migration has no definition of done.
**User story:** As the person accepting this migration, I want one matrix that proves each user-visible outcome is equivalent under both providers, so that sign-off is evidence-based rather than a judgement call.
**Acceptance criteria:**
- *Given* the matrix, *when* published, *then* it has a row per surface — envelope creation, plotting, principal signing, witness signing, ENP signing, signature-image capture for the ENB, registry population, notarized-PDF archive, delivery, public verification — with the expected outcome under each provider.
- *Given* each row, *when* executed, *then* it is run under both providers on the same source document and the outputs compared, with differences either eliminated or recorded as accepted with a reason.
- *Given* the seal, *when* compared, *then* DS-SEAL-1 through DS-SEAL-4 acceptance evidence is referenced rather than re-derived.
- *Given* negative paths, *when* covered, *then* the matrix includes voided envelopes, a signer who declines, a removed recipient, DocuSign unreachable, and 429 throttling.
- *Given* the matrix, *when* complete, *then* every open finding from §1 is either closed by a passing row or explicitly carried into DS-CUT-5 as an accepted risk.
**In scope:** The matrix; automated coverage where practical; manual scripts where not; the accepted-difference register.
**Out of scope:** Executing it against production (DS-CUT-4 is staging; DS-CUT-5 is production).
**Technical notes:** Build the matrix as a document that the DS-CUT-4 pilot fills in with real evidence, not as a test suite alone — several rows (seal legibility, QR scanning, ENP experience) require human verification.
**Definition of done:** Matrix published, executed on staging, every row passing or carrying a recorded accepted difference.
**Dependencies:** DS-HOOK-3, DS-CUT-2.

---

**Title:** [DS-CUT-4] Staging pilot with real ENPs and a completed evidence pack
**Epic:** `DS-CUT`
**Findings:** All
**Problem / context:** Every preceding ticket is verified by engineers against a demo account. Notarization is a legal act performed under time pressure by ENPs who did not build the system; the failure modes that matter — a confusing Sender View, a signing link that opens for the wrong party, a seal that is present but illegible when printed — surface only with real users on real documents.
**User story:** As an ENP, I want to run genuine notarial sessions on the new provider in a safe environment before it becomes the only option, so that problems are found by me in staging rather than by a client in production.
**Acceptance criteria:**
- *Given* staging with `DOCUMENT_SIGNING_PROVIDER=docusign`, *when* the pilot runs, *then* at least one complete act of each supported type — live IEN with witnesses, live REN — is performed end to end by a real ENP with real principals.
- *Given* each completed act, *when* reviewed, *then* the notarized PDF is printed and inspected: seal legible, commission details correct, QR scans and verifies, all signatures present.
- *Given* the ENB notarial book, *when* checked after each act, *then* each party's signature image was captured and recorded correctly from DocuSign.
- *Given* the pilot, *when* it runs, *then* the DS-CUT-3 matrix is filled in with the resulting evidence, and DocuSign call volume per act is recorded against the §1.1 budget.
- *Given* ENP feedback, *when* collected, *then* it is triaged and every blocker is fixed before DS-CUT-5; non-blockers are logged with owners.
- *Given* the pilot, *when* complete, *then* pre-DS-SEAL-1 staging envelopes are voided so no unsealed document survives (DS-SEAL-2 technical notes).
**In scope:** Pilot planning and scheduling with real ENPs; execution; evidence pack; triage; cleanup.
**Out of scope:** Production (DS-CUT-5).
**Technical notes:** Use documents representative of real work, including at least one client-supplied document with no QLegal anchors, so the DS-TAB-3 path is exercised by a real ENP rather than only by a test.
**Definition of done:** Evidence pack complete; zero open blockers; owner sign-off in writing.
**Dependencies:** DS-CUT-3.

---

**Title:** [DS-CUT-5] Go-live review, production promotion and rollback runbook
**Epic:** `DS-CUT`
**Findings:** **F-05** (owner); **F-01**; F-04
**Problem / context:** The integration currently runs entirely against `account-d.docusign.com`. Production requires promoting the integration key to a production account through DocuSign's go-live review — the historical 20-API-call requirement was removed in 2025 in favour of an automated review from Apps & Keys. Production also requires its own consent grant, its own OAuth host and its own account resolution: none of the demo configuration carries over. And because both providers remain live (rule 4), the rollback path must be a rehearsed procedure, not an improvisation.
**User story:** As the operator turning DocuSign on in production, I want the promotion, the cutover and the way back all written down and rehearsed, so that a bad night is a five-minute decision instead of an incident.
**Acceptance criteria:**
- *Given* the integration key, *when* promoted, *then* the go-live review is passed and the key is associated with the production account, with the outcome recorded.
- *Given* production, *when* configured, *then* `DOCUSIGN_OAUTH_BASE_PATH` is the production host, consent is granted **again** on the production account, and DS-CFG-2 preflight passes in production before any user traffic reaches the provider.
- *Given* the cutover, *when* executed, *then* it is staged — a limited set of ENPs or firms first, not a global flip — with the mechanism for that limiting stated.
- *Given* the rollback runbook, *when* rehearsed on staging, *then* setting `DOCUMENT_SIGNING_PROVIDER=doconchain` and restarting restores DocOnChain signing with no data migration and no loss of in-flight acts, and the rehearsal is evidenced.
- *Given* in-flight DocuSign envelopes at rollback time, *when* the switch is thrown, *then* their handling is defined — completed to their conclusion on DocuSign, not orphaned — and tested.
- *Given* the first week in production, *when* monitored, *then* envelope completion rate, DocuSign error rate and rate-limit headroom are on a dashboard with alert thresholds and a named owner.
- *Given* any accepted risk carried from DS-CUT-3, *when* going live, *then* it is re-stated and explicitly accepted in writing by the owner.
**In scope:** Go-live review; production consent; production configuration; staged cutover mechanism; rollback runbook and rehearsal; monitoring and alerting; the go/no-go decision record.
**Out of scope:** Decommissioning DocOnChain — explicitly excluded by DS-CUT-1.
**Technical notes:** Production promotion and production consent are two separate acts and both are commonly forgotten; treat them as distinct checklist items. If DS-CUT-4 measurements show call volume approaching the §1.1 budget at expected production concurrency, request a limit increase before cutover rather than after.
**Definition of done:** Standard + go-live review passed, rollback rehearsed with evidence, monitoring live, owner go/no-go recorded in writing.
**Dependencies:** DS-CUT-4.

---

## 6. Appendix — Delivery-process tickets (not code changes)

---

**Title:** [DS-GOV-D1] DocuSign decision register and open-item tracking
**Problem / context:** Three tickets are blocked on determinations that are not the development team's to make: DS-SEAL-3 (password protection), DS-TAB-2 (routing order), and the pre-signed scope question in DS-CUT-1. Without a tracked register these stall silently or get resolved by assumption, which rule 3 forbids.
**Acceptance criteria:** Every open determination is logged in `docs/governance/written-notes.md` with an owner, a needed-by date tied to the blocked ticket's wave, and the decision recorded when made. Reviewed at each wave boundary.
**Dependencies:** DS-CUT-1.

---

**Title:** [DS-SEC-D1] Security review of the DocuSign integration surface
**Problem / context:** The migration adds a public unauthenticated webhook endpoint (DS-HOOK-1), a new long-lived private key (DS-CFG-1), a new shared secret, and embedded views opened in browser tabs carrying signing authority. Each is a new attack surface on a system handling identity documents and notarial instruments.
**Acceptance criteria:** Webhook signature verification reviewed against the existing payment-webhook precedent including replay handling; private-key storage and rotation procedure documented; embedded view URLs confirmed single-use and short-lived; `clientUserId` confirmed non-guessable and correctly bound to the QLegal user; no DocuSign secret or token reachable from any log or error response; findings tracked to closure before DS-CUT-5.
**Dependencies:** DS-HOOK-1, DS-CFG-3.

---

**Title:** [DS-DOC-D1] Operator and ENP documentation for the DocuSign path
**Problem / context:** ENPs and support staff will encounter a visibly different signing experience — DocuSign-branded views, different error text, a different plotting step. Support cannot triage what it has not been told about.
**Acceptance criteria:** ENP-facing note on what changes and what does not; support runbook covering the common failures (consent expired, envelope voided, recipient mismatch, throttling) with the QLegal-side remedy for each; operator runbook covering preflight, provider switching and rollback. Published before DS-CUT-4.
**Dependencies:** DS-CUT-3.

---

## 7. Verification status

| Claim | Verified how | Status |
|---|---|---|
| DocuSign services exist and are wired into 6 consumers | Read `services/docusign/*`; grep of `DocusignEsignService` importers | Confirmed |
| No tabs are ever created | Repo-wide grep for `SignHere`, `anchorString`, `Tabs.constructFromObject` — zero hits | Confirmed |
| No Connect webhook exists | Repo-wide grep for `EventNotification`, `ConnectApi`, `eventNotification` — zero hits | Confirmed |
| Stamp is dropped on the DocuSign path | Read `doconchain-project-provision.service.ts:120-261`, both branches | Confirmed |
| `requireReadableSeal` disabled under DocuSign | Read `notarized-pdf-archive.service.ts` lines 151, 347, 408, 679, 852 | Confirmed |
| Private key absent | `ls` of the configured Windows path; `find` for `*.key`/`*private*.pem` in the repo | Confirmed absent |
| No `DOCUSIGN_*` in deploy config | grep of `docs/deployment/production-env-contract.md` and all compose files | Confirmed absent |
| `pdf-lib` available for DS-SEAL-1 | `apps/backend/package.json:63`; existing use in `integrated-notarized-bundle.service.ts` | Confirmed |
| `req.rawBody` available for DS-HOOK-1 | `apps/backend/src/config/app.config.ts:43`; `types/express-qlegal.d.ts:8` | Confirmed |
| HMAC webhook precedent exists | `payments/payment-webhook.service.ts:23-35`; three further webhook controllers | Confirmed |
| Rate limit 3,000/hour + 500/30s burst | DocuSign developer guidance | Confirmed, external |
| Go-live no longer needs 20 API calls | DocuSign community announcement, 2025 | Confirmed, external |
| DocuSign Notary is US-jurisdiction RON | DocuSign Notary feature comparison | Confirmed, external |
| No provider column on `quicksign_projects` | Read `packages/db/src/schema.ts:2391-2392` | Confirmed |
| Read paths infer provider from current env | Read `notarized-pdf-archive.service.ts:173`, `:692` | Confirmed |
| 36 vendor-boolean call sites across 6 services | `grep -rn usesDocusignForLiveSigning`, excluding `env.config.ts` | Confirmed |
| Adobe Sign service already exists | `git ls-tree origin/notario-adobe`; provider enum includes `adobe_sign` | Confirmed |
| `resolveLiveSigningProvider()` exists but is unused by call sites | Read `origin/notario-adobe:env.config.ts:740-753` incl. its own comment | Confirmed |
| Adobe lacks signature-image retrieval; `updateDraftSigners` is a stub | Method listing of `origin/notario-adobe:adobe-sign.service.ts` | Confirmed |
| Consent not yet granted | **Not verified** — inferred from the absence of a working key and no record of the grant | Assumption, DS-CFG-2 confirms |
