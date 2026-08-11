"use client"

import * as React from "react"
import { useLocalParticipant } from "@livekit/components-react"
import { toast } from "sonner"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useAcknowledgeSigningScreenShareMutation } from "@/features/appointments/api/meeting.hooks"

import { SigningScreenShareDialog } from "./dialogs/signing-screen-share-dialog"

type SigningScreenShareInput = {
	targetKind: "document" | "enb_entry"
	targetId: string
	signerRole: "notary" | "principal" | "witness" | "enp"
}

export type SigningScreenShareGateHandle = {
	requireScreenShareBeforeSigning: (
		input: SigningScreenShareInput,
		afterReady: () => Promise<void> | void
	) => void
}

export const SigningScreenShareGate = React.forwardRef<
	SigningScreenShareGateHandle,
	{ appointmentId: string }
>(function SigningScreenShareGate({ appointmentId }, ref) {
	const { localParticipant, isScreenShareEnabled } = useLocalParticipant()
	const acknowledge = useAcknowledgeSigningScreenShareMutation(appointmentId)
	const [open, setOpen] = React.useState(false)
	const [pending, setPending] = React.useState<{
		input: SigningScreenShareInput
		afterReady: () => Promise<void> | void
	} | null>(null)

	const runAfterAcknowledgment = React.useCallback(
		async (
			input: SigningScreenShareInput,
			afterReady: () => Promise<void> | void
		) => {
			await acknowledge.mutateAsync(input)
			await afterReady()
		},
		[acknowledge]
	)

	React.useImperativeHandle(
		ref,
		() => ({
			requireScreenShareBeforeSigning(input, afterReady) {
				if (isScreenShareEnabled) {
					void runAfterAcknowledgment(input, afterReady)
					return
				}

				setPending({ input, afterReady })
				setOpen(true)
			},
		}),
		[isScreenShareEnabled, runAfterAcknowledgment]
	)

	async function startScreenShare() {
		try {
			await localParticipant.setScreenShareEnabled(true)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not start screen sharing."))
		}
	}

	async function continueToSigning() {
		if (!pending || !isScreenShareEnabled) return

		const action = pending.afterReady
		const input = pending.input
		await acknowledge.mutateAsync(input)
		setOpen(false)
		setPending(null)
		await action()
	}

	return (
		<SigningScreenShareDialog
			open={open}
			isScreenShareActive={isScreenShareEnabled}
			isSubmitting={acknowledge.isPending}
			onStartScreenShare={() => void startScreenShare()}
			onContinue={() => void continueToSigning()}
			onOpenChange={setOpen}
		/>
	)
})
