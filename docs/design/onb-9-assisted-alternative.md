# ONB-9 — The assisted alternative (SF-35)

**Owner:** ONB-9 · **Milestone:** M2 · **Consumer:** QA-2 (Accessibility Conformance Report, D-12)
**TOR:** FR-ON-09, SF-35, SF-32, SF-18 · **Related:** `R-04`, `R-22`

SF-35 requires that where a third-party SDK cannot be made accessible, a documented
assisted alternative exists and is reachable in one tap. ONB-9's sixth criterion adds that
it must be **implemented, reachable, and documented in the Accessibility Conformance
Report**. This is that documentation.

---

## 1. Why the alternative is not a fallback

The liveness check is the step most likely to exclude the people this product exists for,
and the ticket says so in its first line. A user with a tremor, limited neck movement, low
vision, or a phone with a poor front camera can fail an automated liveness check
indefinitely through no fault of their own — and notarisation is a **legal service**, not a
convenience. A machine check that cannot be passed must not be the only door.

So the alternative is **on screen from the beginning**, not revealed after three failures.
Someone who already knows they cannot do this should not have to fail three times to be
told there is another way. That is the difference between an accommodation and a
consolation prize, and it is why the copy says *"works the same way"* rather than
*"if you're unable to…"*.

## 2. What is implemented

| SF-35 obligation | How |
|---|---|
| **Reachable in one tap** | `QButton.tertiary` in `QFormLayout`'s pinned region — visible at every scroll position, at every text scale, from first render |
| **Present before failure** | Not gated on attempts; asserted by test |
| **Equivalent, not lesser** | The copy states the outcome is the same; the words *unable*, *failed* and *cannot complete* are asserted absent |
| **Documented** | This file, referenced from the RTM row for SF-35 |

The route hands off to support-completed verification. FND-4's affordance is already on
this route as on every other, so the user has two independent ways to reach a person.

## 3. Multi-modal instruction delivery (SF-32)

SF-32 names this screen specifically: *"multi-modal instruction delivery in the liveness
check MUST honour these settings"*. Every instruction is delivered twice —

* **Announced** with `Assertiveness.assertive`, which is what a screen reader speaks. A
  separate text-to-speech engine was deliberately **not** added: it would say the same
  sentence twice to exactly the users most likely to have a screen reader running.
* **Felt**, through FND-3's `FeedbackService`. On this screen the user is looking at the
  camera rather than the screen, so a purely visual instruction reaches nobody at the
  moment it matters.

Both go through the service rather than the platform, so a user who turned feedback off is
not buzzed anyway — asserted in both directions, and the same instruction is never
re-delivered on a rebuild, because a buzz on every frame is noise rather than guidance.

## 4. One instruction at a time (SF-18)

The other two instructions are asserted **absent** from the tree, not merely visually
hidden. A list to hold in mind while a camera watches you is the thing SF-18 exists to
prevent, and the progress dots carry their meaning in words (`Step 2 of 3`) because a row
of dots tells a screen-reader user nothing.

## 5. The readiness cue (AC 3)

The check begins when the user says so — "I'm ready" — and then counts down for three
seconds with each second announced. A cue shorter than that is a jump scare; a check that
begins on arrival gives someone no chance to sit down, find the light, or hold the phone
at eye level.

No inactivity timeout on this screen may be shorter than five minutes (SF-23), named as a
constant at the screen that most tempts a short one: an open camera is expensive, and five
minutes of someone struggling to position their face is precisely the case the requirement
protects.

## 6. Reduce Motion (SF-31)

The progress dots animate as **decorative** motion, so under Reduce Motion they stop
entirely — the words already carry everything the animation does. FND-3's policy decides
that; this screen only declares the kind.

## 7. What QA-2 still has to test on a device

This file documents design and automated coverage. It does not substitute for the manual
pass:

* VoiceOver and TalkBack reading the sequence end to end, at 200% scale.
* The assisted route completed with a real support agent, which the Definition of Done
  requires demonstrated end-to-end and which cannot be demonstrated until the provider
  (`R-04`) and the support channel (open item #5) both land.
* Switch control reaching the assisted action without traversing the camera surface.
