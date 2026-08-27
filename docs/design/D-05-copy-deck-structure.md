# D-05 — Copy Deck structure

**Deliverable:** D-05 (structure only) · **Structure owner:** LOC-1 · **Content owner:** DSG-1 · **Milestone:** M2
**TOR:** NFR-LOC-01, NFR-LOC-02, SF-16; DES-31, DES-32, DES-33; AC-A-13, AC-N-05
**Status:** **Submitted for DSG-1 and Client confirmation** — see `written-notes.md` WN-013.

DOMAIN-MODEL splits this deliverable in two: *"DSG-1 owns the deck; **LOC-1 owns the
externalisation architecture it loads through**."* D-05 itself — every string, every language,
with readability scores — is DSG-1's and is not yet issued. This document is the other half: the
shape the deck loads through, so that when it is issued it drops into a working architecture
rather than forcing one.

It exists now because LOC-1 sits at build-order **#2**. NFR-LOC-01 requires the architecture to be
in place "**before** the first product screen is built, so that no screen is ever authored with
embedded strings", and a format decided after ONB-1 is a format ten screens have to be retrofitted
to.

> **Nothing here approves content.** Every English string currently in the catalogue is transcribed
> verbatim from Annex A or Annex A-2 under DES-33. No product copy was authored, no legal or
> regulatory statement appears (DES-32 reserves those to the Client), and no unconfirmed
> Client-owned value is baked in.

---

## 1. The format

**ARB** (`.arb`, Application Resource Bundle) — Flutter's native localisation format, compiled by
`flutter gen-l10n` into typed Dart. Chosen over a runtime-loaded map because a missing or misspelled
key becomes a **compile error** rather than a blank space on a screen at 200% font scale.

ARB is JSON, so the deck round-trips to and from the spreadsheet DES-31 asks for without loss: one
row per key, one column per language, plus the description and readability score.

| Path | What it is |
|---|---|
| `apps/mobile/lib/core/l10n/arb/app_en.arb` | The English catalogue — the source of truth |
| `apps/mobile/lib/core/l10n/arb/app_en_XA.arb` | **Generated** pseudo-locale (SF-16 / AC-A-13) |
| `apps/mobile/lib/core/l10n/generated/` | `gen-l10n` output, committed so a fresh clone can analyze and test with no pre-step |
| `apps/mobile/l10n.yaml` | Generation config |

---

## 2. An entry

```json
"onbVerifyEmailSentTo": "We sent a verification link to {email}",
"@onbVerifyEmailSentTo": {
  "description": "Annex A screen 6 — confirmation line. The address is the user's own, so it is a parameter.",
  "placeholders": {
    "email": { "type": "String", "example": "sean@example.com" }
  }
}
```

**Every message carries a description, and every description names its provenance** — which annex
screen it came from, or `LOC-1` for a string the architecture itself needs. Asserted by
`string-lint.test.mjs`: a key with no description fails the build. A translator cannot render
"Continue" without knowing whether it is a button or a sentence, and a reviewer cannot check DES-33
verbatim-ness without knowing which screen to hold it against.

---

## 3. Key naming

`<area><Element>`, lowerCamelCase, no numbers.

| Prefix | Area |
|---|---|
| `app` | Application shell — title, tagline |
| `common` | Reused across screens — `commonContinue`, `commonBack`, `commonStepOf` |
| `onb<Step>` | Onboarding, named for the DOMAIN-MODEL state machine: `onbWelcome`, `onbHowItWorks`, `onbIntent`, `onbName`, `onbEmail`, `onbVerifyEmail`, `onbConsent`, `onbIdCapture`, `onbLiveness`, `onbSuccess` |
| `nav` | Annex A-2 navigation destinations |
| `support` | The Module H support affordance (FND-4) |
| `securityNotice` | The Annex A data-security notice (FND-5) |
| `locale` | Language display names, for the SET-1 control |
| `route` | Router-level strings |

**Named for the step, not its number.** `onbVerifyEmail`, never `onb6`. Screen ordering is a design
decision that can change; a key that encodes it either lies after the first re-order or drags every
screen's strings with it.

---

## 4. Rules the architecture enforces

| Rule | Enforced by |
|---|---|
| No hard-coded display string anywhere in `lib/` | `scripts/mobile/string-lint.mjs`, in `pnpm verify` and CI |
| Every message has a description naming its provenance | `scripts/mobile/string-lint.test.mjs` |
| The pseudo-locale covers exactly the same keys | `l10n-gate.mjs`, `catalogue_test.dart` |
| Generated Dart matches the catalogue | `l10n-gate.mjs` |
| No locale is offered that the catalogue cannot render | `locale_engine_test.dart` |
| No unconfirmed Client-owned value is baked in | `string-lint.test.mjs`, `catalogue_test.dart` |

**Unconfirmed values are parameters, never literals.** The hotline number and operating hours are
Annex E open item **#9**; the annex shows placeholders. `supportCallNumber` is therefore `{number}`
and `supportCallHours` is `{hours}`, and FND-4 supplies the real values once #9 is answered. Baking
the annex's placeholder in would put a fictional phone number in front of a user who needs help, and
NFR-OFF-04 bundles the number into the binary — so a late change costs a release.

**Deliberate gaps.** The accepted-ID list (open item **#6**) and every consent, legal and regulatory
statement are absent by design: DES-32 reserves them to the Client, and an absent key fails the
build the moment a screen tries to use it. That is the intended behaviour — a missing legal string
should stop a build, not ship as a placeholder.

---

## 5. Languages

| Register | Tag | File | Status |
|---|---|---|---|
| International English | `en` | `app_en.arb` | **Ships.** Annex A copy is English and binding verbatim (DES-33) |
| Filipino | `fil` | `app_fil.arb` | Awaiting open item #10 and Client-supplied content |
| Taglish | `en-PH` | `app_en_PH.arb` | Awaiting open item #10 and Client-supplied content — tag proposed, see `WN-014` |
| Pseudo | `en-XA` | `app_en_XA.arb` | Generated. Supported so tests can enter it; never selectable by a user |

**Adding a language is a file, not a code change.** `AppLocale.supported` is derived from the
generated delegate, so dropping `app_fil.arb` into `arb/` makes Filipino selectable with no Dart
edit — and makes it impossible to offer a language the app cannot actually render.

**Register is modelled as its own axis.** SF-16 asks for "English, Filipino and **mixed-register**"
copy. Taglish is English-matrix code-switching rather than a third vocabulary, so
`AppLanguageRegister` carries it alongside the language rather than pretending it is one.

---

## 6. Philippine formats (NFR-LOC-02)

`apps/mobile/lib/core/l10n/ph_formats.dart` — Asia/Manila, PHP, 12-hour AM/PM.

| Kind | Renders as |
|---|---|
| Date | `Aug 26, 2026` |
| Date, long | `August 26, 2026` |
| Time | `2:00 PM` |
| Date and time | `Aug 26, 2026 · 10:30 AM` |
| Currency | `₱1,500.00` |
| Number | `1,234,567` |
| File size | `1.2 MB` |

Matched against Annex A-2's document list, tracking timeline and notary-ready card.

**The conventions are the app's, not the device's.** A notarial timestamp is a fact about when an
act occurred in the Philippines; rendering it in the device's timezone shows a Filipino user abroad
the wrong day for their own document. Every formatter converts to Manila first, and the test
expectations are computed from UTC+08:00 arithmetic — so a formatter that quietly used device-local
time fails on any runner not itself in Manila.

---

## 7. Test-case index (RTM column 9)

| ID | Test | Requirements |
|---|---|---|
| LOC1-T01 | `catalogue_test.dart` — the catalogue is complete, no blank messages | NFR-LOC-01, DES-31 |
| LOC1-T02 | `catalogue_test.dart` — the delegate serves what the ARB holds | NFR-LOC-01 |
| LOC1-T03 | `catalogue_test.dart` — placeholders substitute in both locales | NFR-LOC-01 |
| LOC1-T04 | `catalogue_test.dart` — no Client-owned unconfirmed value is baked in | open items #6, #9; DES-32 |
| LOC1-T05 | `string-lint.test.mjs` — every message carries a provenance description | DES-31, DES-33 |
| LOC1-T06 | `ph_formats_test.dart` — the Manila offset, and a UTC-evening instant is already tomorrow | NFR-LOC-02 |
| LOC1-T07 | `ph_formats_test.dart` — the device timezone is never consulted | NFR-LOC-02 |
| LOC1-T08 | `ph_formats_test.dart` — 12-hour AM/PM, never 24-hour; midnight and noon | NFR-LOC-02 |
| LOC1-T09 | `ph_formats_test.dart` — dates match the Annex A-2 forms | NFR-LOC-02, DES-01 |
| LOC1-T10 | `ph_formats_test.dart` — peso sign, two decimals, never another currency | NFR-LOC-02 |
| LOC1-T11 | `ph_formats_test.dart` — the `BuildContext` extension formats at the ambient locale | NFR-LOC-02 |
| LOC1-T12 | `locale_engine_test.dart` — English selectable, pseudo supported but never selectable | SF-16 |
| LOC1-T13 | `locale_engine_test.dart` — no locale is offered that the catalogue cannot render | SF-16, SF-26 |
| LOC1-T14 | `locale_engine_test.dart` — resolution: explicit → device → fallback, incl. corrupt tags | SF-16, FR-SET-02 (consumer) |
| LOC1-T15 | `locale_engine_test.dart` — a change applies app-wide and persists | FR-SET-02 (consumer) |
| LOC1-T16 | `locale_engine_test.dart` — an unrenderable locale is refused, not ignored | SF-26 |
| LOC1-T17 | `pseudo_localisation_test.dart` — every message, both locales, 100/150/200%, zero truncation | SF-16, SF-03, AC-A-13 (consumer) |
| LOC1-T18 | `pseudo_localisation_test.dart` — every rendered pseudo string keeps both guillemets | AC-A-13 (consumer) |
| LOC1-T19 | `pseudo_localisation_test.dart` — the navigation bar under the longest-string sample | SF-16, WN-012 |
| LOC1-T20 | `string-lint.test.mjs` — the NFR-LOC-01 lint, incl. its negative cases and the clean spine | NFR-LOC-01, AC-N-05 |

---

## 8. What DSG-1 is being asked to confirm

1. **The format** — ARB, with the deck maintained as a spreadsheet and exported to it.
2. **The key convention** — `<area><Element>`, named for the step rather than its number.
3. **The provenance rule** — every entry's description names its annex screen or its owner.
4. **The parameter rule** — unconfirmed Client-owned values stay parameters.
5. **The transcription already in the catalogue** — 72 messages from Annex A, Annex A-2's navigation
   labels, the support panel and the security notice, all verbatim under DES-33. This is the item
   most worth a careful read: it is content in DSG-1's territory, transcribed rather than authored,
   and put there so ONB-1 has strings to consume instead of inventing.
6. **The readability scores** — DES-31 and SF-15 require Grade 5–6 readability recorded per string.
   The ARB `description` field can carry it, or a parallel column in the spreadsheet can. LOC-1 has
   **not** scored the transcribed copy: SF-15 belongs to DSG-1 and the copy is the Client's.

Raised as `WN-013`.
