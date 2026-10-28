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

	async function submit() {
		if (!request || !canSubmit) return
		try {
			await reject.mutateAsync({ id: request.id, rejectionReason: reason.trim() })
			toast.success(
				request.status === "quote_sent"
					? "Quote cancelled — upload returned to the open pool"
					: "Request declined — upload returned to the open pool for other notaries"
			)
			onOpenChange(false)
			onSuccess?.()
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not decline the request")
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>
						{request?.status === "quote_sent" ? "Cancel quote" : "Decline Review Request"}
					</DialogTitle>
					<DialogDescription>
						{request?.status === "quote_sent"
							? "Cancel this quote to release the upload back to other notaries. You cannot approve this upload again."
							: "Tell the client why you are releasing this upload. It returns to the open pool for other notaries, and you cannot approve it again."}
					</DialogDescription>
				</DialogHeader>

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
							? request?.status === "quote_sent"
								? "Cancelling…"
								: "Declining…"
							: request?.status === "quote_sent"
								? "Cancel quote"
								: "Decline Request"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
