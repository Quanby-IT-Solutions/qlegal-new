"use client"

import { Badge } from "@/core/components/ui/badge"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { EnpReviewList } from "@/features/enp-reviews/components/enp-review-list"
import { StarRow } from "@/features/enp-reviews/components/star-row"
import { useEnpReviews } from "@/features/enp-reviews/hooks/enp-reviews.hooks"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

const RATING_BUCKETS = [5, 4, 3, 2, 1] as const

export function EnpReviewsCard({
	enpUserId,
	className,
}: {
	enpUserId: string | null | undefined
	className?: string
}) {
	const reviewsQuery = useEnpReviews(enpUserId, { limit: 5 })
	const summary = reviewsQuery.data?.summary
	const reviews = reviewsQuery.data?.items ?? []
	const count = summary?.count ?? 0
	const average = summary?.average ?? 0

	return (
		<Card
			id={tourAnchors.profileClientReviews}
			className={cn("flex h-full scroll-mt-24 flex-col", className)}
		>
			<CardHeader>
				<CardTitle>Client Reviews</CardTitle>
				<CardAction>
					<Badge variant="secondary" className="font-normal">
						{count > 0 ? `${count} review${count === 1 ? "" : "s"}` : "No reviews yet"}
					</Badge>
				</CardAction>
			</CardHeader>
			<CardContent className="flex min-h-0 flex-1 flex-col gap-4">
				<div className="border-border/70 bg-muted/20 space-y-3 rounded-xl border p-3.5">
					<div className="flex items-end justify-between gap-3">
						<div>
							<p className="text-muted-foreground text-[0.7rem] font-medium tracking-wide uppercase">
								Review summary
							</p>
							<p className="text-foreground mt-0.5 text-2xl font-semibold tabular-nums">
								{average.toFixed(1)}
								<span className="text-muted-foreground ml-1 text-sm font-normal">/ 5</span>
							</p>
						</div>
						<div className="flex flex-col items-end">
							<StarRow rating={average} size="md" />
							<p className="text-muted-foreground mt-1 text-[0.7rem] tabular-nums">
								{count} total review{count === 1 ? "" : "s"}
							</p>
						</div>
					</div>

					<ul className="flex list-none flex-col gap-1.5" aria-label="Rating distribution">
						{RATING_BUCKETS.map((stars, index) => {
							const bucket = summary?.distribution[index] ?? 0
							const pct = count > 0 ? Math.round((bucket / count) * 100) : 0
							return (
								<li key={stars} className="grid grid-cols-[2.25rem_1fr_2rem] items-center gap-2">
									<span className="text-muted-foreground text-[0.7rem] font-medium tabular-nums">
										{stars}★
									</span>
									<div className="bg-muted h-2 overflow-hidden rounded-full" role="presentation">
										<div
											className="h-full rounded-full bg-amber-400"
											style={{ width: `${pct}%` }}
										/>
									</div>
									<span className="text-muted-foreground text-right text-[0.7rem] tabular-nums">
										{bucket}
									</span>
								</li>
							)
						})}
					</ul>
				</div>

				{reviewsQuery.isLoading ? (
					<div className="space-y-2">
						<Skeleton className="h-16 w-full rounded-xl" />
						<Skeleton className="h-16 w-full rounded-xl" />
					</div>
				) : reviews.length > 0 ? (
					<EnpReviewList reviews={reviews} />
				) : (
					<p className="text-muted-foreground text-xs leading-relaxed">
						No client reviews yet. Reviews from clients will appear here after completed sessions.
					</p>
				)}
			</CardContent>
		</Card>
	)
}
