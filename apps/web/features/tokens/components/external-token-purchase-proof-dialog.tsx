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
import { useExternalTokenPurchaseProofUrlMutation } from "@/features/tokens/api/tokens.hooks"

/** Inline viewer for a Quanby bank-transfer proof (image, or PDF in an iframe). */
export function ExternalTokenPurchaseProofDialog({
	paymentIntentId,
	title = "Proof of payment",
	description,
	onOpenChange,
}: {
	paymentIntentId: string | null
	title?: string
	description?: string | null
	onOpenChange: (open: boolean) => void
}) {
	const proofUrl = useExternalTokenPurchaseProofUrlMutation()
	const { mutate, reset } = proofUrl

	React.useEffect(() => {
		if (!paymentIntentId) return
		reset()
		mutate(paymentIntentId, {
			onError: err => {
				onOpenChange(false)
				toast.error(getOrpcMutationErrorMessage(err, "Could not open the proof of payment"))
			},
		})
	}, [mutate, onOpenChange, paymentIntentId, reset])

	const proof = proofUrl.data
	const proofIsImage = Boolean(proof?.mimeType?.startsWith("image/"))

	return (
		<Dialog open={Boolean(paymentIntentId)} onOpenChange={onOpenChange}>
			<DialogContent className="flex h-[85vh] max-w-3xl flex-col gap-3 sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					{description ? <DialogDescription>{description}</DialogDescription> : null}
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
