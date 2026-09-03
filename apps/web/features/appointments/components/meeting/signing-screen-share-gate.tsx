"use client"

import * as React from "react"

import { useAcknowledgeSigningScreenShareMutation } from "@/features/appointments/api/meeting.hooks"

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
	const acknowledge = useAcknowledgeSigningScreenShareMutation(appointmentId)

	const runAfterAcknowledgment = React.useCallback(
		async (input: SigningScreenShareInput, afterReady: () => Promise<void> | void) => {
			await acknowledge.mutateAsync(input)
			await afterReady()
		},
		[acknowledge]
	)

	React.useImperativeHandle(
		ref,
		() => ({
			requireScreenShareBeforeSigning(input, afterReady) {
				void runAfterAcknowledgment(input, afterReady)
			},
		}),
		[runAfterAcknowledgment]
	)

	return null
})
