# TS-04 — Orientation policy

**Status:** **Proposed — awaiting Client approval** (raised as `WN-004`) · **Raised:** 2026-08-27 (M0)
**Owner:** GOV-1 · **TOR:** TS-04, DES-01, DES-36, SF-03, SF-13

## Proposed decision

**Lock the application to portrait, with the notarial video session exempt.**

| Surface | Orientation |
|---|---|
| All screens except the video session | Portrait only |
| VID-1 pre-join lobby, VID-2 live session | Portrait **and** landscape, both fully functional |

TS-04 requires the orientation decision to be justified in the Design Specification, so this record is the
justification. It is **not applied in code until the Client approves it** — the app currently ships the
Flutter default (all orientations except upside-down on iPhone) and stays that way until then.

## Justification

1. **There is no approved landscape design.** Annex A (10 screens) and Annex A-2 (11 screens) are supplied as
   portrait single-column layouts. DES-01 makes them binding and DES-36 makes non-conformance **S2 by
   definition**. Supporting landscape everywhere would mean inventing 21 landscape layouts with no approved
   reference — every one of which is an S2 finding waiting for QA-1.
2. **Landscape fights the senior-friendly rules.** SF-03 requires zero truncation at 200% font scale and
   SF-13 requires the primary action to stay reachable with the keyboard open. In landscape at 200% scale,
   a phone viewport leaves roughly a third of the vertical space, so form screens become a scrolling strip
   with the primary action pushed off-screen. Portrait is where the SF-* criteria are actually satisfiable.
3. **One orientation halves the accessibility evidence burden.** The FND-2 harness captures every screen at
   three font scales. Two orientations doubles that to six captures per screen across 21+ screens, at both
   platforms, for every wave gate — for layouts nobody approved.
4. **The video session is the genuine exception, and the TOR says so.** TS-04 explicitly requires that where
   orientation is locked, the video session MUST still function correctly when rotated. A notarial session is
   long, often on a propped or held device, and landscape is a reasonable way to hold a phone through it.

## Consequences

- Carried into **VID-2** as a build obligation, not an afterthought: rotation mid-session must not drop the
  LiveKit connection, must not lose signature-capture state, and must keep the mic/camera/speaker/leave/help
  controls at SF-10 sizing in both orientations. VID-1's lobby checks apply in both orientations too.
- Tablet/large-screen behaviour (TS-03's fourth tier) is portrait-locked as well. Whether a tablet-specific
  layout is in scope is **not** decided here; Annex A/A-2 do not cover it. Raise separately if the Client
  wants one.
- If the Client instead requires both orientations app-wide, that is a Change Request: it needs landscape
  designs for all 21 approved screens under DES-02/DES-03, and it doubles the QA-1 and QA-2 evidence packs.

## Implementation note

On approval, the lock is applied in `apps/mobile/lib/main.dart` via
`SystemChrome.setPreferredOrientations`, with the video-session routes re-enabling all orientations on entry
and restoring the lock on exit. It is **not** applied via `Info.plist` / `AndroidManifest.xml` alone, because
those cannot be relaxed per-route for the VID exemption.
