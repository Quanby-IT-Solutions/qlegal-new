# FE-01 Web Screen-Share Hooks

**Status:** Planned

**Goal:** Add frontend TanStack Query hooks for the signing screen-share gate.

## Files

- Modify: `apps/web/features/appointments/api/meeting.hooks.ts`

## Interface

Co-locate this type in `meeting.hooks.ts`:

```ts
type SigningScreenShareGateInput = {
	appointmentId: string
	targetKind: "document" | "enb_entry"
	targetId: string
	signerRole: "notary" | "principal" | "witness" | "enp"
}
```

Add hooks:

- `useSigningScreenShareStatusQuery(input, enabled)`
- `useAcknowledgeSigningScreenShareMutation(appointmentId)`

## Acceptance Criteria

- Status query reads `appointment.getSigningScreenShareStatus`.
- Acknowledgment mutation calls `appointment.acknowledgeSigningScreenShare`.
- Mutation invalidates the status query for the same target and role.
- Types are co-located; no app-level type-only file is created.

## Verification

```bash
pnpm --filter @repo/web typecheck
```
