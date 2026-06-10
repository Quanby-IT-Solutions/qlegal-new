# Commission Hearing Opposition — Order of Execution

Goal: implement the opposition workflow from the reference rules. Any person may file a verified
written opposition before the hearing; the ENA forwards it to the applicant, grants the oppositor
access to the virtual hearing, and decides the opposition. Oppositor no-show without valid cause →
deny the opposition and proceed to grant the application.

Reuse the existing `inviteApplicant` token flow for oppositor hearing access. Opposition handling
buttons live on the **Notice of Hearing** page (decision feature, F02) and the admin detail page.

## Depends on other features

- Decision feature **F02** (notice page) for mounting the opposition list/handling UI.
- Payment feature **B05** (`issueJoinToken` edit) — land that first; this feature's B05 also edits
  `issueJoinToken`. Sequence to avoid conflicts.

## Tickets

### Backend

- [x] **B01** — `backend/B01-oppositions-table.DONE.md` — `commissionHearingOppositions` table + status enum
- [x] **B02** — `backend/B02-livekit-oppositor-role.DONE.md` — add `hearing_oppositor` LiveKit role
- [x] **B03** — `backend/B03-contracts-opposition.DONE.md` — file/list/forward/grant-access/decide contracts
- [x] **B04** — `backend/B04-service-opposition.DONE.md` — opposition service + controller
- [x] **B05** — `backend/B05-join-token-oppositor-wiring.DONE.md` — oppositor join-token/lobby + no-show rule

### Frontend

- [x] **F01** — `frontend/F01-opposition-hooks.DONE.md` — opposition hooks
- [x] **F02** — `frontend/F02-filing-route-form.DONE.md` — public opposition filing route + form
- [x] **F03** — `frontend/F03-ena-list-dialogs.DONE.md` — ENA opposition list + access/outcome dialogs
- [x] **F04** — `frontend/F04-oppositor-lobby-meeting.DONE.md` — role-aware lobby/meeting for oppositor

## Execute in order

Backend: B01 → B02 → B03 → B04 → B05 (B05 after payment-feature B05).
Frontend: F01 → F02 → F03 → F04. **F04 is the integration cap — do last** (role-awareness across
lobby/meeting touching payment + decision redirects).

## Execution Rule

After EACH ticket: `pnpm lint && pnpm typecheck`; ONE commit (only that ticket's files), subject
`feat(commission-hearing): ... [B01]`; rename to `.DONE.md` and tick the box.
Commit trailer: `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`
