"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"

import {
	useRejectDocumentReviewRequestMutation,
	type DocumentReviewRequest,
} from "../api/document-review.hooks"

interface RejectReviewDialogProps {
	request: DocumentReviewRequest | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onSuccess?: () => void
}

/** Direct / ENP-initiated bookings close in place; only true open-pool uploads are released. */
export function isOpenPoolDocumentReview(
	request: Pick<DocumentReviewRequest, "directEnpUserId" | "initiatedBy">
): boolean {
	return !request.directEnpUserId && request.initiatedBy !== "enp"
}

function declineSuccessMessage(request: DocumentReviewRequest, cancellingQuote: boolean): string {
	const pooled = isOpenPoolDocumentReview(request)
	if (cancellingQuote) {
		return pooled
			? "Quote cancelled — upload returned to the open pool"
			: "Quote cancelled — this direct request was closed and will not return to the open pool"
	}
	return pooled
		? "Request declined — upload returned to the open pool for other notaries"
		: "Request declined — this direct request was closed and will not return to the open pool"
}

export function RejectReviewDialog({
	request,
	open,
	onOpenChange,
	onSuccess,
}: RejectReviewDialogProps) {
	const reject = useRejectDocumentReviewRequestMutation()
	const [reason, setReason] = React.useState("")

	React.useEffect(() => {
		if (open) setReason("")
	}, [open])

	const canSubmit = Boolean(request) && reason.trim().length > 0
	const cancellingQuote = request?.status === "quote_sent"

	async function submit() {
		if (!request || !canSubmit) return
		try {
			await reject.mutateAsync({ id: request.id, rejectionReason: reason.trim() })
			toast.success(declineSuccessMessage(request, Boolean(cancellingQuote)))
			onOpenChange(false)
			onSuccess?.()
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not decline the request")
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{cancellingQuote ? "Cancel quote" : "Decline Request"}</DialogTitle>
					<DialogDescription className="sr-only">
						{cancellingQuote
							? "Cancel this quote and explain the reason. Direct uploads close without returning to the open pool; open-pool uploads are released for other notaries."
							: "Decline this request and explain the reason. Direct uploads close without returning to the open pool; open-pool uploads are released for other notaries."}
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-3 text-sm text-muted-foreground">
					<p>
						{cancellingQuote
							? "Are you sure you want to cancel this quote? Please provide a reason. The client will be notified, and the request will be handled based on its upload type:"
							: "Are you sure you want to decline this request? Please provide a reason for declining. The client will be notified, and the request will be handled based on its upload type:"}
					</p>
					<ul className="list-disc space-y-2 pl-4 text-left">
						<li>
							<span className="text-foreground font-medium">Direct Upload: </span>
							The request will be declined and will not return to the Open Pool because the client
							specifically selected you as their notary.
						</li>
						<li>
							<span className="text-foreground font-medium">Open Pool Request: </span>
							The request will be released back to the Open Pool, allowing other available notaries
							to claim and process it.
						</li>
					</ul>
					<p>
						<span className="text-foreground font-medium">Important: </span>
						Once declined, you will no longer be able to approve the same request. However, the
						declined request and its reason will remain in your records for tracking and reference.
					</p>
				</div>

				<div className="space-y-1.5">
					<Label htmlFor="rej-reason">Reason</Label>
					<Textarea
						id="rej-reason"
						value={reason}
						onChange={e => setReason(e.target.value)}
						rows={4}
						placeholder="e.g. Document is missing the signer's signature on page 2."
					/>
				</div>

				<DialogFooter>
					<Button variant="outline" onClick={() => onOpenChange(false)} disabled={reject.isPending}>
						Cancel
					</Button>
					<Button
						variant="destructive"
						onClick={() => void submit()}
						disabled={!canSubmit || reject.isPending}
					>
						{reject.isPending
							? cancellingQuote
								? "Cancelling…"
								: "Declining…"
							: cancellingQuote
								? "Cancel quote"
								: "Decline Request"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
