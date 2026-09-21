# OBS-1 — Analytics and crash-reporting instrumentation

**Owner:** OBS-1 · **Milestone:** M2
**TOR:** NFR-REL-01, NFR-REL-06, SEC-09, AC-N-07 · **Objective:** OBJ-03
**Dictionary:** `obs-1-event-dictionary.md` (the Client-facing artefact)

The ticket's sequencing is the design: *"Ship before ONB-1 so onboarding is instrumented
from its first commit."* Everything below is arranged so that a screen ticket written next
month is instrumented whether or not its author thinks about analytics.

---

## 1. Screens inherit tracking; they do not add it

NFR-REL-06 requires events to fire "from the shared components (button taps, step
transitions) so screens inherit tracking rather than adding it per screen". Three pieces
deliver that, and none of them is a call a screen has to remember:

| Piece | What a screen writes | What it gets |
|---|---|---|
| `AnalyticsScope` | nothing — mounted once in `app.dart` | the dispatcher, reachable from any `BuildContext` |
| `QAnalyticsStep` | wraps its body | `step_viewed`, `step_abandoned`, `flow_resumed`, durations |
| `QButton` | uses the FND-1 library | `action_tapped` with the role and the step |
| `SupportScope` | nothing — FND-4's wrapper | `help_invoked` with the surface it came from |

The service travels through the element tree rather than through Riverpod, for the same
reason the theme does: FND-1's component library is deliberately free of state-management
dependencies, and making `QButton` a `ConsumerWidget` to emit an event would be the
instrumentation deciding the architecture.

**A component with no scope above it emits nothing and still works.** The component gallery
has no scope; every widget test written before OBS-1 still passes untouched. Instrumentation
that breaks a widget the moment it is rendered outside the app is instrumentation screens
learn to route around.

## 2. Drop-off is measured by leaving, not by reporting

`step_abandoned` fires from `dispose` when a step was never completed. This is the only one
of the six funnel events that cannot be a call site: **a user who abandons onboarding does
not tap anything.** An abandonment event that depends on a tap describes users who came
back, which is the opposite of the population OBJ-03 is about.

The consequence is that `QAnalyticsStep` has to be a widget rather than a mixin or a
service call — the framework's own lifecycle is the only thing that reliably observes a
user leaving.

## 3. SEC-09 is a type, not a rule

The requirement is that payloads carry no personal data. A `Map<String, dynamic>` cannot
make that promise: it holds an email address as easily as a step name, and the first time
one does, the breach has shipped.

So parameter *names* are an enum and parameter *values* are `AnalyticsValue`, a sealed type
with four cases — `token`, `count`, `millis`, `flag` — and **no case that holds free text**.
An email address, a person's name, a document title and an address are unrepresentable.

Three details are load-bearing:

* **Tokens forbid digit runs.** `otp_123456` is lowercase, snake and punctuation-free — and
  it is an OTP. Four or more consecutive digits is refused.
* **Counts are bounded to 9999.** An unbounded `int` is where a row id gets smuggled in, and
  a row id is identity data. Durations are bounded to a day for the same reason: a larger
  number is a timestamp, and a timestamp identifies a person.
* **Screening runs in release.** An `assert` is compiled out of the build that faces users,
  so an assert-only screen protects the developer and nobody else. A failure drops the
  **whole event**, because an event missing a field is an event a dashboard mis-counts.

**Button labels are never transmitted.** Labels are display copy — translated, rewritten by
the Copy Deck, capable of interpolating user data ("Resend to juan@example.ph"). Events
carry the control's *role* and the step's stable name. `OBS1-T21` proves this against the
real FND-1 gallery, whose labels are the product's own.

## 4. Crash reporting keeps the type and discards the message

NFR-REL-01 asks for three things, met in three places:

* **Integrated** — `CrashReporter.install()` claims `FlutterError.onError` (build, layout
  and paint) and `PlatformDispatcher.onError` (everything escaping an async gap, which is
  what actually kills an app). It is installed **before `runApp`**, so an error in the first
  build is caught. A gate asserts no other file in `lib/` assigns either handler, because a
  second assignment silently unhooks reporting.
* **Release-tagged** — `1.0.0+1-production`, from compile-time constants. The gate holds
  those constants in step with `pubspec.yaml`: a crash report filed against the wrong
  release is worse than no report, because it is believed.
* **Symbolicated** — both release build scripts carry `--split-debug-info=build/symbols`,
  gate-asserted. **The retention step is the part a process must own:** the symbol files
  are per-build and are useless if not archived alongside the artefact. OBS-2 uploads them
  to the vendor; until then REL-1's pipeline retains `build/symbols/` as a build artefact.

The exception's *message* never leaves the device — `FormatException: could not parse
"juan@example.ph"` is a message; `FormatException` is a type. Stack frames pointing at
`package:` or `dart:` are kept verbatim, because that is what symbolication decodes; any
other location is redacted, because a filesystem path names the person who built it.

The reporter **forwards to the handler it replaced**. A reporter that swallows the error
takes the red screen away from the developer and gives the user a blank one instead.

## 5. What is deliberately absent

No vendor, and no way to reach one. Open item #5 leaves the SDKs unselected; open item #14
leaves data residency unanswered. Those are the two halves of one question — *may this
payload leave, and where may it land?* — and answering only the first is the dangerous
state, because then residency gets decided by whichever region a vendor's default account
sits in.

So the shipped sink discards, and **nothing under `lib/core/analytics/` imports a network
client** — enforced by `scripts/mobile/analytics-gate.mjs`, not by convention. Integration
is one override of `analyticsSinkProvider` and one implementation of a two-method
interface. Raised as `WN-020`.

The consent tiering in §6 of the dictionary is raised as `WN-019`: whether counts that
identify nobody require consent is a legal reading, not an engineering one.

## 6. Gate: `scripts/mobile/analytics-gate.mjs`

| Assertion | Catches |
|---|---|
| Dictionary ↔ enum, both directions | the agreed document drifting from the app |
| No network import under `lib/core/analytics/` | a vendor wired before #5 and #14 are answered |
| Release-tag defaults match `pubspec.yaml` | crash reports filed against the wrong version |
| Release builds carry `--split-debug-info` | unreadable traces months later, when they matter |
| Error handlers claimed in one file | crash reporting silently unhooked |

## 7. Test-case index (RTM column 9)

| ID | Test | Requirements |
|---|---|---|
| OBS1-T01 | `analytics_value_test.dart` — tokens accept the app's vocabulary, refuse every PII shape | SEC-09 |
| OBS1-T02 | `analytics_value_test.dart` — counts and durations are bounded, so an id cannot pose as one | SEC-09 |
| OBS1-T03 | `analytics_value_test.dart` — wire forms and unique parameter names | NFR-REL-06 |
| OBS1-T04 | `analytics_service_test.dart` — consent decides what may be emitted, all three states | SEC-09 |
| OBS1-T05 | `analytics_service_test.dart` — a failed screen drops the whole event | SEC-09 |
| OBS1-T06 | `analytics_service_test.dart` — every record carries the release tag | NFR-REL-01 |
| OBS1-T07 | `analytics_service_test.dart` — the shipped sink transmits nothing | INT-10 (#5) |
| OBS1-T08 | `crash_reporter_test.dart` — the exception message never leaves the device | SEC-09, NFR-REL-01 |
| OBS1-T09 | `crash_reporter_test.dart` — library frames kept, filesystem paths redacted, stack truncated | SEC-09, NFR-REL-01 |
| OBS1-T10 | `crash_reporter_test.dart` — handlers claimed, chained, idempotent, consent-gated, resolved per error | NFR-REL-01 |
| OBS1-T11 | `analytics_scope_test.dart` — a step reports view, resume, complete and retry | NFR-REL-06 |
| OBS1-T12 | `analytics_scope_test.dart` — drop-off on dispose; never double-counted | NFR-REL-06, OBJ-03 |
| OBS1-T13 | `analytics_scope_test.dart` — no scope is a working app; denied consent silences it | NFR-REL-06 |
| OBS1-T14 | `instrumentation_test.dart` — QButton emits role and step; the label never does | NFR-REL-06, SEC-09 |
| OBS1-T15 | `instrumentation_test.dart` — help invocation reported by the wrapper, by surface | NFR-REL-06, FR-SUP-01 |
| OBS1-T16 | `event_dictionary_test.dart` — the dictionary is well-formed and complete | NFR-REL-06 |
| OBS1-T17 | `event_dictionary_test.dart` — SEC-09 sweep: every event, every parameter, no PII shape | SEC-09, AC-N-07 |
| OBS1-T18 | `analytics_consent_test.dart` — three states, because silence is not agreement | SEC-09 |
| OBS1-T19 | `analytics_consent_test.dart` — the decision survives a launch; a corrupt value fails closed | SEC-09, FR-SET-05 |
| OBS1-T20 | `analytics_consent_test.dart` — the shipped wiring transmits nothing; consent rebuilds the service | SEC-09, INT-10 |
| OBS1-T21 | `instrumentation_test.dart` — the DoD, run against the real FND-1 component gallery | NFR-REL-06, SEC-09 |
| OBS1-T22 | `analytics_value_test.dart` — the value types compare by value | NFR-REL-06 |
| OBS1-T23 | `analytics_service_test.dart` — release tag equality; the debug sink prints rather than transmits | NFR-REL-01 |
| OBS1-G01 | `analytics-gate.test.mjs` — all five gate assertions, from both directions | NFR-REL-01, NFR-REL-06, SEC-09 |
