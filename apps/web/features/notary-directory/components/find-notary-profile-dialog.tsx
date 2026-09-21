"use client"

import * as React from "react"
import { StarIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Separator } from "@/core/components/ui/separator"
import { cn } from "@/core/lib/utils"
import { formatFullDateLabel } from "@/features/profile/lib/enp-sample-schedule"

import {
	formatPhpRate,
	getFindNotarySampleReviews,
	type FindNotarySample,
	type FindNotarySampleReview,
} from "../lib/find-notary-sample"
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
	onConfirmBook: (notary: FindNotarySample, slot: FindNotarySelectedSlot | null) => void
}

function StarRow({ rating }: { rating: number }) {
	return (
		<span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
			{Array.from({ length: 5 }, (_, index) => {
				const filled = index < Math.round(rating)
				return (
					<HugeiconsIcon
						key={index}
						icon={StarIcon}
						strokeWidth={filled ? 0 : 1.75}
						className={cn(
							"size-3",
							filled ? "fill-amber-400 text-amber-400" : "text-muted-foreground/35"
						)}
						aria-hidden
					/>
				)
			})}
		</span>
	)
}

function ReviewListItem({ review }: { review: FindNotarySampleReview }) {
	return (
		<li className="border-border/60 space-y-1.5 border-b py-3 last:border-b-0 last:pb-0">
			<div className="flex items-start gap-2.5">
				<span className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-full text-[0.65rem] font-semibold">
					{review.initials}
				</span>
				<div className="min-w-0 flex-1 space-y-1">
					<div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
						<p className="text-foreground text-xs font-semibold">{review.name}</p>
						<Badge variant="secondary" className="h-5 px-1.5 text-[0.6rem] font-normal">
							{review.sessionType}
						</Badge>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						<StarRow rating={review.rating} />
						<span className="text-muted-foreground text-[0.65rem]">{review.relativeTime}</span>
					</div>
					<p className="text-muted-foreground text-xs leading-relaxed">{review.body}</p>
				</div>
			</div>
		</li>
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

	const reviews = React.useMemo(
		() => (notary ? getFindNotarySampleReviews(notary.id) : []),
		[notary]
	)

	React.useEffect(() => {
		if (!open) setSelectedSlot(null)
	}, [open])

	React.useEffect(() => {
		setSelectedSlot(null)
	}, [notary?.id, mode])

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className={cn(
					"flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0",
					isBooking ? "sm:max-w-3xl" : "sm:max-w-5xl lg:max-w-6xl"
				)}
			>
				{notary ? (
					isBooking ? (
						<>
							<div className="shrink-0 space-y-1 border-b px-6 pt-6 pb-4 pr-12">
								<DialogHeader className="gap-1 text-left">
									<DialogTitle className="text-lg">Book with {notary.displayName}</DialogTitle>
									<DialogDescription>
										Choose a time for a remote consultation (REN) ·{" "}
										{formatPhpRate(notary.consultationRate)} / 30 minutes
									</DialogDescription>
								</DialogHeader>
							</div>

							<div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
								<FindNotaryAvailabilityPanel
									notaryId={notary.id}
									interactive
									onSelectedSlotChange={setSelectedSlot}
								/>
							</div>

							<Separator />
							<div className="flex shrink-0 flex-col gap-2 px-6 py-4">
								{selectedSlot ? (
									<p className="text-muted-foreground text-center text-[0.7rem]">
										Ready to book{" "}
										<span className="text-foreground font-medium">
											{formatFullDateLabel(selectedSlot.date)} · {selectedSlot.time}
										</span>
									</p>
								) : (
									<p className="text-muted-foreground text-center text-[0.7rem]">
										Select an available (green) time slot to continue.
									</p>
								)}
								<div className="flex gap-2">
									<Button
										type="button"
										className="flex-1"
										disabled={!selectedSlot}
										onClick={() => {
											onConfirmBook(notary, selectedSlot)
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
							<div className="flex min-h-0 flex-1 flex-col md:flex-row">
								<aside className="border-border/70 flex w-full shrink-0 flex-col border-b md:w-[22rem] md:border-r md:border-b-0 lg:w-96">
									<div className="space-y-4 px-5 pt-6 pb-4 pr-12 md:pr-5">
										<div className="flex items-start gap-3">
											<Avatar className="size-16 shrink-0 after:hidden sm:size-20">
												{notary.avatarUrl ? (
													<AvatarImage src={notary.avatarUrl} alt="" />
												) : null}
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
														{notary.title} · Commission area: {notary.commissionArea}
													</DialogDescription>
												</DialogHeader>
												<p className="text-foreground flex items-center gap-1.5 text-sm font-medium">
													<span aria-hidden>★</span>
													{notary.rating.toFixed(1)}{" "}
													<span className="text-muted-foreground font-normal">
														{notary.reviewCount > 0
															? `(${notary.reviewCount} reviews)`
															: "· Registered ENP"}
													</span>
												</p>
											</div>
										</div>

										<p className="text-muted-foreground text-sm leading-relaxed">{notary.bio}</p>

										<div className="text-muted-foreground space-y-1.5 text-sm">
											<p className="flex justify-between gap-3">
												<span>Notarization Rate</span>
												<span className="text-foreground font-medium tabular-nums">
													{formatPhpRate(notary.notarizationRate)} / document
												</span>
											</p>
											<p className="flex justify-between gap-3">
												<span>Consultation Rate</span>
												<span className="text-foreground font-medium tabular-nums">
													{formatPhpRate(notary.consultationRate)} / 30 minutes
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

									<Separator />

									<div className="flex min-h-0 flex-1 flex-col px-5 py-4">
										<div className="mb-2 flex items-center justify-between gap-2">
											<p className="text-foreground text-sm font-semibold">Client reviews</p>
											<span className="text-muted-foreground text-[0.65rem]">
												{reviews.length} shown · sample
											</span>
										</div>
										<ul className="min-h-0 flex-1 list-none overflow-y-auto pr-1">
											{reviews.map(review => (
												<ReviewListItem key={review.id} review={review} />
											))}
										</ul>
									</div>
								</aside>

								<div className="flex min-h-0 min-w-0 flex-1 flex-col">
									<div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
										<FindNotaryAvailabilityPanel notaryId={notary.id} interactive={false} />
									</div>
								</div>
							</div>

							<Separator />
							<div className="flex shrink-0 flex-col gap-2 px-6 py-4">
								<p className="text-muted-foreground text-center text-[0.7rem]">
									Tap a date to preview open times. Press Book Now to choose a slot.
								</p>
								<div className="flex gap-2">
									<Button
										type="button"
										className="flex-1"
										onClick={() => onModeChange("book")}
									>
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
