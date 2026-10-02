import type { PublicEnpReview } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

import { enpReviewSessionLabel } from "../lib/enp-review-labels"
import { StarRow } from "./star-row"

const relativeFormatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" })

const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
	["year", 365 * 24 * 60 * 60],
	["month", 30 * 24 * 60 * 60],
	["week", 7 * 24 * 60 * 60],
	["day", 24 * 60 * 60],
	["hour", 60 * 60],
	["minute", 60],
]

export function formatReviewDate(iso: string, nowMs = Date.now()): string {
	const ms = Date.parse(iso)
	if (!Number.isFinite(ms)) return ""
	const diffSeconds = Math.round((ms - nowMs) / 1000)
	for (const [unit, seconds] of RELATIVE_UNITS) {
		if (Math.abs(diffSeconds) >= seconds) {
			return relativeFormatter.format(Math.round(diffSeconds / seconds), unit)
		}
	}
	return "just now"
}

export function EnpReviewList({
	reviews,
	className,
}: {
	reviews: readonly PublicEnpReview[]
	className?: string
}) {
	return (
		<ul className={cn("flex list-none flex-col gap-3", className)} aria-label="Client reviews">
			{reviews.map(review => (
				<li key={review.id} className="border-border/70 rounded-xl border p-3">
					<div className="flex items-start gap-3">
						<span
							className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
							aria-hidden
						>
							{review.reviewerInitials}
						</span>
						<div className="min-w-0 flex-1 space-y-1">
							<div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
								<p className="text-foreground truncate text-sm font-medium">
									{review.reviewerDisplayName}
								</p>
								<time
									className="text-muted-foreground text-[0.7rem] tabular-nums"
									dateTime={review.createdAt}
								>
									{formatReviewDate(review.createdAt)}
								</time>
							</div>
							<div className="flex flex-wrap items-center gap-2">
								<StarRow rating={review.rating} />
								<span className="text-muted-foreground text-[0.7rem]">
									{enpReviewSessionLabel(review.appointmentPurpose, review.sessionMode)}
								</span>
							</div>
							{review.comment ? (
								<p className="text-muted-foreground text-sm leading-relaxed break-words">
									{review.comment}
								</p>
							) : null}
						</div>
					</div>
				</li>
			))}
		</ul>
	)
}
