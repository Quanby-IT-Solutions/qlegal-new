"use client"

import type { Route } from "next"
import Link from "next/link"

import { CTC_STAGE_LABELS, type SignedDocumentCtcReview } from "@repo/contracts"

import { buttonVariants } from "@/core/components/ui/button"
import { CtcLetterButton } from "@/features/document-review/components/ctc-letter-button"

/**
 * RON-154: the Notarized row's Certified True Copy note. It links to the request page, where the
 * letters, payment and download live; a denied request also shows why and its Denial letter.
 */
export function CtcReviewNote({ review }: { review: SignedDocumentCtcReview }) {
	const denied = review.stage === "denied"
	const reason = review.denialReason?.trim()
	return (
		<div className="text-muted-foreground max-w-xl space-y-1 text-[0.6875rem] leading-relaxed">
			<p>
				Certified True Copy request {review.referenceNo}: {CTC_STAGE_LABELS[review.stage]}.
				{denied && reason ? ` Reason: ${reason}` : ""}
			</p>
			<div className="flex flex-wrap items-center gap-2">
				<Link
					href={`/upload-document/${review.reviewRequestId}` as Route}
					className={buttonVariants({ variant: "outline", size: "sm" })}
				>
					View CTC request
				</Link>
				{denied && review.denialLetterAvailable ? (
					<CtcLetterButton requestId={review.reviewRequestId} label="Denial letter" />
				) : null}
			</div>
		</div>
	)
}
