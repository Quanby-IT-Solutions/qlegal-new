# IEN Session Workspace Redesign

## Intent

Make the ENP's IEN workflow easier to work through by using the available page width and grouping tasks into four clear stages. After a client signs, make the appointment page explain whose turn comes next.

## Goals

- Use a full-width document workspace without the single-document width cap or nested viewport-height scroll area.
- Replace the IEN-only two-step progress bar with a four-stage stepper: Witnesses, Plot fields, Parties sign, and ENP seal.
- Group existing signer, schedule, plotting, preparation, invitation, status, seal, and document actions under their matching stage.
- Put Prepare signing session in Parties sign.
- Collect the ENP's once-per-session attestation with ENP location verification, before the seal action.
- Show the client when all required parties have signed and the ENP is next, while keeping existing join and appointment actions available.
- On the pre-signed principal's existing `/ien-sign` page, surface an ENB action when ENB signing becomes active and open the existing ENB signing route.
- Preserve the existing ENB signing path through appointment details and QChat after the ENP seal makes it available.

## Non-goals

- Change signing, attestation, location, ENB, or seal server rules.
- Build a second ENB signing implementation; `/ien-sign` should link into the existing `/enb-sign` route and preserve its server gates.
- Change the standalone QuickSign wizard.

## Approaches

1. **Four-stage guided workspace (selected):** a wide document work area with the four-stage stepper and one focused stage panel. Completed stages remain revisitable. This follows the requested sequence and keeps actions close to the stage they support.
2. **All stages expanded:** use the page width and four-stage progress guide while keeping every action visible. This makes fewer interaction changes but preserves a long, dense page.
3. **Left-rail stage navigation:** keep a persistent stage menu beside the work area. This uses horizontal space well on desktop but diverges from the supplied reference and compresses the work area on smaller screens.

## Stage contents

- **Witnesses:** review and edit principals, witnesses, ENPs, and signer schedules; save signer changes.
- **Plot fields:** launch the existing field editor, confirm placement, and replot after signer changes.
- **Parties sign:** prepare the appointment/session, complete the ENP location and attestation checks required by the flow, send signing links, review signer status, and retain link/copy actions.
- **ENP seal:** complete the existing ENP sign-and-seal ceremony, display ENB progress/actions when available, and retain notarized PDF and completion actions.

For live IEN, ENP location verification and attestation are prerequisites to sending links and appear in Parties sign. For pre-signed IEN, party attestation happens before the ENP's location and seal work, so the same location/attestation panel appears with ENP seal.

## Client return state

On in-session live IEN appointments, inspect every attached document's signer status. When every required non-ENP signer is complete and the ENP is still pending, replace the generic Join session banner copy with a waiting state that says the ENP is next. Keep the existing join action in the appointment actions.

In that same verified ENP-turn state, update the appointment status summary so it does not tell the client to return to a meeting lobby. Say that the client has signed and the ENP is next to sign and seal. Keep the existing summary copy in every other state.

## Constraints and calls

- Reuse existing query/mutation hooks and visual components; no new backend contract is expected.
- Keep ENP attestation once per IEN session and continue sending it through the existing appointment attestation mutation.
- Preserve schedule editing, signer edits, plotting/replotting, invitation status, copy links, retries, cancellation, ENB signing, PDF access, and completion controls.
- Use the existing app typography, colors, icon package, and responsive Tailwind patterns.
- ENB stays gated until the ENP seal makes it active; the client can reach the same existing ENB route from `/ien-sign`, appointment details, or QChat.
