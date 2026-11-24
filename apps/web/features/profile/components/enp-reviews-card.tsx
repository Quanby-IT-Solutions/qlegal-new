import { StarIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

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
			</CardHeader>
			<CardContent className="space-y-3">
				<EmptyStarRow size="md" />
				<p className="text-sm font-medium">No reviews yet</p>
				<p className="text-muted-foreground text-sm leading-relaxed">
					Client reviews will appear after completed sessions.
				</p>
			</CardContent>
		</Card>
	)
}
