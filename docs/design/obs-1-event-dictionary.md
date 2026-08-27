# OBS-1 — Event dictionary

**Owner:** OBS-1 · **Milestone:** M2 · **Status: for Client agreement**
**TOR:** NFR-REL-06, NFR-REL-01, SEC-09, AC-N-07 · **Objective:** OBJ-03 (reduced onboarding abandonment)

NFR-REL-06 requires the app to emit its analytics events "per an event dictionary **agreed
with the Client**". This is that dictionary. It is the document the Client agrees; it is
also, mechanically, the document the app is held to — `scripts/mobile/analytics-gate.mjs`
fails the build if the tables below and the `AnalyticsEvent` enum ever contain different
event names, in either direction.

**Nothing here is transmitted today.** The analytics and crash-reporting vendors are Annex E
open item #5 (INT-10) and data residency is open item #14, so the app ships behind the
abstraction AC-5 requires and with a sink that has no destination. See `WN-020`.

---

## 1. What a payload may contain

SEC-09 forbids transmitting personal data, document content and identity data. That is
enforced by construction rather than by review: a payload is a map of
[`AnalyticsParam`] to [`AnalyticsValue`], and `AnalyticsValue` has four cases —

| Case | Accepts | Refuses |
|---|---|---|
| `token` | `id_capture`, `primary`, `network_unavailable` | anything with a capital, a space, an `@`, a dot, or four consecutive digits |
| `count` | 0…9999 | anything larger — that is a row or account id |
| `millis` | 0…86 400 000 | anything larger — that is a timestamp, and a timestamp identifies a person |
| `flag` | `true` / `false` | — |

There is no case that holds free text, so an email address, a person's name, a document
title or an address **cannot be represented**, let alone sent. Screening runs on every
value on every emission, in release as well as debug, and a value that fails it drops the
whole event rather than the offending field.

**Button labels are never transmitted.** A label is display copy — translated, rewritten by
the Copy Deck, and capable of interpolating user data ("Resend to juan@example.ph"). Events
carry the control's *role* and the step's stable name instead.

## 2. Parameters

| Parameter | Type | Meaning |
|---|---|---|
| `flow` | token | `onboarding`, `notarisation` |
| `step` | token | The step's stable name — never its heading |
| `step_index` | count | 1-based position, for funnel ordering |
| `step_count` | count | Steps in the flow, so a chart need not hard-code it |
| `role` | token | `primary`, `secondary`, `tertiary`, `destructive` |
| `action` | token | Disambiguates two controls of one role on one step |
| `outcome` | token | `succeeded`, `failed`, `cancelled`, `abandoned` |
| `reason` | token | A classified reason — `network_unavailable`, `blurred_capture` |
| `attempt_count` | count | Which attempt this was |
| `duration_millis` | millis | Time on the step |
| `offline` | flag | The device was offline at the moment of the event |
| `surface` | token | Where an affordance was invoked from |
| `error_type` | token | The exception's runtime type — never its message |
| `error_library` | token | The framework library that caught it |
| `fatal` | flag | Whether the error terminated the app |

Every event additionally carries `release` — `1.0.0+1-production` — which is NFR-REL-01's
release tag.

## 3. The OBJ-03 onboarding funnel

These are the six events the acceptance criterion names, and they carry **no identifier of
any kind**: no account reference, no device id, no session id. They are counts of how many
people reached a step, and nothing that says who.

<!-- events:begin -->
| Event | Emitted by | When | Parameters |
|---|---|---|---|
| `step_viewed` | `QAnalyticsStep` | The step became visible | flow, step, step_index, step_count |
| `step_completed` | `QAnalyticsStep` | The screen reported the step finished | + duration_millis, outcome |
| `step_abandoned` | `QAnalyticsStep` | The step was disposed having never completed | + duration_millis, outcome |
| `step_retried` | `QAnalyticsStep` | The same step was attempted again | + reason |
| `flow_resumed` | `QAnalyticsStep` | An interrupted flow was picked up (ONB-11) | flow, step, step_index, step_count |
| `action_tapped` | `QButton` | A shared control was activated | flow, step, role, action |
| `help_invoked` | `SupportScope` | The support affordance was opened | flow, step, surface, offline |
<!-- events:end -->

**Drop-off is measured by dispose, not by a screen reporting it.** A user who abandons
onboarding does not tap anything, so an event that depends on a tap cannot exist. The one
number OBJ-03 most needs is the one no screen can be trusted to send.

## 4. Reliability (NFR-REL-01)

<!-- events:begin -->
| Event | Emitted by | When | Parameters |
|---|---|---|---|
| `app_error` | `CrashReporter` | An error reached `FlutterError.onError` | error_type, error_library, fatal=false |
| `app_crash` | `CrashReporter` | An error escaped to `PlatformDispatcher.onError` | error_type, error_library, fatal=true |
<!-- events:end -->

Crash payloads carry the exception's **type**, the framework library and the stack frames.
The exception's *message* is discarded before a report object exists, because messages are
where user data lives. Stack frames pointing at `package:` or `dart:` libraries are kept
verbatim — that is what symbolication decodes; any other location is redacted, because a
filesystem path names the person who built it.

## 5. Transaction events — later waves

Declared now and unused today. NFR-REL-06 requires the dictionary to define them, and a
wave-3 ticket that has to add an event is a wave-3 ticket that has to reopen this agreement.
All are **attributable**: they happen inside an authenticated session, so consent gates them.

<!-- events:begin -->
| Event | Wave | Emitted when |
|---|---|---|
| `document_submitted` | DOC-1 | A document upload completed |
| `request_submitted` | Module D | A notarisation request was submitted |
| `appointment_booked` | APT-1 | An appointment was confirmed |
| `payment_initiated` | PAY-1 | Payment was started — **never retried automatically** |
| `payment_succeeded` | PAY-1 | Payment settled |
| `payment_failed` | PAY-1 | Payment failed, with a classified reason and no card data |
| `session_joined` | VID-1 | The user joined the notarial video session |
| `signature_applied` | SGN-1 | A signature was applied (blocked on open item #24) |
| `document_delivered` | DEL-1 | A notarised document reached the user |
| `invitation_accepted` | INV-1 | An invitation was accepted |
<!-- events:end -->

## 6. Consent

| Consent state | Funnel + reliability | Transactions |
|---|---|---|
| Not yet asked | Emitted | Blocked |
| Granted (ONB-7) | Emitted | Emitted |
| Declined or withdrawn (SET-1, FR-SET-05) | Blocked | Blocked |

**The first row is a privacy determination, not an engineering one**, and it is raised for
the Client's privacy owner as `WN-019` rather than settled here. Moving the funnel behind
consent costs no instrumentation — it is one line in `AnalyticsConsent.allowsEssential` —
but it also means OBJ-03 cannot measure abandonment *before* the consent screen, which is
where abandonment happens.

## 7. Questions for the Client

1. **`WN-019`** — do the anonymous funnel events in §3 require consent before emission, or
   do they fall outside personal data as the Data Privacy Act defines it?
2. **Open item #5 (INT-10)** — which analytics and crash-reporting vendors?
3. **Open item #14** — where may this data be stored? §1 bounds *what* is sent; residency
   bounds *where* it may land, and no vendor can be wired until both are answered.
4. Are the transaction events in §5 the right set for the later-wave dashboards?
