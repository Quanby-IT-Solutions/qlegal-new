# HRD-1 — screenshot and screen-recording protection matrix (SEC-06)

**Status:** delivered at M2 · **Owner:** Developer Tech Lead · **Source of truth:**
`apps/mobile/lib/core/security/screen_capture.dart`, asserted by `hardening-gate.mjs`

SEC-06 requires ID, notarized-document and session screens to be "protected to each
platform's extent, **with gaps documented**". The gaps are the substance of this document:
iOS cannot block a screenshot, and a matrix that implied otherwise would be worse than no
matrix, because it is the artefact a reviewer relies on.

## The matrix

| Surface (`id`) | Screens | Android | iOS | What a capture would expose |
|---|---|---|---|---|
| `id_capture` | ONB-8 — capture and review (screen 8) | **Blocked** (`FLAG_SECURE`) | App-switcher cover only | A photograph of a government ID in the camera roll — backed up to iCloud, readable by every app with photo access |
| `liveness` | ONB-9 — liveness check (screen 9) | **Blocked** | App-switcher cover only | Biometric capture in progress. A recording of the check is a replay attack against the check |
| `document_preview` | DOC-3 preview; DEL-1 notarized copy | **Blocked** | App-switcher cover only | Document content — a notarial instrument outside the app's control |
| `notarial_session` | VID-1 lobby; VID-2 live session and signature | **Blocked** | App-switcher cover only | The notarial act itself. The Rules on Electronic Notarization make the notary the custodian of the recording, not the parties |

## What "blocked" and "cover only" actually mean

**Android — `FLAG_SECURE`.** Screenshots fail, screen recording captures a black frame, and
the app-switcher thumbnail is blanked. Set and cleared by the screen's own lifecycle
(`QProtectedSurface`), not held for the session.

**iOS — no equivalent exists.** This is a platform limitation, not an omission:

* `UIApplication.userDidTakeScreenshotNotification` fires **after** the screenshot. The
  image is already in the camera roll; there is no API to prevent it.
* `UIScreen.isCaptured` reports screen recording or mirroring, but cannot stop it.
* The only preventable exposure is the app-switcher snapshot, covered on backgrounding.

**Documented gap (SEC-06):** on iOS, a deliberate screenshot of any surface in this matrix
succeeds. Every row differs between platforms; `ScreenCaptureMatrix.gaps` returns all four
and a test asserts that it does, so the gap cannot quietly close in the document while
staying open in the product.

### Options considered and rejected

| Option | Why not |
|---|---|
| Detect the screenshot and invalidate the session | Punishes the user after the fact for something they may have done by accident, and the image still exists. Would also end a notarial session mid-act. |
| Blur content while `isCaptured` is true | Blocks *recording* but not screenshots, and blurs the video session for users who legitimately mirror to a larger screen — an accessibility regression (SF-30). |
| Protect every screen | A senior user cannot then screenshot an instruction to send to the relative helping them. For that user the screenshot **is** the help channel (SF-27). Rejected deliberately; `ScreenCaptureMatrix.forId('welcome')` returns null and a test asserts it. |

**Recommendation to the Client:** accept the iOS gap and mitigate it in policy rather than
in the client — a watermark bearing the viewer's identity on notarized-document previews
(DEL-1, server-rendered) makes a leaked screenshot attributable, which is the control iOS
leaves available. Raised for decision; not built, because a watermark is Client-owned
document design.

## Verification

* `HRD1-T03` — the matrix covers what SEC-06 names, carries a rationale per surface, and
  reports the iOS gap on every row.
* `HRD1-T04` — `QProtectedSurface` sets the flag on mount and **clears it on dispose**; on
  iOS it claims nothing, because it can enforce nothing.
* `hardening-gate.mjs` — every surface protected in code appears in this document.
