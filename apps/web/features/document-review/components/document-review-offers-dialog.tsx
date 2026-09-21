"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	sessionUsesVideoMeeting,
	type DocumentReviewOffer,
	type DocumentReviewRequest,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import {
	useAcceptDocumentReviewQuoteMutation,
	useSelectDocumentReviewOfferMutation,
} from "../api/document-review.hooks"
import { MarketplaceOfferCountdown } from "./marketplace-offer-countdown"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

interface DocumentReviewOffersDialogProps {
	request: DocumentReviewRequest | null
	open: boolean
	onOpenChange: (open: boolean) => void
	/** After selecting a paid offer, continue with the normal quote review / pay dialog. */
	onOfferSelected: (request: DocumentReviewRequest) => void
	/** After a zero-fee offer is fully accepted (approved). */
	onAccepted?: () => void
}

export function DocumentReviewOffersDialog({
	request,
	open,
	onOpenChange,
	onOfferSelected,
	onAccepted,
}: DocumentReviewOffersDialogProps) {
	const selectOffer = useSelectDocumentReviewOfferMutation()
	const acceptQuote = useAcceptDocumentReviewQuoteMutation()
	const [pendingOfferId, setPendingOfferId] = React.useState<string | null>(null)
	const busy = selectOffer.isPending || acceptQuote.isPending

	React.useEffect(() => {
		if (!open) setPendingOfferId(null)
	}, [open])

	const offers = (request?.offers ?? []).filter(
		(o): o is DocumentReviewOffer => o.status === "active"
	)

	async function handleAccept(offer: DocumentReviewOffer) {
		if (!request || busy) return
		setPendingOfferId(offer.id)
		try {
			const updated = await selectOffer.mutateAsync({
				id: request.id,
				offerId: offer.id,
			})
			const fee = Math.max(0, Math.floor(updated.quoteTotalPhp ?? offer.quoteTotalPhp ?? 0))
			if (fee <= 0) {
				await acceptQuote.mutateAsync({ id: updated.id })
				const isVideo = sessionUsesVideoMeeting(updated.sessionMode)
				toast.success(
					isVideo
						? `Accepted ${offer.enpName}'s quote — your meeting is ready`
						: `Accepted ${offer.enpName}'s quote`
				)
				onOpenChange(false)
				onAccepted?.()
				return
			}
			toast.success(`Selected ${offer.enpName}'s quote — continue to payment`)
			onOpenChange(false)
			onOfferSelected(updated)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not accept this offer"))
		} finally {
			setPendingOfferId(null)
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[min(90vh,40rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
				<DialogHeader className="shrink-0 space-y-1 border-b px-4 py-4 text-left">
					<DialogTitle>Notary offers</DialogTitle>
					<DialogDescription>
						Compare quotes from available notaries. Accepting one assigns that notary and
						approves their quote.
					</DialogDescription>
				</DialogHeader>

				<div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
					{request?.offersOpenUntil ? (
						<MarketplaceOfferCountdown
							offersOpenUntil={request.offersOpenUntil}
							isEnp={false}
						/>
					) : null}

					{offers.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							No offers yet. Wait for notaries to send quotes while the timer is running — it
							reopens automatically if nobody quotes.
						</p>
					) : (
						<ul className="space-y-3">
							{offers.map(offer => (
								<li
									key={offer.id}
									className="border-border space-y-2 rounded-lg border px-3 py-3"
								>
									<div className="flex items-start justify-between gap-3">
										<div className="min-w-0">
											<p className="truncate text-sm font-medium">{offer.enpName}</p>
											<p className="text-muted-foreground mt-0.5 text-xs">
												{offer.quoteDurationMinutes
													? `${offer.quoteDurationMinutes} min session`
													: "Session duration set by notary"}
												{offer.quoteProposedSlots.length > 0
													? ` · ${offer.quoteProposedSlots.length} time options`
													: ""}
											</p>
										</div>
										<p className="shrink-0 text-sm font-semibold tabular-nums">
											{formatPhp(offer.quoteTotalPhp)}
										</p>
									</div>
									{offer.quoteNotes ? (
										<p className="text-muted-foreground line-clamp-3 text-xs whitespace-pre-wrap">
											{offer.quoteNotes}
										</p>
									) : null}
									<div className="flex justify-end">
										<Button
											size="sm"
											disabled={busy}
											onClick={() => void handleAccept(offer)}
										>
											{pendingOfferId === offer.id && busy ? "Accepting…" : "Accept"}
										</Button>
									</div>
								</li>
							))}
						</ul>
					)}
				</div>
			</DialogContent>
		</Dialog>
	)
}
