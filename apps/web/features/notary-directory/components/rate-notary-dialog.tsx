"use client"

import * as React from "react"
import { StarIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	ENP_REVIEW_COMMENT_MAX_LENGTH,
	type EnpReviewPurpose,
	type EnpReviewSessionMode,
} from "@repo/contracts"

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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { useSubmitEnpReview } from "@/features/enp-reviews/hooks/enp-reviews.hooks"
import { enpReviewSessionLabel } from "@/features/enp-reviews/lib/enp-review-labels"

interface RateNotaryDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	appointmentId: string
	enpName: string
	appointmentPurpose?: EnpReviewPurpose | null
	sessionMode?: EnpReviewSessionMode | null
	/** Label for the dismiss button (e.g. “Not now” for the automatic prompt). */
	dismissLabel?: string
	onRated?: () => void
}

export function RateNotaryDialog({
	open,
	onOpenChange,
	appointmentId,
	enpName,
	appointmentPurpose,
	sessionMode,
	dismissLabel = "Cancel",
	onRated,
}: RateNotaryDialogProps) {
	const [rating, setRating] = React.useState(0)
	const [hoverRating, setHoverRating] = React.useState(0)
	const [comment, setComment] = React.useState("")
	const submit = useSubmitEnpReview()

	React.useEffect(() => {
		if (!open) return
		setRating(0)
		setHoverRating(0)
		setComment("")
	}, [open, appointmentId])

	async function handleSubmit() {
		if (rating < 1) {
			toast.error("Select a star rating to continue.")
			return
		}

		try {
			await submit.mutateAsync({
				appointmentId,
				rating,
				comment: comment.trim() || undefined,
			})
			toast.success(`Thanks for rating ${enpName}`)
			onRated?.()
			onOpenChange(false)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not submit your rating."))
		}
	}

	const shown = hoverRating || rating
	const sessionLabel =
		appointmentPurpose || sessionMode
			? enpReviewSessionLabel(appointmentPurpose, sessionMode)
			: null

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Rate your notary</DialogTitle>
					<DialogDescription>
						How was your {sessionLabel ? sessionLabel.toLowerCase() : "session"} with {enpName}?
						Your feedback helps other clients.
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
							maxLength={ENP_REVIEW_COMMENT_MAX_LENGTH}
						/>
						<p className="text-muted-foreground text-xs">
							Your first name and last initial are shown with your review. Ratings can’t be changed
							after you submit.
						</p>
					</div>
				</div>

				<DialogFooter>
					<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
						{dismissLabel}
					</Button>
					<Button
						type="button"
						disabled={submit.isPending || rating < 1}
						onClick={() => void handleSubmit()}
					>
						{submit.isPending ? "Submitting…" : "Submit rating"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
