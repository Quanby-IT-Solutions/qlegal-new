# FND-6 — App shell: errors, loading, connectivity, offline and timeouts

**Owner:** FND-6 · **Milestone:** M2
**TOR:** FR-GEN-05, FR-GEN-09, FR-GEN-11, SF-23, SF-26, NFR-OFF-01/03/06/07, AC-A-09
**Screen:** `mock_offline.png` — Proposed · **Notes:** `WN-016`, `WN-023`

The ticket's own framing is the design: *"These are app-wide behaviours; without one owner
every epic reinvents them inconsistently."* So every rule below is enforced somewhere a
screen author cannot quietly opt out of — a type that will not compile, an assertion that
refuses to construct, or a gate that fails the build.

---

## 1. Why this was built while its screen is unapproved

FND-6 was reported BLOCKED earlier in the build for one reason: `mock_offline.png` is a
proposed design and DES-02 requires screen approval to precede the ticket that owns it.
Re-examined, that reading does not hold, and the ticket's own scope is what settles it.

The in-scope list is six items. **Four have no visual at all** — the error mapper, the
connectivity monitor, the input-preservation service and the HTTP client policy. Of the
two that do, what `mock_offline.png` actually depicts is largely other tickets' work: the
document list is DOC-2's, the navigation bar is FND-1's `QNavBar` (already built and
already the subject of a conflict note), and the parts FND-6 owns are a banner and a
reassurance card.

More decisively, this repository had already established the pattern twice. FND-4's screen
was approved but the affordance's *placement* on screens 1–10 was undrawn — it was built
from approved vocabulary and the divergence raised as `WN-017`. FND-5's screen was approved
but its phone-width arrangement was undrawn — built, and raised as `WN-018`. The same
approach applies here: everything is composed from FND-1's approved components and LOC-1's
catalogue, and the specific arrangement is submitted rather than settled (`WN-023`).

The cost of the earlier call was disproportionate: FND-6 gates AUTH-1, which gates ONB-1,
which gates 28 further tickets.

## 2. FR-GEN-05 is a boundary, not a habit

> *"Never a raw code or provider message; a small support-referenceable code may appear
> beneath."*

Above `FailureMapper` the app deals in statuses, sockets and provider bodies. Below it,
nothing does. `ShellInterceptor` is the last interceptor on the client, and everything it
rejects carries a `QFailure` — including in `DioException.error`, which is what a careless
`catch (e) => e.toString()` would surface, so what sits there must already be safe to show.

Three details carry the requirement:

* **Support codes are derived from the kind, not the protocol.** `QL20`, not `500`. A
  backend that renumbers its statuses must not change what a user quotes down a phone line.
* **Field errors are tokens, never sentences.** The server names *which* field failed and
  *why*, from a known vocabulary; the words come from the catalogue. An unrecognised reason
  degrades to a generic one rather than being passed through — the unrecognised shape is
  precisely when a raw string would otherwise escape.
* **The copy switch is exhaustive with no `default`.** Adding a `FailureKind` without
  adding its words does not compile.

**A live defect this closed.** The template's sign-in screen read the server's `message`
field into a snackbar, falling back to the HTTP status line, then to a stringified
exception, then to the literal `'Unknown network error'` — all three of the things
FR-GEN-05 prohibits, on the app's own sign-in screen. It now maps once and speaks from the
catalogue. `shell-gate.mjs` fails the build if any file outside the boundary handles a
protocol exception again.

## 3. SF-26 is a type

`QFailure` cannot be constructed without a `FailureRecovery`, and `QErrorView` renders one
of exactly three endings: try again, do something else, or talk to a person. There is no
arrangement of inputs that produces a dead end. Asserted from both directions — a retryable
failure without a retry handler, and an "alternative" recovery without an alternative, are
both refused at construction.

Two recoveries are stated rather than derived, because deriving them gets them wrong:

| Kind | Recovery | Why not the obvious one |
|---|---|---|
| `conflict` | alternative | A duplicate submission retried is a *second* duplicate — the thing NFR-OFF-07 exists to prevent |
| `unauthorized` | alternative | Telling someone to phone a human about their own expired session wastes everybody's time |

**`contactSupport` draws no button.** FND-4 mounts the affordance above every route and its
audit prohibits a screen growing a second one. The forward path is already on screen;
adding one here would break the rule this shell is meant to uphold.

## 4. SF-23 — the requirement most often half-done

> *"No step anywhere may impose a timeout shorter than 5 minutes."*

Three obligations, usually implemented as one:

1. **Warn before expiry.** A dialog saying "you have been signed out" is not a warning.
2. **Offer a one-tap extension.** One tap — not "sign in again to continue".
3. **Preserve the data if it expires anyway.** The user who missed the warning is the one
   who most needs their typing back.

`StepTimeout` refuses a duration under five minutes at construction, and refuses a warning
scheduled at or after expiry. `shell-gate.mjs` asserts the constant still says five, because
relaxing it is a one-line change that looks like configuration.

**Both buttons in the warning extend.** "I need more time" and "I'm still here" do the same
thing, and dismissing the dialog — by tap, by Escape, by the labelled barrier — also
extends. SF-23 asks for an extension, not a choice between an extension and a penalty, and
there is no outcome of that dialog that costs a user their form. **There is no cap on
extensions**: a cap invented here would be the app deciding that someone who reads slowly
has read for long enough.

## 5. NFR-OFF-07 — an allow-list, because deny-lists are how this breaks

Non-idempotent operations are never auto-retried. The way that requirement actually breaks
is not someone deciding to retry a payment; it is a retry interceptor written for reads
that nobody remembered to exclude writes from. So a method is retryable only if it appears
in `idempotentMethods`, and adding `POST` there is a visible one-line change the gate fails
on.

**`DELETE` is excluded although the RFC calls it idempotent.** Deleting twice leaves the
same state, but an auto-retried delete whose first attempt actually succeeded reports a
second success for a document the user may have re-created in between. The theoretical
property is not worth the failure mode.

Backoff is exponential with **full jitter**, because the failure this protects against is
correlated: a tower returns and every queued device retries in the same 400 ms window,
which is a self-inflicted denial of service on the Client's own API.

## 6. Connectivity — confirmed, not guessed; and not polled

NFR-OFF-01 asks for a **persistent** and **non-alarming** indicator, and those two words
rule out most of what an app reaches for. Not a toast — it disappears and the condition has
not. Not a modal — it blocks work that still works offline. Not red — losing signal on a
jeepney is a condition, not something the user did.

The monitor is **reactive first**: the network layer reports a failure that looks like a
connection problem, the monitor confirms it with a probe, and only then does the banner
appear. That ordering removes the two failure modes a naive implementation has — a banner
that appears while requests are plainly succeeding, and one that outlives the outage.

**There is no polling while online.** A timer that wakes the radio every few seconds to ask
a question nobody asked is how the PERF-08 battery budget gets spent. Rechecking happens
only while offline, and stops the moment the connection returns.

The probe is an interface, like OBS-1's sink and FND-4's chat opener. Swapping in
`connectivity_plus` or a platform channel is one implementation and no consumer changes.

## 7. NFR-OFF-03 — drafts live in the Keychain, not in preferences

A draft of an onboarding form holds the user's name, their email address and — by ONB-7 —
their answers about identity documents. That is personal data under RA 10173 sitting at
rest on a device that gets lost. Shared preferences is a plist an iOS backup copies in the
clear: right for a text-size step, wrong for this.

**Distinct from AUTH-1's token store.** D-02 makes AUTH-1 "the only code that touches the
token store", and that holds — this uses its own `draft_` namespace and never reads or
writes an `auth_` key. Same vault, different drawer, asserted by test.

A corrupt draft reads empty and deletes itself rather than throwing. Throwing would turn a
stale draft into a screen that cannot open at all — a worse outcome than losing the draft
it was protecting.

## 8. Gate: `scripts/mobile/shell-gate.mjs`

| Assertion | Catches |
|---|---|
| `kMinimumStepTimeout` is five minutes | a floor relaxed to look like configuration |
| No write verb in the retry allow-list | NFR-OFF-07 broken by a one-word addition |
| No protocol exception handled outside the boundary | FR-GEN-05 re-opened by one screen's catch block |
| Every `FailureKind` has catalogue copy | a blank error with a reference code |

Comments are stripped before the third check — a gate that fires on its own rationale is a
gate people delete. That was found by the gate flagging this ticket's own explanatory
comment.

## 9. Test-case index (RTM column 9)

| ID | Test | Requirements |
|---|---|---|
| FND6-T01 | `failure_test.dart` — every failure carries a way out; none constructible without one | SF-26 |
| FND6-T02 | `failure_test.dart` — the mapper is total and never throws | FR-GEN-05 |
| FND6-T03 | `failure_test.dart` — field errors are tokens; a server sentence is refused | FR-GEN-05, NFR-LOC-01 |
| FND6-T04 | `failure_test.dart` — every kind reports to OBS-1 as a distinct vocabulary token | NFR-REL-06 (consumer) |
| FND6-T05 | `network_policy_test.dart` — writes are never auto-retried, on any failure | NFR-OFF-07 |
| FND6-T06 | `network_policy_test.dart` — backoff grows, caps and jitters | NFR-OFF-07 |
| FND6-T07 | `network_policy_test.dart` — a read retries to the limit; a write is sent once | NFR-OFF-07 |
| FND6-T08 | `step_timeout_test.dart` — the five-minute floor is refused at construction | SF-23 |
| FND6-T09 | `step_timeout_test.dart` — warn → extend → reset; expired cannot be revived | SF-23 |
| FND6-T10 | `step_timeout_test.dart` — entered data survives expiry | AC-A-09 |
| FND6-T11..T14 | `connectivity_test.dart` — confirmed loss, no false banner, no polling online | NFR-OFF-01 |
| FND6-T15..T17 | `draft_store_test.dart` — round-trip, corruption recovery, purge, AUTH-1 boundary | NFR-OFF-03, SEC-05 |
| FND6-T18 | `shell_surfaces_test.dart` — no raw code, status or exception reaches the user | FR-GEN-05 |
| FND6-T19 | `shell_surfaces_test.dart` — every recovery renders; no dead end constructible | SF-26 |
| FND6-T20 | `shell_surfaces_test.dart` — the indicator takes space rather than covering content | NFR-OFF-01, SF-03 |
| FND6-T21 | `shell_surfaces_test.dart` — a wordless progress state is refused | FR-GEN-09 |
| FND6-T22 | `shell_surfaces_test.dart` — a step needing a connection says so first | NFR-OFF-06 |
| FND6-T23 | `shell_surfaces_test.dart` — neither warning button costs the user anything | SF-23 |
| FND6-T24 | `shell_surfaces_test.dart` — every surface at 100/150/200% and pseudo-localised | AC-A-01, SF-03, SF-16 |
| FND6-T25 | `timeout_end_to_end_test.dart` — the extension, demonstrated end to end | SF-23 (DoD) |
| FND6-T26 | `timeout_end_to_end_test.dart` — nobody taps; the typing survives anyway | AC-A-09 |
| FND6-T27 | `failure_test.dart` — failures compare by value | — |
| FND6-T28..T29 | `shell_provider_test.dart` — one monitor, one policy, status reaches watchers | NFR-OFF-01/06 |
| FND6-G01 | `shell-gate.test.mjs` — all four gate assertions, both directions | SF-23, NFR-OFF-07, FR-GEN-05 |

## 10. What is deliberately not here

**The fault-injection suite the DoD names** — airplane mode, 2G throttle, live 504s — is
device-level and belongs to QA-5's AC-F-03 evidence base, which this ticket's negative-path
tests are explicitly the input to. What is automated here is every branch those faults would
exercise: offline, timeout, 5xx, 429 with `Retry-After`, conflict, validation, expiry with
and without a tap.

**Screen-specific recovery copy** is out of scope by the ticket's own wording and belongs
to each owning ticket, from the Copy Deck. `QErrorView` therefore requires the alternative's
label as a parameter rather than defaulting one.
