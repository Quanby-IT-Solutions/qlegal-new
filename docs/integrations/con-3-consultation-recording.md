# CON-3: recording a consultation

**Status:** decided · **Written:** 2026-10-06 · **Owner:** Miguel Isorena (mobile); backend half for the backend owner · **Ticket:** CON-3 (Linear PAL-54)
**Refs:** SEC-08, `AppointmentPurpose.asksRecordingFor`, `estimateConsultationSessionTokenCharge`

## Decision

**The recording Qredit on a consultation is a bug, not a pricing intention.** A charge whose
service the server refuses cannot be intended:

- `sessions.service.ts` answers a consultation's recording request with
  `recordingActive: false, reason: "skipped"`, "Server recording is not used for
  consultation sessions", and a consultation is excluded from the REN egress path.
- Yet `estimateConsultationSessionTokenCharge`
  (`packages/contracts/src/modules/v1/tokens/session-token-charge-estimate.ts:305-309`) adds
  `recordingOptInQreditTotal(input)` to the consultation total, and the stored
  `clientRecordingRequested` makes it reachable.

The same function adds `uploadLimitQreditTotal(input.uploadLimitMb)` for a consultation, which
is created with `skipTotalSizeLimit: true` (CON-4): the same shape of defect, a Qredit for
something a consultation does not have.

## What the phone does (built)

The phone never asks: `AppointmentPurpose.asksRecordingFor` is false for a consultation, so
the mode step hides the question, the draft is complete without an answer, `withPurpose` drops
a carried-over opt-in, and the create body always sends `clientRecordingRequested: false`
(commit `b34d6dc67`, tests `CON3-T01`..`T04`). CON-4 omits `uploadLimitMb` the same way
(`35e9d1101`).

## What the backend needs

`estimateConsultationSessionTokenCharge` should count the time blocks only: drop
`recordingOptInQreditTotal` and `uploadLimitQreditTotal` (and their breakdown rows) from the
consultation branch. The phone's fix stops new mobile bookings reaching either charge; web
already omits `uploadLimitMb` but still shows a recording checkbox, and any stored row with
`clientRecordingRequested: true` still bills. Backend ticket: CON-BE-2 (Linear PAL-74).
