# Mandatory Signing Screen Share Execution Plan

## Recommended Order

1. Backend foundation
   - `backend/done-BE-01-database-screen-share-acknowledgments.md`
   - `backend/done-BE-02-contracts-and-api-endpoints.md`

2. Backend behavior
   - `backend/done-BE-03-backend-authorization-and-persistence.md`

3. Frontend data and UI
   - `frontend/done-FE-01-web-screen-share-hooks.md`
   - `frontend/done-FE-02-signing-screen-share-dialog.md`
   - `frontend/done-FE-03-livekit-signing-screen-share-gate.md`

4. Meeting integration
   - `frontend/done-FE-04-meeting-signing-integration.md`

5. Final verification
   - `qa/done-QA-01-end-to-end-verification.md`

## Dependency Graph

- `BE-01` must finish before `BE-03`, because backend persistence depends on the acknowledgment table.
- `BE-02` must finish before `BE-03` and `FE-01`, because backend handlers and frontend hooks consume the contract.
- `BE-03` must finish before full manual QA, because the UI needs persisted per-signer acknowledgment behavior.
- `FE-01` must finish before `FE-03`, because the gate uses the status query and acknowledgment mutation.
- `FE-02` must finish before `FE-03`, because the gate renders the dialog.
- `FE-03` must finish before `FE-04`, because meeting signing entry points call the gate handle.

## Implementation Checkpoints

### Checkpoint 1: Persistence and Contracts

Complete:

- `BE-01`
- `BE-02`

Verify:

```bash
pnpm --filter @repo/db typecheck
pnpm --filter @repo/contracts typecheck
```

Expected result:

- DB schema includes `meeting_signing_screen_share_acknowledgments`.
- Contracts expose status and acknowledgment endpoints for a signing turn.

### Checkpoint 2: Backend Behavior

Complete:

- `BE-03`

Verify:

```bash
pnpm --filter @repo/backend test appointments
pnpm --filter @repo/backend typecheck
```

Expected result:

- Only the active signer can acknowledge screen sharing for their own target.
- Acknowledgment persists per appointment, target, signer, and role.
- Unauthorized or non-target participants receive an auth/forbidden error.

### Checkpoint 3: Frontend Gate

Complete:

- `FE-01`
- `FE-02`
- `FE-03`

Verify:

```bash
pnpm --filter @repo/web test features/appointments/components/meeting/dialogs/signing-screen-share-dialog.test.tsx
pnpm --filter @repo/web test features/appointments/components/meeting/signing-screen-share-gate.test.tsx
pnpm --filter @repo/web typecheck
```

Expected result:

- The dialog blocks Continue until screen share is active.
- The gate starts LiveKit screen share and records acknowledgment before running the signing action.

### Checkpoint 4: Meeting Integration

Complete:

- `FE-04`

Verify:

```bash
pnpm --filter @repo/web test features/appointments/components/meeting/signing-screen-share-gate.test.tsx
pnpm --filter @repo/web typecheck
```

Expected result:

- Document signing and ENB/ENP signing entry points call the screen-share gate before opening signing.

## Final Verification

Run:

```bash
pnpm --filter @repo/db typecheck
pnpm --filter @repo/contracts typecheck
pnpm --filter @repo/backend typecheck
pnpm --filter @repo/web typecheck
pnpm --filter @repo/backend test appointments
pnpm --filter @repo/web test features/appointments/components/meeting/dialogs/signing-screen-share-dialog.test.tsx
pnpm --filter @repo/web test features/appointments/components/meeting/signing-screen-share-gate.test.tsx
git diff --check
```

Manual QA is defined in `qa/QA-01-end-to-end-verification.md`.

## Commit Strategy

Commit once per ticket:

```bash
git commit -m "feat: add signing screen share acknowledgment schema"
git commit -m "feat: add signing screen share appointment contracts"
git commit -m "feat: persist signing screen share acknowledgments"
git commit -m "feat: add signing screen share hooks"
git commit -m "feat: add signing screen share dialog"
git commit -m "feat: add LiveKit signing screen share gate"
git commit -m "feat: require screen share before meeting signing"
```
