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
import { fetchQuotePaymentProof } from "@/features/appointments/lib/export-session-charges"

interface ExternalPaymentProofDialogProps {
	appointmentId: string
	open: boolean
	onOpenChange: (open: boolean) => void
	referenceNo?: string | null
	intentId?: string | null
}

/** Shows the client's proof of a direct-to-ENP payment inline (image, or PDF in an iframe). */
export function ExternalPaymentProofDialog({
	appointmentId,
	open,
	onOpenChange,
	referenceNo,
	intentId,
}: ExternalPaymentProofDialogProps) {
	const [proof, setProof] = React.useState<{ url: string; mimeType: string } | null>(null)
	const [loading, setLoading] = React.useState(false)
	const objectUrlRef = React.useRef<string | null>(null)
	const onOpenChangeRef = React.useRef(onOpenChange)
	// eslint-disable-next-line react-hooks/refs
	onOpenChangeRef.current = onOpenChange

	const clearProof = React.useCallback(() => {
		if (objectUrlRef.current) {
			URL.revokeObjectURL(objectUrlRef.current)
			objectUrlRef.current = null
		}
		setProof(null)
	}, [])

	React.useEffect(() => {
		if (!open) {
			clearProof()
			return
		}

		let cancelled = false
		setLoading(true)
		clearProof()

		void fetchQuotePaymentProof(appointmentId, intentId ?? undefined)
			.then(file => {
				if (cancelled) return
				const url = URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: file.mimeType }))
				if (cancelled) {
					URL.revokeObjectURL(url)
					return
				}
				objectUrlRef.current = url
				setProof({ url, mimeType: file.mimeType })
			})
			.catch(err => {
				if (cancelled) return
				onOpenChangeRef.current(false)
				toast.error(getOrpcMutationErrorMessage(err, "Could not open the proof of payment"))
			})
			.finally(() => {
				if (!cancelled) setLoading(false)
			})

		return () => {
			cancelled = true
		}
	}, [appointmentId, clearProof, intentId, open])

	React.useEffect(() => {
		return () => {
			if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
		}
	}, [])

	const proofIsImage = Boolean(proof?.mimeType.startsWith("image/"))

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
					{loading || !proof ? (
						<p className="text-muted-foreground p-4 text-sm">Loading proof…</p>
					) : proofIsImage ? (
						// eslint-disable-next-line @next/next/no-img-element -- session-scoped blob, not a static asset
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
