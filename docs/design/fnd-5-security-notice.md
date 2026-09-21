# FND-5 — Data-security notice

**Owner:** FND-5 · **Milestone:** M2
**TOR:** Annex A (persistent elements), FR-ON-07, SEC-07, SEC-08, SF-15, DES-32
**Screen:** `12-security-notice.png` — **Annex A, approved (binding)**

Two pieces: a component that reproduces an approved treatment exactly, and a page shell that
holds copy the Developer is **forbidden to write**.

---

## 1. The notice

`QSecurityNotice` reproduces Annex A: the deep-purple gradient surface, the shield, "Your data
is safe with us." above the body line, and "Learn more about security" with its circled arrow.
Copy is Annex A verbatim, transcribed by LOC-1 under DES-33 and asserted here — so a later
catalogue edit surfaces as a conformance failure rather than quiet drift from a binding
reference (DES-36).

Every string is a **required parameter**. For a data-security statement in particular a default
would be a Developer-authored regulatory claim, which DES-32 forbids. ONB-7 mounts it beside its
consent capture and supplies the strings.

**It reflows by width, not by scale — see `WN-018`.** The annex draws this element as a
full-sheet-width strip, roughly three times a phone's width. Side by side on 375 dp it overflows
by 377 px at 100% scale, measured. So the arrangement is chosen by available width; everything
else matches. Raised rather than assumed, because DES-36 makes binding mismatch S2.

---

## 2. The explainer shell

FND-5's in-scope line says "security explainer page **shell** (copy from Client Copy Deck,
DES-32)", and that word is the design. A page describing how personal and sensitive personal
information is processed under RA 10173 is precisely the "user-facing legal or regulatory
statement" DES-32 reserves to the Client. So the shell renders what has been approved and
**writes nothing itself**.

**The Copy Deck is unissued** (`WN-013`), so `SecurityExplainerContent.awaitingCopyDeck()` is
empty and `isAvailable` is false. Two tests hold that line:

* the shipped content has **no sections** — the same shape as FND-4's "the shipped config has no
  hotline";
* the empty state **makes no claim about data handling** — asserted absent: "encrypt", "never
  share", "delete", "secure server", "comply". Those are the words a Developer reaches for when
  filling a gap, and each would be a regulatory claim made on the Client's behalf.

The page still opens: SF-26 prohibits dead ends and a "Learn more" that leads to a blank screen
is worse than no link. It says what is true — the detail is not in this version — which is a
statement about the *app*, not about data handling.

**It does not grow its own support button.** The forward path is the inherited FND-4 affordance,
present here as on every screen. An earlier draft added a "Get help" button and **FND-4's audit
failed the build on it** — correctly: a per-screen affordance is two things to keep in sync, one
of which looks like coverage in a screenshot. A test now asserts the page carries none.

---

## 3. Structure, and why it is not one blob (SEC-07)

SEC-07 names three RA 10173 principles — transparency, legitimate purpose, proportionality — so
`SecuritySection` is heading-plus-body and the content is a list. A user who wants to know "why
do you need my ID" should reach that answer without reading everything.

`SecurityExplainerContent.version` exists because **SEC-08** requires consent to be recorded with
"timestamp and **version** of the" document shown. ONB-7 owns that recording; FND-5 owes it a
version to record, and shows it on the page so the person who consented can check which text
they saw.

---

## 4. Ownership

FND-5 owns **SEC-07** and nothing else. `FR-ON-07` and `SEC-08` are **ONB-7's** — FND-5 supplies
the component ONB-7 renders and claims neither row (TICKETS §4.1). `SF-15` and `DES-32` are
DSG-1's.

---

## 5. Test-case index (RTM column 9)

| ID | Test | Requirements |
|---|---|---|
| FND5-T01 | `security_notice_test.dart` — Annex A copy, verbatim | DES-33, DES-36 |
| FND5-T02 | `security_notice_test.dart` — deep-purple surface, white copy | DES-12, Annex A |
| FND5-T03 | `security_notice_test.dart` — the circled forward arrow | Annex A |
| FND5-T04 | `security_notice_test.dart` — "Learn more" fires, and is a control | SF-26, SF-30 |
| FND5-T05 | `security_notice_test.dart` — the shield is decorative | DES-11 |
| FND5-T06 | `security_notice_test.dart` — a notice with no copy is refused | DES-32 |
| FND5-T07 | `security_notice_test.dart` — every scale, plus the pseudo-locale | SF-03, AC-A-13 |
| FND5-T08 | `security_explainer_test.dart` — **the shipped content is empty** | DES-32 |
| FND5-T09 | `security_explainer_test.dart` — **the empty state claims nothing** | DES-32, SEC-07 |
| FND5-T10 | `security_explainer_test.dart` — it opens anyway, and Back works | SF-26, SF-21 |
| FND5-T11 | `security_explainer_test.dart` — it grows no support button of its own | SF-27 (FND-4's rule) |
| FND5-T12 | `security_explainer_test.dart` — sections render in order; version shown | SEC-07, SEC-08 |
