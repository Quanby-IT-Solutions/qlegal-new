# Brand asset manifest — what the app needs from the Client asset pack

**Raised by:** ONB-1 · **Status: issued to the Client — Project Owner**
**Open item:** #13 (brand asset pack and brand guidelines, incl. Qee asset set) · **Also:** DES-07 `[TO BE CONFIRMED]`
**TOR:** DES-06, DES-07, DES-08, DES-09, DES-10, DES-11 · **Note:** `WN-022`

Open item #13 has been open since M1 and now blocks the whole `ONB` epic rather than one
screen. The usual failure mode for an asset request is that it is answered partially —
a logo arrives, work resumes, and a missing mascot pose stops the same epic again three
screens later. This manifest lists **everything** the Annex A and Annex A-2 screens need,
derived from the ticket text rather than guessed, so #13 can be closed once.

**DES-10 is why the list must be complete:** Qee "MUST NOT be redrawn, re-posed or animated
beyond the asset set approved by the Client". A pose the pack does not contain cannot be
produced by the Developer — it needs Client approval under DES-03. Discovering that at
ONB-10 costs a sprint; knowing it now costs an email.

---

## 1. Where the assets will land, and what exists today

`apps/mobile/pubspec.yaml` declares **no `assets:` section**, and `apps/mobile/assets/`
does not exist. That is deliberate: no stand-in artwork was drawn, and no placeholder was
committed that could later be mistaken for an approved asset. FND-1's `QGuidanceSlot` takes
the mascot as a caller-supplied `Widget?` and renders correctly with `null`, so the
component layer is ready and empty.

The pipeline is created by the first ticket that has a real asset to put in it.

## 2. The Quanby Legal lockup (DES-06, DES-07) — **RESOLVED, from the Client's own web app**

**Found and shipped.** `apps/web/public/` in this repository — the Client's production web
app — carries the Quanby Legal lockup and the mark. Those are Client-supplied brand
material, so using them satisfies DES-06's "exactly as supplied" without anything being
redrawn or re-composed. They are copied unmodified into `apps/mobile/assets/brand/` and
downscaled into Flutter's resolution buckets; downscaling re-authors no pixel.

| Manifest item | Source | Shipped as |
|---|---|---|
| L-1 mark | `qlegal-mark.png` (1024², alpha) | `assets/brand/quanby-legal-mark.png` @1x/2x/3x |
| L-2, L-3, L-4 lockup | `qlegal_long.png` (821 × 304) | `assets/brand/quanby-legal-lockup.png` @1x/2x/3x |

The horizontal arrangement is the one Annex A screen 1 uses. Rendered evidence:
`build/evidence/onb-1/brand-lockup@100.png`.

**DES-07 is still open.** Minimum clear space and minimum reproduction size remain
`[TO BE CONFIRMED]`, so `QBrandLockup` applies **no padding of its own** — the calling
screen spaces it with FND-1 tokens, and when the guidelines arrive clear space becomes a
constant in one place rather than an assumed number already scattered across ten screens.

**Caveat worth recording:** these files came from the web app's public directory, not from a
brand pack issued under DES-07. If the pack differs, replacing them is a file swap with no
code change — the widget sizes from a recorded ratio, so a re-export of a different shape is
letterboxed rather than silently changing the brand's geometry.

### Original request (retained for the record)

Required by ONB-1 and, per DES-06, wherever the mark appears.

| # | Asset | Notes |
|---|---|---|
| L-1 | Circular gradient mark — the magnifier/scales motif | Exactly as supplied; DES-06 forbids recolouring or effects |
| L-2 | "QUANBY LEGAL" wordmark | Two-line lockup as drawn in `01-welcome.png` |
| L-3 | "QUANBY SOLUTIONS, INC." supporting line | Appears above the wordmark in the annex |
| L-4 | Combined lockup (L-1 + L-2 + L-3) | The arrangement ONB-1 renders |

**DES-07 is itself marked `[TO BE CONFIRMED]`** — minimum clear space and minimum
reproduction size "MUST follow the Brand Guidelines supplied by the Client". Without those
two numbers the lockup cannot be laid out to specification at any scale, and at 200% font
scale (SF-03) the surrounding text grows while the mark does not, so clear space is the
constraint that decides whether the lockup reflows or shrinks. **A value must not be
assumed.** Supply the Brand Guidelines, or state the two numbers directly.

## 3. The Qee pose set (DES-08, DES-10) — **STILL OUTSTANDING, and now the whole of #13**

Searched: there is **no Qee, owl or mascot asset anywhere in this repository** — not in the
web app's public directory, not in `partners/`, not in the onboarding illustrations, which
are marketing screenshots of the web product. DES-10 forbids drawing one, so none exists and
a test asserts none appears.

This is now the entire remaining content of open item #13, and it is what still blocks
ONB-1's first acceptance criterion.

Every pose named in a ticket's acceptance criteria. Each is binding: the criterion says the
screen "matches the attached" annex sheet.

| # | Pose | Required by | Source |
|---|---|---|---|
| Q-1 | Waving | ONB-1 | "Qee waving" |
| Q-2 | Writing | ONB-4 | "Qee writing illustration" |
| Q-3 | Holding an envelope | ONB-5 | "Qee with envelope" |
| Q-4 | Sent-state illustration | ONB-6 | "sent-state illustration" |
| Q-5 | Holding an ID | ONB-7 | "Qee holding an ID" |
| Q-6 | Head-turn guidance | ONB-9 | Liveness instruction imagery — **informative**, not decorative (DES-11) |
| Q-7 | Celebration | ONB-10 | "celebration Qee" |
| Q-8 | Home / neutral presence | NAV-1 (Annex A-2 screen 1) | "Qee present"; also the empty states, where "Qee guides the first action" |

Q-6 is the one to check first. The others are illustrations; Q-6 carries **instructional
content** — it tells the user which way to turn their head — so it needs a description as
well as artwork (see §5), and a pose that does not clearly read as "turn right" fails the
requirement regardless of how well it is drawn.

Q-8's empty states may need more than one pose. FR-NAV-06 and FR-GEN-09 require Qee to
guide the first action on the no-documents, no-notifications and no-invitations states; if
one neutral pose is intended to serve all three, please say so, because the alternative is
three requests later.

## 4. Technical requirements

| Requirement | Value | Why |
|---|---|---|
| Format — Qee | PNG with alpha, or WebP | The annex art is a 3-D render; vector is not expected |
| Format — lockup | SVG **or** PNG with alpha | SVG needs a new dependency (`flutter_svg`); state a preference and we will size the decision |
| Densities | `@1x`, `@2x`, `@3x` | Flutter's standard resolution-aware buckets |
| Largest bucket | Qee ≤ 1024 px on the long edge; lockup ≤ 512 px | Binary size is bounded by PERF-06 (open item #16, provisionally 80 MB) |
| Background | Transparent | The annex composites Qee over a tinted surface |
| Colour profile | sRGB | Anything else shifts the brand purples on device |
| Naming | Stable, one file per pose | Renaming an asset later is a code change in every screen that uses it |

## 5. Accessibility classification (DES-11) — needed with the artwork

FND-3 makes image classification a compile-time requirement: `QImageSemantics` is a sealed
type with `.decorative()` and `.informative(String)`, and an unclassified image does not
compile. So each asset needs one of two answers, and **the answer is a content decision, not
a technical one**:

* **Decorative** — hidden from screen readers. Correct for Q-1, Q-2, Q-3, Q-5, Q-7 if they
  illustrate copy that already says everything.
* **Informative** — needs a description conveying *what the image tells the user*. Q-6
  certainly; "turn your head slowly to the right", not "an owl turning its head".

The descriptions are user-facing copy and belong in the Copy Deck (DES-31, `WN-013`).

## 6. Decisions requested

1. Supply the asset pack covering L-1..L-4 and Q-1..Q-8, or name the poses it does not
   contain so DES-03 approval can be sought before the screen that needs them is scheduled.
2. Supply the Brand Guidelines, or state DES-07's minimum clear space and minimum
   reproduction size directly.
3. State the lockup format preference (§4).
4. Confirm the decorative/informative classification per asset (§5).
5. Confirm whether Q-8 serves all three empty states or whether separate poses are intended.
