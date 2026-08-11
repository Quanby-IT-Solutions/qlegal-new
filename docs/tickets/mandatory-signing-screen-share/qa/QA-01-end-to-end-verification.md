# QA-01 End-to-End Verification

**Status:** Planned

**Goal:** Verify mandatory screen sharing works through a real meeting/session signing flow.

## Prerequisites

- Backend and web dev servers running.
- A confirmed in-session appointment with at least two pending signers, or one signer plus ENP/notarial signing.
- Browser permissions allow screen sharing.

## Start Commands

```bash
pnpm --filter @repo/backend dev
pnpm --filter @repo/web dev
```

## Manual Test Cases

### Client or Principal Signing

1. Sign in as the client/principal.
2. Join the meeting.
3. Click the available signing action.
4. Confirm the dialog appears with title `Share your screen before signing`.
5. Confirm `Continue to signing` is disabled before screen sharing starts.
6. Click `Start screen sharing`.
7. Select a screen/window in the browser picker.
8. Confirm `Continue to signing` becomes enabled.
9. Click `Continue to signing`.
10. Confirm signing opens.

### Next Signer Prompt

1. Complete the first signer’s signing turn.
2. Sign in as the next pending signer.
3. Join the same meeting.
4. Click their signing action.
5. Confirm the screen-share dialog appears again for this signer.

### ENP Signing

1. Sign in as the ENP.
2. Join the meeting.
3. Click the ENP/notarial signing or sealing action.
4. Confirm the screen-share dialog appears.
5. Start screen sharing.
6. Continue to signing.
7. Confirm ENP signing opens.

## Automated Verification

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

## Acceptance Criteria

- Every signer is prompted on their own signing turn.
- Signing cannot open before screen sharing is active.
- The next signer is prompted even when a previous signer already acknowledged.
- ENP signing is also gated.
- No typecheck or focused test failures remain.
