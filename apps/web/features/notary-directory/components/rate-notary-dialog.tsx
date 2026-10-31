"use client"

import * as React from "react"
import { StarIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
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
import { cn } from "@/core/lib/utils"

import { CUSTOMER_SERVICE_REVIEW_URL } from "@repo/contracts"

interface RateNotaryDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	appointmentId: string
	enpId: string
	enpName: string
	onRated?: () => void
}

export function RateNotaryDialog({
	open,
	onOpenChange,
	appointmentId,
	enpId,
	enpName,
	onRated,
}: RateNotaryDialogProps) {
	const [rating, setRating] = React.useState(0)
	const [hoverRating, setHoverRating] = React.useState(0)
	const [comment, setComment] = React.useState("")

	React.useEffect(() => {
		if (!open) return
		setRating(0)
		setHoverRating(0)
		setComment("")
	}, [open, appointmentId])

	function handleSubmit() {
		if (rating < 1) {
			toast.error("Select a star rating to continue.")
			return
		}

		const reviewUrl = new URL(CUSTOMER_SERVICE_REVIEW_URL)
		reviewUrl.searchParams.set("source", "notario")
		reviewUrl.searchParams.set("appointmentId", appointmentId)
		reviewUrl.searchParams.set("enpId", enpId)
		reviewUrl.searchParams.set("rating", String(rating))
		if (comment.trim()) reviewUrl.searchParams.set("comment", comment.trim().slice(0, 500))

		window.open(reviewUrl.toString(), "_blank", "noopener,noreferrer")
		toast.success(`Continue your review of ${enpName}`, {
			description: "It opens in the customer service review dashboard.",
		})
		onRated?.()
		onOpenChange(false)
	}

	const shown = hoverRating || rating

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Rate your notary</DialogTitle>
					<DialogDescription>
						How was your session with {enpName}? Your review is sent to the customer service
						dashboard.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-4 py-1">
					<div className="space-y-2">
						<Label>Rating</Label>
						<div className="flex items-center gap-1" role="group" aria-label="Star rating">
							{Array.from({ length: 5 }, (_, index) => {
								const value = index + 1
								const filled = value <= shown
								return (
									<button
										key={value}
										type="button"
										aria-label={`${value} star${value === 1 ? "" : "s"}`}
										aria-pressed={rating === value}
										onMouseEnter={() => setHoverRating(value)}
										onMouseLeave={() => setHoverRating(0)}
										onClick={() => setRating(value)}
										className="hover:bg-muted rounded-md p-1 transition-colors"
									>
										<HugeiconsIcon
											icon={StarIcon}
											strokeWidth={filled ? 0 : 1.75}
											className={cn(
												"size-7",
												filled ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"
											)}
											aria-hidden
										/>
									</button>
								)
							})}
						</div>
					</div>

					<div className="space-y-2">
						<Label htmlFor="rate-notary-comment">Comment (optional)</Label>
						<Textarea
							id="rate-notary-comment"
							value={comment}
							onChange={event => setComment(event.target.value)}
							placeholder="What went well? Anything to improve?"
							rows={3}
							maxLength={500}
						/>
					</div>
				</div>

				<DialogFooter>
					<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button type="button" disabled={rating < 1} onClick={handleSubmit}>
						Continue to review
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
