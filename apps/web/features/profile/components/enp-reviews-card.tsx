"use client"

import * as React from "react"
import { StarIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Avatar, AvatarFallback } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { cn } from "@/core/lib/utils"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import {
	filterSampleReviewsByRating,
	filterSampleReviewsBySessionType,
	getSampleEnpReviewSummary,
	getSampleEnpReviews,
	type EnpSampleReview,
} from "@/features/profile/lib/enp-sample-reviews"

type SessionFilter = EnpSampleReview["sessionType"] | "all"
type RatingFilter = "0" | "4" | "5"

function StarRow({ rating, size = "sm" }: { rating: number; size?: "sm" | "md" }) {
	const iconClass = size === "md" ? "size-4" : "size-3.5"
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
							iconClass,
							filled ? "fill-amber-400 text-amber-400" : "text-muted-foreground/35"
						)}
						aria-hidden
					/>
				)
			})}
		</span>
	)
}

export function EnpReviewsCard({ className }: { className?: string }) {
	const [allReviews] = React.useState(() => getSampleEnpReviews())
	const [minRating, setMinRating] = React.useState<RatingFilter>("0")
	const [sessionFilter, setSessionFilter] = React.useState<SessionFilter>("all")

	const summary = getSampleEnpReviewSummary(allReviews)
	const filtered = filterSampleReviewsBySessionType(
		filterSampleReviewsByRating(allReviews, Number(minRating)),
		sessionFilter
	)

	return (
		<Card
			id={tourAnchors.profileClientReviews}
			className={cn("flex h-full flex-col scroll-mt-24", className)}
		>
			<CardHeader>
				<CardTitle>Client Reviews</CardTitle>
				<CardAction>
					<Badge variant="secondary" className="gap-1.5 font-normal">
						<StarRow rating={summary.average} />
						<span className="text-foreground text-xs font-semibold tabular-nums">
							{summary.average.toFixed(1)}
						</span>
					</Badge>
				</CardAction>
			</CardHeader>
			<CardContent className="flex min-h-0 flex-1 flex-col gap-4">
				<p className="text-muted-foreground text-xs leading-relaxed">
					{filtered.length} of {summary.count} sample reviews · filters stay in this browser
					session.
				</p>

				<div className="grid grid-cols-2 gap-2">
					<Select
						value={minRating}
						onValueChange={value => {
							if (value === "0" || value === "4" || value === "5") setMinRating(value)
						}}
					>
						<SelectTrigger size="sm" className="w-full" aria-label="Filter by rating">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="0">All ratings</SelectItem>
							<SelectItem value="4">4★ and up</SelectItem>
							<SelectItem value="5">5★ only</SelectItem>
						</SelectContent>
					</Select>

					<Select
						value={sessionFilter}
						onValueChange={value => {
							if (
								value === "all" ||
								value === "REN" ||
								value === "IEN" ||
								value === "Hybrid"
							) {
								setSessionFilter(value)
							}
						}}
					>
						<SelectTrigger size="sm" className="w-full" aria-label="Filter by session type">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">All types</SelectItem>
							<SelectItem value="REN">REN</SelectItem>
							<SelectItem value="IEN">IEN</SelectItem>
							<SelectItem value="Hybrid">Hybrid</SelectItem>
						</SelectContent>
					</Select>
				</div>

				{filtered.length > 0 ? (
					<ul className="max-h-72 flex-1 list-none space-y-3 overflow-y-auto overscroll-contain pr-1">
						{filtered.map(review => (
							<li
								key={review.id}
								className="border-border/70 bg-muted/20 rounded-xl border p-3.5"
							>
								<div className="flex items-start gap-3">
									<Avatar className="size-9 shrink-0">
										<AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
											{review.initials}
										</AvatarFallback>
									</Avatar>
									<div className="min-w-0 flex-1 space-y-1.5">
										<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
											<p className="text-sm leading-none font-semibold">{review.name}</p>
											<Badge
												variant="outline"
												className="h-5 px-1.5 text-[0.65rem] font-medium"
											>
												{review.sessionType}
											</Badge>
										</div>
										<div className="flex flex-wrap items-center gap-2">
											<StarRow rating={review.rating} />
											<span className="text-muted-foreground text-[0.7rem]">
												{review.relativeTime}
											</span>
										</div>
										<p className="text-muted-foreground text-xs leading-relaxed">
											{review.body}
										</p>
									</div>
								</div>
							</li>
						))}
					</ul>
				) : (
					<p className="text-muted-foreground text-xs">No sample reviews match these filters.</p>
				)}
			</CardContent>
		</Card>
	)
}
