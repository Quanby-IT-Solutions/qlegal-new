# B10 — Backend: cleanup legacy commission_hearing branching

**Layer:** backend (+ light frontend grep)
**Depends on:** B09, F03 (run last)

## Goal

Remove the commission-hearing special-casing now living inside the appointment/session code, once the
new module owns the flow.

## Files to create / modify

- **Modify** `apps/backend/src/modules/v1/sessions/sessions.service.ts`
  - Remove the `isCommissionHearing` special-case branch in `lobbyCheck` (it skipped notarial-act
    gates for hearings). Guard removal so any **legacy** `kind="commission_hearing"` appointment rows
    still open, OR document a backfill that migrates them into `commission_hearing_rooms`.
- **Audit** — grep `kind === "commission_hearing"` (and `"commission_hearing"`) across
  `apps/backend` and `apps/web`; route each remaining reference to the new module or mark it
  legacy-only with a comment.

## Implementation notes

- Do **not** narrow the `appointments.kind` `$type` union in this ticket — keep `"commission_hearing"`
  to preserve legacy data. Enum narrowing + a backfill migration is a separate future ticket.
- If production has no legacy hearing appointments, removal is clean; otherwise leave the legacy read
  path intact.

## Acceptance criteria

- No new code path creates or branches on `commission_hearing` appointments for the active flow.
- Legacy hearings (if any) remain openable, or a documented backfill exists.
- Normal notarial appointment meetings are unaffected.
- `pnpm lint && pnpm typecheck` pass.

## Commit

`refactor(commission-hearing): drop legacy commission_hearing branching [B10]`
