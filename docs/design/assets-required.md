# Assets still needed — mobile

**Updated 2026-09-09: six of seven delivered.** One file outstanding. Audited 2026-09-08 against `apps/mobile`.

Related: [`docs/governance/onb-brand-asset-manifest.md`](../governance/onb-brand-asset-manifest.md)
— the original request issued to the Client (open item #13). It covers the Qee poses only;
this file adds the platform assets it never included, and records what has since been
delivered.

---

## Delivered 2026-09-09

| Item | Landed as |
|---|---|
| Q-4 `sent`, Q-6 `head_turn`, Q-7 `celebration`, Q-8 `neutral` | `assets/brand/qee/` — all nine poses now present |
| Android adaptive icon | `mipmap-*/ic_launcher_foreground.png` + `mipmap-anydpi-v26/ic_launcher.xml` |
| Android launcher icon | `mipmap-*/ic_launcher.png`, now with alpha |
| Android splash | `drawable-*/launch_image.png` + `launch_background.xml` |

Sources preserved at `docs/design/qee/*.source.json`; the bundled poses are regenerated
from them with `scripts/design/optimise-qee-lottie.py`, so the optimisation is reproducible
rather than a one-off.

---

## 1. Google mark for the sign-in button

`assets/brand/google-mark.svg` — **Google's official file, unmodified.**

The "Continue with Google" button on the login screen carries no logo. Not drawn here on
purpose: Google's Sign-In branding guidelines require the mark as supplied, and an
approximation of a four-colour trademark redrawn by hand would be both visibly wrong and
not ours to author.

Download from Google's own branding page — it is one file, and the call site is one line
once it exists. It does **not** belong in `assets/icons/`: that set is monochrome SVG that
takes its colour from `IconTheme`, and this mark must never be recoloured.

---

## 2. Re-export needed: `qee-holding_id`

Not missing, but wrong. It runs at **25 fps** while every other pose runs at **12.5 fps** —
same 38 frames, no layer time-stretch — so it animates at double speed. Qee waves at a
normal pace on the welcome screen, then holds an ID at twice that pace two taps later.

An export setting, not a design choice. Not fixable in code; Lottie honours the file's own
frame rate.

---

## 3. Open question

Does `neutral` (Q-8) serve **all three** empty states, or are separate poses intended?
Carried over unanswered from the brand asset manifest.

---

## Already delivered — nothing needed

| Asset | Location |
|---|---|
| Qee poses (5 of 9) | `waving`, `writing`, `envelope`, `thinking`, `holding_id` |
| iOS app icon | `ios/Runner/Assets.xcassets/AppIcon.appiconset/` — full size set |
| Android notification icon | `res/drawable-*/ic_stat_notify.png` — all five densities |
| Brand lockup and mark | `assets/brand/` with 2.0x / 3.0x buckets |
| Onboarding backdrop | `assets/brand/onboarding-backdrop.webp` |
| Domain icons | `assets/icons/notarial-seal.svg`, `signed-document.svg` |
| Illustrations | `assets/illustrations/` — sample ID, add document, scan document |

---

## Notes on supplying these

**Send the largest clean version.** Mobile raster assets ship at 1x with `2.0x`/`3.0x`
variants generated from the source; the three illustrations added on 2026-09-08 went from
2.3 MB of source to 748 KB shipped this way. Binary size is not a constraint here — PERF-06
allows 80 MB per platform and the whole Qee pack is 2.8 MB.

**Transparency matters** for anything that is not a full-bleed photograph. The Android
launcher icon is the current example of what its absence costs.

**Informative art needs a sentence.** Anything classified informative under DES-11 needs a
description of *what it tells the user*, not what it depicts — "Turn your head slowly to the
right", not "an owl turning its head". Applies to `head_turn`.
