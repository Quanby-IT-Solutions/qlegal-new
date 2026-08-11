# FE-03 LiveKit Signing Screen-Share Gate

**Status:** Planned

**Goal:** Build a LiveKit-aware gate that starts screen sharing and runs signing only after screen share is active and acknowledged.

## Files

- Create: `apps/web/features/appointments/components/meeting/signing-screen-share-gate.tsx`
- Test: `apps/web/features/appointments/components/meeting/signing-screen-share-gate.test.tsx`

## Interface

```ts
type SigningScreenShareGateHandle = {
	requireScreenShareBeforeSigning: (
		input: {
			targetKind: "document" | "enb_entry"
			targetId: string
			signerRole: "notary" | "principal" | "witness" | "enp"
		},
		afterReady: () => Promise<void> | void
	) => void
}
```

## Behavior

- Use `useLocalParticipant()` from LiveKit.
- If screen sharing is not active, open `SigningScreenShareDialog`.
- `Start screen sharing` calls `localParticipant.setScreenShareEnabled(true)`.
- `Continue to signing` records acknowledgment through `useAcknowledgeSigningScreenShareMutation`.
- After acknowledgment succeeds, call `afterReady`.
- If LiveKit screen-share start fails, show a toast with a useful error message.

## Acceptance Criteria

- When `isScreenShareEnabled` is false, signing action does not run immediately.
- When screen sharing becomes active, Continue is enabled.
- Continue records acknowledgment before calling the signing action.
- The component is rendered inside `LiveKitRoom` so LiveKit context exists.

## Verification

```bash
pnpm --filter @repo/web test features/appointments/components/meeting/signing-screen-share-gate.test.tsx
pnpm --filter @repo/web typecheck
```
