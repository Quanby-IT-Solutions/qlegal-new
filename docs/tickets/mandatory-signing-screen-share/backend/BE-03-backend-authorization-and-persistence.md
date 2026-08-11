# BE-03 Backend Authorization and Persistence

**Status:** Planned

**Goal:** Implement authenticated backend behavior for reading and recording screen-share acknowledgment per signing turn.

## Scope

Only the current target signer should be able to read/acknowledge the gate for their pending signing target.

## Files

- Modify: `apps/backend/src/modules/v1/appointments/appointments.service.ts`
- Modify: `apps/backend/src/modules/v1/appointments/appointments.controller.ts`
- Test: nearest existing appointments service/controller spec

## Required Service Methods

- `getSigningScreenShareStatus(input, ctx)`
- `acknowledgeSigningScreenShare(input, ctx)`

## Authorization Rules

- If no session user exists, return `UNAUTHORIZED`.
- For `targetKind: "document"`, require a pending `meetingSignatureRequests` row matching:
  - `appointmentId`
  - `documentFileObjectId`
  - `signerUserId`
  - `signerRole`
  - `status: "pending"`
- For `targetKind: "enb_entry"`, require a pending `meetingEnbSignatureRequests` row matching:
  - `appointmentId`
  - `id`
  - `signerUserId`
  - `status: "pending"`
- If the row is missing, return `FORBIDDEN`.

## Acceptance Criteria

- Active signer receives `{ required: true, acknowledged: false }` before acknowledgment.
- Acknowledgment upserts a row keyed by appointment, target, signer, and role.
- Active signer receives `{ required: true, acknowledged: true }` after acknowledgment.
- Non-target participants cannot acknowledge another signer’s turn.
- The next signer is not considered acknowledged by a previous signer’s row.

## Suggested Tests

```ts
it("requires the assigned principal to screen share before document signing", async () => {
	// Seed appointment + meetingSignatureRequests row for signerUserId "client-1".
	// Call getSigningScreenShareStatus as "client-1".
	// Expect { required: true, acknowledged: false, targetKind: "document" }.
})

it("records screen share acknowledgment for the current signer only", async () => {
	// Seed appointment + pending signature request for "client-1".
	// Call acknowledgeSigningScreenShare with screenShareActive: true.
	// Expect acknowledged true and one DB row for client-1.
})

it("rejects acknowledgment from a participant who is not the target signer", async () => {
	// Seed request for "client-1"; call as "other-user".
	// Expect FORBIDDEN.
})
```

## Verification

```bash
pnpm --filter @repo/backend test appointments
pnpm --filter @repo/backend typecheck
```
