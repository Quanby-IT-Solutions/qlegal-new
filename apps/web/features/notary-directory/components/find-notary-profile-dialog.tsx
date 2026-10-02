"use client"

import * as React from "react"

import {
	CONSULTATION_RATE_PHP_PER_STEP,
	DEFAULT_CONSULTATION_DURATION_MINUTES,
	type ConsultationDurationMinutes,
} from "@repo/contracts"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Separator } from "@/core/components/ui/separator"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { EnpReviewList } from "@/features/enp-reviews/components/enp-review-list"
import { useEnpReviews } from "@/features/enp-reviews/hooks/enp-reviews.hooks"
import { formatFullDateLabel } from "@/features/profile/lib/enp-sample-schedule"

import { formatPhpRate, type FindNotarySample } from "../lib/find-notary-sample"
import { FindNotaryAvailabilityPanel } from "./find-notary-availability-panel"

export type FindNotaryDialogMode = "view" | "book"

export interface FindNotarySelectedSlot {
	dateKey: string
	time: string
	date: Date
	scheduledAtIso: string
}

interface FindNotaryProfileDialogProps {
	notary: FindNotarySample | null
	mode: FindNotaryDialogMode
	open: boolean
	onOpenChange: (open: boolean) => void
	onModeChange: (mode: FindNotaryDialogMode) => void
	onConfirmBook: (
		notary: FindNotarySample,
		slot: FindNotarySelectedSlot | null,
		durationMinutes: ConsultationDurationMinutes
	) => void
}

function FindNotaryReviewsSection({ enpUserId }: { enpUserId: string }) {
	const reviewsQuery = useEnpReviews(enpUserId, { limit: 10 })
	const reviews = reviewsQuery.data?.items ?? []

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-hidden px-5 py-4">
			<p className="text-foreground mb-2 text-sm font-semibold">Client reviews</p>
			{reviewsQuery.isLoading ? (
				<div className="space-y-2">
					<Skeleton className="h-16 w-full rounded-xl" />
					<Skeleton className="h-16 w-full rounded-xl" />
				</div>
			) : reviews.length > 0 ? (
				<EnpReviewList reviews={reviews} className="min-h-0 overflow-y-auto overscroll-contain" />
			) : (
				<p className="text-muted-foreground border-border/70 bg-muted/20 rounded-xl border p-3 text-xs leading-relaxed">
					No client reviews yet. Reviews from clients will appear here after completed sessions.
				</p>
			)}
		</div>
	)
}

export function FindNotaryProfileDialog({
	notary,
	mode,
	open,
	onOpenChange,
	onModeChange,
	onConfirmBook,
}: FindNotaryProfileDialogProps) {
	const [selectedSlot, setSelectedSlot] = React.useState<FindNotarySelectedSlot | null>(null)
	const isBooking = mode === "book"

	React.useEffect(() => {
		if (!open) {
			setSelectedSlot(null)
		}
	}, [open])

	React.useEffect(() => {
		setSelectedSlot(null)
	}, [notary?.id, mode])

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className={cn(
					"flex max-h-[90vh] w-full flex-col gap-0 overflow-hidden p-0",
					isBooking ? "sm:max-w-3xl" : "sm:max-w-5xl lg:max-w-6xl"
				)}
			>
				{notary ? (
					isBooking ? (
						<>
							<div className="shrink-0 space-y-1 border-b px-6 pt-6 pr-12 pb-4">
								<DialogHeader className="gap-1 text-left">
									<DialogTitle className="text-lg">Book with {notary.displayName}</DialogTitle>
									<DialogDescription>
										Choose a time for a remote consultation (REN) ·{" "}
										{formatPhpRate(CONSULTATION_RATE_PHP_PER_STEP)} / 30 minutes
									</DialogDescription>
								</DialogHeader>
							</div>

							<div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4">
								<FindNotaryAvailabilityPanel
									notaryId={notary.id}
									interactive
									onSelectedSlotChange={setSelectedSlot}
								/>
							</div>

							<Separator />
							<div className="bg-background relative z-10 flex shrink-0 flex-col gap-2 px-5 py-4 sm:px-6">
								{selectedSlot ? (
									<p className="text-muted-foreground text-center text-[0.7rem] leading-relaxed">
										Ready to book{" "}
										<span className="text-foreground font-medium">
											{formatFullDateLabel(selectedSlot.date)} · {selectedSlot.time}
										</span>
									</p>
								) : (
									<p className="text-muted-foreground text-center text-[0.7rem] leading-relaxed">
										Select an available (green) time slot to continue.
									</p>
								)}
								<div className="flex gap-2">
									<Button
										type="button"
										className="flex-1"
										disabled={!selectedSlot}
										onClick={() => {
											onConfirmBook(notary, selectedSlot, DEFAULT_CONSULTATION_DURATION_MINUTES)
											onOpenChange(false)
										}}
									>
										Confirm booking
									</Button>
									<Button
										type="button"
										variant="outline"
										className="flex-1"
										onClick={() => onOpenChange(false)}
									>
										Close
									</Button>
								</div>
							</div>
						</>
					) : (
						<>
							<div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain md:flex-row md:overflow-hidden">
								<aside className="border-border/70 flex w-full flex-col border-b md:h-full md:min-h-0 md:w-[22rem] md:shrink-0 md:overflow-hidden md:border-r md:border-b-0 lg:w-96">
									<div className="shrink-0 space-y-4 px-5 pt-6 pr-12 pb-4 md:pr-5">
										<div className="flex items-start gap-3">
											<Avatar className="size-16 shrink-0 after:hidden sm:size-20">
												{notary.avatarUrl ? <AvatarImage src={notary.avatarUrl} alt="" /> : null}
												<AvatarFallback className="bg-primary/10 text-primary text-lg font-semibold">
													{notary.initials}
												</AvatarFallback>
											</Avatar>
											<div className="min-w-0 flex-1 space-y-1.5">
												<DialogHeader className="gap-1 text-left">
													<DialogTitle className="text-lg leading-snug sm:text-xl">
														{notary.displayName}
													</DialogTitle>
													<DialogDescription className="text-xs sm:text-sm">
														{notary.title} · Practice area: {notary.commissionArea}
													</DialogDescription>
												</DialogHeader>
												{notary.reviewCount > 0 ? (
													<p className="text-foreground flex items-center gap-1.5 text-sm font-medium">
														<span aria-hidden>★</span>
														{notary.rating.toFixed(1)}{" "}
														<span className="text-muted-foreground font-normal">
															({notary.reviewCount} reviews)
														</span>
													</p>
												) : (
													<p className="text-muted-foreground text-sm">No reviews yet</p>
												)}
											</div>
										</div>

										<p className="text-muted-foreground text-sm leading-relaxed">{notary.bio}</p>

										<div className="text-muted-foreground space-y-1.5 text-sm">
											<p className="flex justify-between gap-3">
												<span>Consultation Rate</span>
												<span className="text-foreground font-medium tabular-nums">
													{formatPhpRate(CONSULTATION_RATE_PHP_PER_STEP)} / 30 minutes
												</span>
											</p>
											<p className="flex justify-between gap-3">
												<span>Availability</span>
												<span className="text-foreground font-medium">
													{notary.availabilityLabel}
												</span>
											</p>
										</div>
									</div>

									<Separator className="shrink-0" />

									<FindNotaryReviewsSection enpUserId={notary.id} />
								</aside>

								<div className="flex min-h-0 w-full flex-col px-5 py-4 sm:px-6 md:min-h-0 md:flex-1 md:overflow-y-auto md:overscroll-contain">
									<FindNotaryAvailabilityPanel notaryId={notary.id} interactive={false} />
								</div>
							</div>

							<div className="bg-background relative z-10 flex shrink-0 flex-col gap-2 border-t px-5 py-4 sm:px-6">
								<p className="text-muted-foreground text-center text-[0.7rem] leading-relaxed">
									Tap a date to preview open times. Press Book Now to choose a slot.
								</p>
								<div className="flex gap-2">
									<Button type="button" className="flex-1" onClick={() => onModeChange("book")}>
										Book Now
									</Button>
									<Button
										type="button"
										variant="outline"
										className="flex-1"
										onClick={() => onOpenChange(false)}
									>
										Close
									</Button>
								</div>
							</div>
						</>
					)
				) : null}
			</DialogContent>
		</Dialog>
	)
}
