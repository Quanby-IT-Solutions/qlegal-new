"use client"

import * as React from "react"

import type { PendingEnpReview } from "@repo/contracts"

import { RateNotaryDialog } from "@/features/notary-directory/components/rate-notary-dialog"

import { useMyPendingEnpReviews } from "../hooks/enp-reviews.hooks"
import {
	dismissReviewPrompt,
	readDismissedReviewPrompts,
	selectAutoPromptReview,
	takeEndedSessionForRating,
} from "../lib/auto-prompt"

/**
 * Opens the rating dialog once per visit for the client's most relevant unrated ended session.
 * `suppressed` holds it back while another dialog (e.g. “The ENP ended the session”) is open.
 */
export function ClientEnpReviewPrompt({ suppressed = false }: { suppressed?: boolean }) {
	const pendingQuery = useMyPendingEnpReviews()
	const [preferredId] = React.useState(() =>
		typeof window === "undefined" ? null : takeEndedSessionForRating()
	)
	const [target, setTarget] = React.useState<PendingEnpReview | null>(null)
	const promptedRef = React.useRef(false)
	const ratedRef = React.useRef(false)

	React.useEffect(() => {
		if (promptedRef.current || suppressed || !pendingQuery.data) return
		const next = selectAutoPromptReview(
			pendingQuery.data.items,
			preferredId,
			readDismissedReviewPrompts()
		)
		if (!next) return
		promptedRef.current = true
		setTarget(next)
	}, [pendingQuery.data, preferredId, suppressed])

	if (!target) return null

	return (
		<RateNotaryDialog
			open
			onOpenChange={open => {
				if (open) return
				if (!ratedRef.current) dismissReviewPrompt(target.appointmentId)
				setTarget(null)
			}}
			appointmentId={target.appointmentId}
			enpName={target.enpName}
			appointmentPurpose={target.appointmentPurpose}
			sessionMode={target.sessionMode}
			dismissLabel="Not now"
			onRated={() => {
				ratedRef.current = true
			}}
		/>
	)
}
