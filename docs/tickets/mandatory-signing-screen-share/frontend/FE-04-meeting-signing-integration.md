# FE-04 Meeting Signing Integration

**Status:** Planned

**Goal:** Require the screen-share gate before all in-meeting signing entry points.

## Files

- Modify: `apps/web/features/appointments/components/appointment-meeting-content.tsx`

## Scope

Integrate `SigningScreenShareGate` with:

- DocOnChain document signing from `gatedDocumentSigning.handleSignClick`
- ENB in-app signing from `EnbSigningModal`
- ENP/notarial signing actions where the ENP signs or seals during the meeting

## Implementation Notes

Add a ref:

```ts
const signingScreenShareGateRef = React.useRef<SigningScreenShareGateHandle | null>(null)
```

Render the gate inside `<LiveKitRoom>`:

```tsx
<SigningScreenShareGate ref={signingScreenShareGateRef} appointmentId={appointmentId} />
```

Wrap document signing:

```ts
signingScreenShareGateRef.current?.requireScreenShareBeforeSigning(
	{
		targetKind: "document",
		targetId: documentId,
		signerRole: role === "enp" ? "enp" : role,
	},
	() => documentSigning.handleSignClick(email, documentId, role)
)
```

Wrap ENB signing:

```ts
signingScreenShareGateRef.current?.requireScreenShareBeforeSigning(
	{
		targetKind: "enb_entry",
		targetId: requestId,
		signerRole: "principal",
	},
	() => onSignEnbEntry(requestId, acknowledgment, signatureImageData)
)
```

If ENP ENB signing uses a notary role in this flow, map it to:

```ts
signerRole: "enp"
```

## Acceptance Criteria

- Client/principal signing opens only after active screen share.
- Witness signing opens only after active screen share.
- ENP/notarial signing opens only after active screen share.
- Previous signer acknowledgment does not skip the next signer’s prompt.
- If the gate is not ready, the user sees: `Meeting controls are still loading. Try signing again in a moment.`

## Verification

```bash
pnpm --filter @repo/web test features/appointments/components/meeting/signing-screen-share-gate.test.tsx
pnpm --filter @repo/web typecheck
```
