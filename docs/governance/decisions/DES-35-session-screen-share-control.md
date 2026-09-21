# DES-35 — A sixth session control, drawn only where the platform can share a screen

**Status:** Proposed · **Decided:** 2026-09-07 · **Owner:** VID-2 · **TOR:** FR-VID-04, SF-07, SF-10, AC 1

## Decision

The notarial session screen gains a **Share screen** control alongside the approved five
(microphone, camera, speaker, help, end). It is drawn **only on a platform that can actually
publish a screen** — Android today, iOS once its Broadcast Upload Extension exists — so a build
that cannot share still shows exactly the five Annex A-2 screen 7 approves.

Annex A-2 approves five controls and VID-2's AC 1 says the set is "limited to" them, so this is a
deliberate deviation and is recorded here for the Client's decision.

## Context

The app can already *receive* a screen share: it renders the notary's, labels it "Your notary is
sharing their screen", and lets the user swap it with the camera. It could not *send* one. A client
asked to show something — an ID in hand, a page of a document, an error they are stuck on — had no
way to do it from the phone, and the only remedy was to describe it aloud.

There is also an existing, unmet intent in the schema.
`meeting_signing_screen_share_acknowledgments` is described as *"Mandatory screen-share
acknowledgments captured per active signing turn"*, and the backend records one with
`required: true` before each signing turn. But the web gate that collects it renders `null`:
**nothing anywhere starts a share**. Today a signer attests to screen sharing that never happens,
on web as much as on mobile. This control does not by itself close that gap — see "What this does
not do" — but it is the first half of it.

## Why a sixth control rather than somewhere else

WN-209 faced the same question for the signing action and answered it differently: that became a
full-width action *above* the control row, because signing is the act itself and not a session
control. Screen sharing is the opposite — it is exactly a session control, of the same kind as the
camera, and every video product a user has met puts it in that row. Placing it anywhere else would
be a control nobody finds.

## Why it is conditional rather than disabled

WN-198 disables the camera control on a device with no camera and says why, because a camera is a
thing the user knows they have or lack. A build without the iOS extension is not a fact about the
user's device that they can act on, and a permanently dead sixth button is clutter that teaches
people the app is broken. WN-089 settled the general rule on the sign-in screen: a control that
cannot succeed is not drawn.

The enum therefore carries six values while the row draws five or six. `SessionControl.values`
minus screen share is still exactly the approved five, and the test asserts both halves.

## Alternatives considered

**Leave mobile receive-only.** Rejected: it leaves the client unable to show the notary anything,
and leaves the acknowledgment above attesting to nothing.

**Draw it everywhere and fail on iOS.** Rejected — this is WN-089's defect exactly.

**Put it in the header beside chat.** Rejected: the header is navigation and status, and a capture
control hidden there is both undiscoverable and easier to hit by accident.

## What this does not do

- **It does not make the signing acknowledgment true.** That needs the web client to share as well,
  and a decision about whether signing should be *blocked* until a share is live. Both are open.
- **It does not work on iOS.** That needs a Broadcast Upload Extension target, an App Group and its
  own provisioning profile. Until then `ScreenShareSupport.hasIosBroadcastExtension` is false and
  the control is absent on iOS. The iOS Simulator cannot screen share at all, extension or not.

## Consequences

- Android gains two manifest permissions (`FOREGROUND_SERVICE`,
  `FOREGROUND_SERVICE_MEDIA_PROJECTION`) and one declared service, and the store listing will show
  them.
- One new dependency, `flutter_background`, which holds the media-projection foreground service.
  Neither `livekit_client` nor `flutter_webrtc` ships a service class; this is the package LiveKit's
  own README and example use for it.
- While sharing, Android posts a permanent notification the user cannot dismiss. Its words are in
  the catalogue (`vidShareServiceTitle`, `vidShareServiceBody`) and name where to stop the share.
