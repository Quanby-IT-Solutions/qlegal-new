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
import { cn } from "@/core/lib/utils"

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
	const [selectedSlot, setSelectedSlot] = React.useState("")

	const offeredSlots = React.useMemo(() => {
		if (!request) return []
		if (request.quoteProposedSlots.length > 0) return request.quoteProposedSlots
		if (request.quoteScheduledAt) return [request.quoteScheduledAt]
		return []
	}, [request])

	React.useEffect(() => {
		if (!open) {
			setDeclineReason("")
			setMode("review")
			setSelectedSlot("")
			return
		}
		if (offeredSlots.length === 1) {
			setSelectedSlot(offeredSlots[0] ?? "")
		}
	}, [open, offeredSlots])

	function handleAccept() {
		if (!request || acceptQuote.isPending) return
		if (offeredSlots.length > 0 && !selectedSlot) {
			toast.error("Choose one of the proposed times before accepting")
			return
		}
		const isRen = request.sessionMode === "remote"
		acceptQuote.mutate(
			{
				id: request.id,
				...(selectedSlot ? { selectedSlot } : {}),
			},
			{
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
			}
		)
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

	const quotedLines = request?.files.filter(f => typeof f.feePhp === "number" && f.feePhp > 0) ?? []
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
							: `Your notary reviewed your document and proposed fees plus ${offeredSlots.length || "optional"} ${scheduleLabel} time${offeredSlots.length === 1 ? "" : "s"}.`}
					</DialogDescription>
				</DialogHeader>

				{mode === "review" ? (
					<div className="space-y-4">
						{offeredSlots.length > 0 ? (
							<div className="space-y-2">
								<p className="text-muted-foreground text-xs font-medium">
									Choose your preferred {scheduleLabel} time
								</p>
								<div className="space-y-2">
									{offeredSlots.map((slot, index) => {
										const active = selectedSlot === slot
										return (
											<button
												key={slot}
												type="button"
												onClick={() => setSelectedSlot(slot)}
												className={cn(
													"hover:bg-muted/60 flex w-full items-center gap-3 rounded-lg border p-3 text-left text-sm transition-colors",
													active && "border-primary bg-primary/5 ring-primary/30 ring-1"
												)}
											>
												<span
													className={cn(
														"flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
														active
															? "border-primary bg-primary text-primary-foreground"
															: "bg-background text-muted-foreground"
													)}
												>
													{index + 1}
												</span>
												<span className="font-medium">{formatSlotIso(slot)}</span>
											</button>
										)
									})}
								</div>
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
												? (NOTARIZATION_TYPE_LABELS[line.notarizationType] ?? line.notarizationType)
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
