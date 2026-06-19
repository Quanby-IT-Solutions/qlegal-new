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
import { NOTARIZATION_TYPE_LABELS } from "@/features/appointments/lib/labels"

import {
	useAcceptDocumentReviewQuoteMutation,
	useDeclineDocumentReviewQuoteMutation,
	type DocumentReviewRequest,
} from "../api/document-review.hooks"
import { formatSlotIso } from "../lib/constants"

interface DocumentReviewQuoteDialogProps {
	request: DocumentReviewRequest | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onResponded?: () => void
}

export function DocumentReviewQuoteDialog({
	request,
	open,
	onOpenChange,
	onResponded,
}: DocumentReviewQuoteDialogProps) {
	const acceptQuote = useAcceptDocumentReviewQuoteMutation()
	const declineQuote = useDeclineDocumentReviewQuoteMutation()
	const [declineReason, setDeclineReason] = React.useState("")
	const [mode, setMode] = React.useState<"review" | "decline">("review")

	React.useEffect(() => {
		if (!open) {
			setDeclineReason("")
			setMode("review")
		}
	}, [open])

	function handleAccept() {
		if (!request || acceptQuote.isPending) return
		const isRen = request.sessionMode === "remote"
		acceptQuote.mutate(request.id, {
			onSuccess: () => {
				toast.success(
					isRen
						? "Quote accepted — your REN meeting is scheduled"
						: "Quote accepted — visit your notary for in-person signing"
				)
				onOpenChange(false)
				onResponded?.()
			},
			onError: err => {
				toast.error(err instanceof Error ? err.message : "Could not accept quote")
			},
		})
	}

	function handleDecline(e: React.FormEvent) {
		e.preventDefault()
		if (!request || declineQuote.isPending) return
		const reason = declineReason.trim()
		if (!reason) {
			toast.error("Please provide a reason for declining")
			return
		}
		declineQuote.mutate(
			{ id: request.id, declineReason: reason },
			{
				onSuccess: () => {
					toast.success("Quote declined")
					onOpenChange(false)
					onResponded?.()
				},
				onError: err => {
					toast.error(err instanceof Error ? err.message : "Could not decline quote")
				},
			}
		)
	}

	const quotedLines =
		request?.files.filter(f => typeof f.feePhp === "number" && f.feePhp > 0) ?? []
	const isRen = request?.sessionMode === "remote"
	const scheduleLabel = isRen ? "meeting" : "visit"

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[min(90vh,44rem)] w-full max-w-[calc(100%-2rem)] overflow-x-hidden overflow-y-auto sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{mode === "decline" ? "Decline quote" : "Review notary quote"}</DialogTitle>
					<DialogDescription>
						{mode === "decline"
							? "Tell your notary why you are declining this quote."
							: `Your notary reviewed your document and proposed the following fees and ${scheduleLabel} time.`}
					</DialogDescription>
				</DialogHeader>

				{mode === "review" ? (
					<div className="space-y-4">
						{request?.quoteScheduledAt ? (
							<div className="bg-muted/50 rounded-lg p-3 text-sm">
								<p className="text-muted-foreground mb-1 text-xs font-medium">
									Proposed {scheduleLabel}
								</p>
								<p>{formatSlotIso(request.quoteScheduledAt)}</p>
							</div>
						) : (
							<div className="bg-muted/50 rounded-lg p-3 text-sm">
								<p className="text-muted-foreground mb-1 text-xs font-medium capitalize">
									{scheduleLabel} time
								</p>
								<p>
									{isRen
										? "Your notary will coordinate the session after you accept."
										: "Your notary will coordinate the in-person visit after you accept."}
								</p>
							</div>
						)}

						<ul className="space-y-2">
							{quotedLines.map(line => (
								<li
									key={line.fileObjectId}
									className="flex items-start justify-between gap-3 rounded-lg border p-3 text-sm"
								>
									<div className="min-w-0">
										<p className="truncate font-medium">{line.displayName ?? "Document"}</p>
										<p className="text-muted-foreground text-xs">
											{line.notarizationType
												? (NOTARIZATION_TYPE_LABELS[line.notarizationType] ??
													line.notarizationType)
												: "Notarial act"}
										</p>
									</div>
									<p className="shrink-0 font-medium">
										₱{(line.feePhp ?? 0).toLocaleString("en-PH")}
									</p>
								</li>
							))}
						</ul>

						{request?.quoteNotes ? (
							<div className="bg-muted/50 rounded-lg p-3 text-sm">
								<p className="text-muted-foreground mb-1 text-xs font-medium">Notary notes</p>
								<p>{request.quoteNotes}</p>
							</div>
						) : null}

						{typeof request?.quoteTotalPhp === "number" && request.quoteTotalPhp > 0 ? (
							<p className="text-sm font-semibold">
								Total: ₱{request.quoteTotalPhp.toLocaleString("en-PH")}
							</p>
						) : null}

						<DialogFooter className="gap-2 sm:justify-between">
							<Button type="button" variant="outline" onClick={() => setMode("decline")}>
								Decline
							</Button>
							<Button type="button" onClick={handleAccept} disabled={acceptQuote.isPending}>
								{acceptQuote.isPending ? "Accepting…" : "Accept quote"}
							</Button>
						</DialogFooter>
					</div>
				) : (
					<form onSubmit={handleDecline} className="space-y-4">
						<div className="space-y-1.5">
							<Label htmlFor="decline-review-quote-reason">Reason</Label>
							<Textarea
								id="decline-review-quote-reason"
								value={declineReason}
								onChange={e => setDeclineReason(e.target.value)}
								rows={3}
								placeholder="e.g. Fee too high, need a different time…"
							/>
						</div>
						<DialogFooter>
							<Button type="button" variant="outline" onClick={() => setMode("review")}>
								Back
							</Button>
							<Button type="submit" variant="destructive" disabled={declineQuote.isPending}>
								{declineQuote.isPending ? "Declining…" : "Decline quote"}
							</Button>
						</DialogFooter>
					</form>
				)}
			</DialogContent>
		</Dialog>
	)
}
