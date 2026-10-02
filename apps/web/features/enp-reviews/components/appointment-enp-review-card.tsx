"use client"

import * as React from "react"
import { StarIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { EnpReviewPurpose, EnpReviewSessionMode } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { RateNotaryDialog } from "@/features/notary-directory/components/rate-notary-dialog"

import { useEnpReviewStatus, useMyEnpReview } from "../hooks/enp-reviews.hooks"
import { StarRow } from "./star-row"

interface AppointmentEnpReviewCardProps {
	appointmentId: string
	enpName: string
	appointmentPurpose?: EnpReviewPurpose | null
	sessionMode?: EnpReviewSessionMode | null
}

/** Client-only card on an ended appointment: rate the ENP, or show the submitted rating. */
export function AppointmentEnpReviewCard({
	appointmentId,
	enpName,
	appointmentPurpose,
	sessionMode,
}: AppointmentEnpReviewCardProps) {
	const [rateOpen, setRateOpen] = React.useState(false)
	const { canRate } = useEnpReviewStatus(appointmentId)
	const mine = useMyEnpReview(appointmentId)
	const review = mine.data ?? null

	if (!review && !canRate) return null

	return (
		<Card>
			<CardHeader>
				<CardTitle>Rate your notary</CardTitle>
				<CardDescription>
					{review
						? `Thanks for rating ${enpName}.`
						: `How was your session with ${enpName}? Your feedback helps other clients.`}
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-2">
				{review ? (
					<>
						<StarRow rating={review.rating} size="md" />
						{review.comment ? (
							<p className="text-muted-foreground text-sm leading-relaxed">{review.comment}</p>
						) : null}
					</>
				) : (
					<Button
						type="button"
						variant="outline"
						className="gap-1.5"
						onClick={() => setRateOpen(true)}
					>
						<HugeiconsIcon icon={StarIcon} strokeWidth={1.75} className="size-4" aria-hidden />
						Rate notary
					</Button>
				)}
			</CardContent>
			<RateNotaryDialog
				open={rateOpen}
				onOpenChange={setRateOpen}
				appointmentId={appointmentId}
				enpName={enpName}
				appointmentPurpose={appointmentPurpose}
				sessionMode={sessionMode}
			/>
		</Card>
	)
}
