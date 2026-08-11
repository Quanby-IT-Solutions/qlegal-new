# FE-02 Mandatory Screen-Share Dialog

**Status:** Planned

**Goal:** Build the modal shown to a signer before signing when screen sharing is required.

## Files

- Create: `apps/web/features/appointments/components/meeting/dialogs/signing-screen-share-dialog.tsx`
- Test: `apps/web/features/appointments/components/meeting/dialogs/signing-screen-share-dialog.test.tsx`

## Props

```ts
type SigningScreenShareDialogProps = {
	open: boolean
	isScreenShareActive: boolean
	isSubmitting: boolean
	onStartScreenShare: () => void
	onContinue: () => void
	onOpenChange: (open: boolean) => void
}
```

## Required Copy

Title:

```txt
Share your screen before signing
```

Body:

```txt
For notarial compliance, your screen must be shared while you complete this signing step. Start screen sharing, keep this meeting tab visible, then continue to signing.
```

Supporting note:

```txt
Screen sharing is required for every signer when it is their turn, including ENPs.
```

Buttons:

- `Start screen sharing`
- `Continue to signing`

## Acceptance Criteria

- Dialog opens with clear title and body copy.
- `Start screen sharing` is enabled when dialog is open.
- `Continue to signing` is disabled until `isScreenShareActive` is true.
- Dialog uses existing shadcn UI components and Tailwind classes.

## Verification

```bash
pnpm --filter @repo/web test features/appointments/components/meeting/dialogs/signing-screen-share-dialog.test.tsx
pnpm --filter @repo/web typecheck
```
