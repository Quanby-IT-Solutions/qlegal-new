"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useExternalQuotePaymentProofUrlMutation } from "@/features/appointments/api/appointments.hooks"

interface ExternalPaymentProofDialogProps {
	appointmentId: string
	open: boolean
	onOpenChange: (open: boolean) => void
	referenceNo?: string | null
}

/** Shows the client's proof of a direct-to-ENP payment inline (image, or PDF in an iframe). */
export function ExternalPaymentProofDialog({
	appointmentId,
	open,
	onOpenChange,
	referenceNo,
}: ExternalPaymentProofDialogProps) {
	const proofUrl = useExternalQuotePaymentProofUrlMutation()
	const { mutate } = proofUrl

	React.useEffect(() => {
		if (!open) return
		mutate(appointmentId, {
			onError: err => {
				onOpenChange(false)
				toast.error(getOrpcMutationErrorMessage(err, "Could not open the proof of payment"))
			},
		})
	}, [appointmentId, mutate, onOpenChange, open])

	const proof = proofUrl.data
	const proofIsImage = Boolean(proof?.mimeType?.startsWith("image/"))

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex h-[85vh] max-w-3xl flex-col gap-3 sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle>Proof of payment</DialogTitle>
					<DialogDescription>
						{referenceNo ? `Reference no. ${referenceNo}` : "Submitted by the client"}
					</DialogDescription>
				</DialogHeader>
				<div className="bg-muted/40 min-h-0 flex-1 overflow-auto rounded-md border">
					{proofUrl.isPending || !proof ? (
						<p className="text-muted-foreground p-4 text-sm">Loading proof…</p>
					) : proofIsImage ? (
						// eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not optimizable
						<img
							src={proof.url}
							alt="Proof of payment"
							className="mx-auto h-auto max-w-full object-contain"
						/>
					) : (
						<iframe src={proof.url} title="Proof of payment" className="h-full w-full" />
					)}
				</div>
			</DialogContent>
		</Dialog>
	)
}
