# D-02 — Technical Architecture Document

**Deliverable:** D-02 · **Owner:** GOV-1 · **Milestone:** M0 · **Version:** 1.0 (2026-08-27)
**TOR:** TS-01..TS-05; Sec. 3.5; Annex C
**Status:** Submitted for Client approval. **This document is binding once approved** — later tickets
implement it rather than re-deciding it.

TOR D-02 requires this document to fix six things: app architecture, state management, navigation model, API
integration approach, offline strategy, and security design. Each has a section below, and each names the
ticket that implements it so ownership is unambiguous.

> **What this document is not.** It does not design screens (Annex A / A-2 and DSG-1 do that), and it does
> not decide anything listed in Annex E. Where an architectural choice depends on an unconfirmed input, the
> section says so and points at `open-items.md` rather than assuming a value.

---

## 1. Decisions fixed by separate records

The TS decisions have their own records so they can be cited and superseded individually:

| Decision | Status | Record |
|---|---|---|
| TS-01 — single Flutter codebase in the monorepo | Accepted | [`decisions/TS-01-flutter-single-codebase.md`](decisions/TS-01-flutter-single-codebase.md) |
| TS-02 — iOS 15.0 / Android API 26 minimums | Accepted | [`decisions/TS-02-platform-targets.md`](decisions/TS-02-platform-targets.md) |
| TS-03 — device test matrix | **Blocked** (open item #4) | [`decisions/TS-03-device-matrix.md`](decisions/TS-03-device-matrix.md) |
| TS-04 — orientation policy | **Proposed**, awaiting approval | [`decisions/TS-04-orientation-policy.md`](decisions/TS-04-orientation-policy.md) |
| TS-05 — `/api/v1` published contracts only | Accepted | [`decisions/TS-05-api-v1-only.md`](decisions/TS-05-api-v1-only.md) |

---

## 2. App architecture (TS-01)

**Shape:** feature-first, three layers per feature, with a shared spine that features consume and never
re-implement.

```
apps/mobile/lib/
├── main.dart                  bootstrap: env, DI container, error zone, root ProviderScope
├── app.dart                   MaterialApp.router; FND-1 theme; FND-2 text-scale; FND-4 support wrapper
├── core/
│   ├── theme/                 FND-1 — design tokens, type scale, component themes
│   ├── navigation/            NAV-1 — route registry (FR-NAV-07), guards, route shell
│   ├── l10n/                  LOC-1 — string catalogue, locale engine, PH formats
│   ├── a11y/                  FND-3 — semantics defaults, motion policy, feedback service
│   ├── errors/                FND-6 — failure taxonomy, error mapper, timeout service (SF-23)
│   └── observability/         OBS-1 — event dictionary, vendor-agnostic sink
├── shared/
│   └── widgets/               FND-1 component library (incl. confirmation dialog, signature control, nav bar)
├── features/<feature>/
│   ├── data/                  repositories + models generated against @repo/contracts
│   ├── domain/                entities and use cases where a feature earns them
│   └── presentation/          providers, screens, widgets
└── services/
    ├── api/                   Dio client, interceptors, /api/v1 base
    ├── storage/               secure storage (Keychain/Keystore) + app-private cache
    └── notifications/         NOT-1 push + local
```

**The rule that matters.** `core/` and `shared/` are the spine described in DOMAIN-MODEL: built once by the
FND/LOC/OBS/NAV/AUTH tickets, consumed by every feature. A feature that re-implements a spine capability —
its own signature pad, its own timeout warning, its own error strings — is a defect, not a shortcut. This is
what makes the FR-GEN-11 automated measurement check and the FND-4 route-registry audit possible at all.

**Dependency direction:** `features → core/shared → services`. Nothing in `core/` imports a feature.

---

## 3. State management

**Riverpod 3 with code generation** (`flutter_riverpod`, `riverpod_annotation`, `riverpod_generator`),
already present in `pubspec.yaml`. Immutable state via `freezed`; JSON via `json_serializable`.

| Concern | Mechanism |
|---|---|
| Server data | `AsyncNotifier` per repository; `AsyncValue` carries loading/error/data so FND-6's shared loading and error surfaces have one shape to render (FR-GEN-05, FR-GEN-09) |
| Session | A single `AuthNotifier` owned by AUTH-1; every guarded route reads it, nothing else reads the token store directly (SEC-02) |
| Onboarding progress | Server-derived (FR-ON-RES-01), owned by ONB-11; the client caches but never becomes the source of truth |
| User preferences | Text scale (FND-2), locale (LOC-1), haptics/sound (FND-3) — persisted, applied app-wide at the root |
| Ephemeral UI | Local widget state; never promoted to a provider |

**Why generation.** `riverpod_lint` + `custom_lint` catch provider misuse at analysis time. Given that the
Standard DoD forbids new analyzer warnings on every ticket, lint-detectable state bugs are cheaper than
review-detectable ones.

**Rebuild discipline is a performance requirement, not a preference.** PERF-02 sets ≤ 300 ms perceived
navigation and PERF-03 sets 60 fps on a 3 GB device. Providers are scoped to the narrowest subtree that needs
them; `select()` is used for field-level watches.

---

## 4. Navigation model

**`go_router` with a declarative, centrally registered route table.** Implemented by **NAV-1**, which owns
the route registry (FR-NAV-07).

- **One registry, published.** Every screen is a registered route with a stable name. FND-4's support-coverage
  audit and SUP-1's contextual-help mapping key off it, which is what makes "help on 100% of screens"
  (AC-F-06) a *check* rather than an assumption. **A screen missing from the registry is a defect, not an
  exemption.**
- **The route shell carries the cross-cutting wrappers.** FND-4's support affordance and FND-3's semantics
  defaults attach at the shell, so a new screen inherits them by construction. Per-screen help buttons are
  prohibited — they are how coverage gaps get hidden.
- **Guards, not screen-level checks.** Redirects handle: no session → onboarding/sign-in; maintenance
  kill-switch → OPS-1 maintenance screen (FR-GEN-10); forced update → OPS-1 (NFR-REL-02); incomplete
  onboarding → resume at the server-derived step (FR-ON-RES-01).
- **Intent routing is a contract, not a branch.** ONB-3 records the intent server-side and owns the routing
  contract; ONB-10's destination derives from it — (a) → REQ-1, (b) → SGN-1, (c) → INV-1, (d) → NAV-1
  browse-only with verification deferred. NAV-1, SGN-1 and INV-1 are consumers. AC-F-08 requires an
  integration test exercising **all four** destinations.
- **Deep links.** Universal Links / App Links and their association files are set up by **ONB-6 in Wave 1**,
  not at submission time, and reused by AUTH-3 recovery and INV-1 invitations. Deferred deep links must
  survive install → onboarding → resolution (FR-ON-RES-05).
- **Back is a component, not a per-screen widget** (FR-GEN-04, SF-21): large, labelled, never discards
  entered data.

---

## 5. API integration approach (TS-05, INT-01)

**Transport.** Dio, one configured client (`services/api/api_client.dart`), base URL injected per environment
at build time (TS-08). Only `/api/v1` published contracts — see [`TS-05`](decisions/TS-05-api-v1-only.md) for
the prohibition on dev-only routes and the endpoints it names.

**Contract fidelity.** `packages/contracts/src/modules/v1/` is the source of truth. Dart request/response
models are written to match it, and a contract change is a coordinated change — not something the client
absorbs with a lenient parser.

**Interceptor chain**, in order, each owned by exactly one ticket:

| Order | Interceptor | Owner | Responsibility |
|---|---|---|---|
| 1 | Correlation | OBS-1 | Attaches a request ID; carried into crash reports for support triage |
| 2 | Auth | AUTH-1 | Session credential attachment and refresh; the **only** code that touches the token store |
| 3 | Connectivity | FND-6 | Fails fast when offline with a typed failure, so screens never render a raw socket error |
| 4 | Error mapping | FND-6 | Maps status + contract error body → typed failure → plain-language copy. **No raw codes, stack traces or provider messages reach the user** (FR-GEN-05); a support-referenceable code may appear in small text |
| 5 | Retry | FND-6 | Idempotent GETs only, bounded backoff. **Payment calls are never auto-retried** (NFR-OFF-07) and REQ-2 carries a client-side duplicate-submit guard |

**Realtime.** Socket.IO on the `/events` namespace (INT-05) for session state, messages and the maintenance
banner. LiveKit for media (INT-04) via `POST /v1/sessions/join-token`.

**Uploads.** Multipart to `POST /api/v1/files/*`, chunked and resumable. DOC-1's rule is that connectivity
loss **pauses** an upload — it never restarts the capture (NFR-OFF-02).

**Sec. 3.5 gaps.** Bearer auth, mobile MFA, push infrastructure and native KYC invocation are not available
today. Each has a specified client-side interface and a risk-register entry (R-01..R-04). **None is worked
around client-side** — storing raw credentials to replay sign-in is named by the TOR as unacceptable and is
prohibited here.

---

## 6. Offline strategy (NFR-OFF-01..07)

**Owned by FND-6**, which provides the connectivity service, typed failures and shared surfaces. Feature
tickets consume it.

**Principle: degrade, never dead-end.** SF-26 prohibits dead-end screens; every failure state offers retry,
an alternative route, or human help.

| Must work offline | Owner | How |
|---|---|---|
| Document list and statuses (FR-DOC-09) | DOC-2 | Last-synced list from app-private encrypted cache, with an explicit "last updated" stamp |
| Downloaded notarized documents (FR-DEL-05) | DEL-1 | Encrypted app-private storage; purged on sign-out; retention per open item #14 |
| Previously retrieved help (FR-SUP-07) | SUP-1 | Cached help content |
| Hotline number, dialable (NFR-OFF-04) | FND-4 | Bundled with the app, never fetched at point of need |

**Connectivity is a first-class state, not an exception.** A persistent, non-alarming indicator; queued
actions state plainly what will happen when connectivity returns; uploads resume rather than restart.

**Timeouts (SF-23) are FND-6's alone.** No step timeout under 5 minutes anywhere. Longer security timeouts
warn *before* expiry, offer one-tap "I need more time", and preserve entered data (AC-A-09). AUTH-2, ONB-6
and ONB-9 consume this; none re-implements it.

**Poor-connection video (NFR-OFF-05).** VID-1 warns before join and offers audio-only fallback where
supported, rather than letting a session fail mid-notarisation.

---

## 7. Security design (SEC-01..16)

**Implemented across AUTH-1 (session), ONB-7 (consent), VID-2 (capture protection), SET-1 (rights) and
OBS-1 (telemetry hygiene); audited by HRD-1 at M2 and HRD-2 at final.** See the RTM for per-requirement
ownership.

| Area | Design |
|---|---|
| Transport | TLS 1.2+ with certificate pinning (SEC-01). Pin rotation is a release-managed change — REL-1 owns the runbook |
| Credentials at rest | Keychain / Keystore-backed encrypted storage **only** (SEC-02). No tokens in shared preferences, logs, or crash payloads |
| Caches | App-private and encrypted; purged completely on sign-out (SEC-05). Retention limit per open item #14 |
| Session lifecycle | Expiry returns the user to prior context with data preserved (FR-AU-04) — a security timeout is a resumable interruption, not data loss |
| Biometrics | Convenience unlock only. **Never** notarial identity (FR-AU-06) — identity is established by KYC, full stop |
| Consent | Explicit, unbundled, affirmative, recorded server-side with timestamp and version (SEC-08). Owned by ONB-7; a client-side checkbox is not consent evidence |
| OS permissions | Requested only at the point of need, each preceded by a plain-language explanation (SEC-10). No permission prompt on first launch |
| Capture protection | Screenshot/recording protection on identity documents, notarized documents and the notarial session (SEC-06), to the extent each platform supports it |
| Telemetry | No personal data, document content or identity data in any event payload (SEC-09). Enforced at the OBS-1 sink, not by reviewer discipline |
| Secrets | Never in the binary or in source control (TS-08). Injected at build time per environment; REL-1 owns injection |
| Assurance | MASVS L1 minimum, L2 for identity and session components; passes at M2 (HRD-1) and final (HRD-2). Per-release SBOM with no High/Critical dependencies (SEC-16) |

**Rooted/jailbroken devices (SEC-11):** policy is **open item #15** — block, warn, or allow-with-logging.
Unconfirmed, and HRD-1 must not start without it.

---

## 8. Quality architecture

The TOR's acceptance criteria are only affordable if they are automated. What gets built once, in Wave 1:

| Harness | Ticket | Gate it enforces |
|---|---|---|
| Snapshot rig at 100 / 150 / 200% font scale, plus pseudo-localisation | FND-2 | Pre-merge for every screen ticket; QA-1 reuses it for the conformance pack (D-11). **One capture path — no second harness** |
| Touch-target and spacing measurement (SF-10, SF-11) | FND-1 | FR-GEN-11 requires automated measurement, not inspection |
| Accessibility lint (unlabelled controls) | FND-3 | Stops unlabelled controls at analysis time rather than at QA-2 |
| Hard-coded string lint | LOC-1 | NFR-LOC-01; must land **before the first screen** or onboarding ships strings that need retrofitting |
| Raw hex / literal size lint | FND-1 | DES-12 |
| Route-registry support-coverage audit | FND-4 | AC-F-06, keyed off NAV-1's registry |
| RTM ownership and governance check | **GOV-1** | `pnpm gov:check` — Annex C's no-orphan-rows rule, Annex E coverage, Sec. 10.5 risk coverage, TS-02 platform floors |

Coverage: ≥ 70% business logic (NFR-REL-04), enforced in CI by REL-1.

---

## 9. Open architectural questions

Not decided here, because they are not the Developer's to decide:

| Question | Depends on | Where tracked |
|---|---|---|
| Signing flow shape — distinct service or REQ-1 variant | Open item **#24** | `open-items.md`, risk R-05, note `WN-002` |
| Whether pending invitations get their own navigation destination | Open item **#25** | Affects the Annex A-2 nav bar FND-1 codes |
| Analytics/crash vendor | Open item **#5** | OBS-1 ships behind an abstraction so this cannot force re-instrumentation |
| Dark theme scope | Open item **#11** | FND-1 delivers the legibility check regardless |
| Rooted-device policy; retention and residency | Open items **#15**, **#14** | HRD-1 blocked until confirmed |
