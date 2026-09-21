# NPR-1 browser QA

The Chrome extension was not connected in this session, so the page was driven headlessly
with the repository's own Playwright (`packages/e2e-web`). The harness rendered the
**production** `UploadModeSection` — the component the principal upload form uses — at
1440×1100 and 390×844.

## Proven

- `hybridOffered: false` on both viewports. The only principal-facing modes are
  `Remote (REN)` and `In-person (IEN)`, now derived from the contract's
  `PRINCIPAL_SELECTABLE_SESSION_MODES` rather than from a commented-out entry in a web-local
  table.
- The recording preference is offered for Remote and **not** for In-person.
- Switching to In-person resets the preference to `false`; opting in on Remote yields
  `true`. Both readings come from the component's own state, printed to `qa-state`.
- No horizontal overflow at 390 px on either profile.
- The first Tab stop is a real `BUTTON`, so the mode choices are keyboard-reachable.

## Recorded, not caused by this ticket

- `GET http://localhost:3201/api/v1/auth/get-session net::ERR_CONNECTION_REFUSED` — the app
  shell's session probe. No backend runs against this isolated component harness, and the
  component under test issues no requests of its own.
- The Google Analytics beacon aborts on context teardown. NPF-1 recorded the same thing.

The temporary `/visual-qa-npr1` page used to mount the component was deleted after the run;
it is not part of the commit.
