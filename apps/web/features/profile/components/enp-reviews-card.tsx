import { StarIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/core/components/ui/badge"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

const RATING_BUCKETS = [5, 4, 3, 2, 1] as const

function EmptyStarRow({ size = "sm" }: { size?: "sm" | "md" }) {
	const iconClass = size === "md" ? "size-4" : "size-3.5"
	return (
		<span className="inline-flex items-center gap-0.5" aria-label="No rating yet">
			{Array.from({ length: 5 }, (_, index) => (
				<HugeiconsIcon
					key={index}
					icon={StarIcon}
					strokeWidth={1.75}
					className={cn(iconClass, "text-muted-foreground/35")}
					aria-hidden
				/>
			))}
		</span>
	)
}

export function EnpReviewsCard({ className }: { className?: string }) {
	return (
		<Card
			id={tourAnchors.profileClientReviews}
			className={cn("flex h-full scroll-mt-24 flex-col", className)}
		>
			<CardHeader>
				<CardTitle>Client Reviews</CardTitle>
				<CardAction>
					<Badge variant="secondary" className="font-normal">
						No reviews yet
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
								0.0
								<span className="text-muted-foreground ml-1 text-sm font-normal">/ 5</span>
							</p>
						</div>
						<div className="text-right">
							<EmptyStarRow size="md" />
							<p className="text-muted-foreground mt-1 text-[0.7rem] tabular-nums">
								0 total reviews
							</p>
						</div>
					</div>

					<ul className="flex list-none flex-col gap-1.5" aria-label="Rating distribution">
						{RATING_BUCKETS.map(stars => (
							<li key={stars} className="grid grid-cols-[2.25rem_1fr_2rem] items-center gap-2">
								<span className="text-muted-foreground text-[0.7rem] font-medium tabular-nums">
									{stars}★
								</span>
								<div className="bg-muted h-2 overflow-hidden rounded-full" role="presentation" />
								<span className="text-muted-foreground text-right text-[0.7rem] tabular-nums">
									0
								</span>
							</li>
						))}
					</ul>
				</div>

				<p className="text-muted-foreground text-xs leading-relaxed">
					No client reviews yet. Reviews from clients will appear here after completed sessions.
				</p>
			</CardContent>
		</Card>
	)
}
