/**
 * Maps an upload/consultation row's current stage to a human milestone + the
 * timestamp when that milestone happened. Prefer event times over raw updatedAt.
 */

function firstIso(...candidates: Array<string | null | undefined>): string | null {
	for (const value of candidates) {
		const trimmed = value?.trim()
		if (trimmed) return trimmed
	}
	return null
}

export function resolveUploadLatestEvent(args: {
	stage: string
	appointmentPurpose?: "notarization" | "consultation"
	createdAt: string
	quoteSentAt?: string | null
	respondedAt?: string | null
	confirmedAt?: string | null
	/** When signing/session work began (ENB start, IEN links sent, etc.). */
	sessionStartedAt?: string | null
	/** When notarization/consultation finished. */
	completedAt?: string | null
}): { label: string; at: string } {
	const isConsultation = args.appointmentPurpose === "consultation"
	const createdAt = args.createdAt

	switch (args.stage) {
		case "quote_sent":
			return {
				label: "Quote sent",
				at: firstIso(args.quoteSentAt, createdAt) ?? createdAt,
			}
		case "approved":
			return {
				label: "Approved",
				at: firstIso(args.respondedAt, args.confirmedAt, createdAt) ?? createdAt,
			}
		case "in_session":
			return {
				label: isConsultation ? "In consultation" : "Being notarized",
				at:
					firstIso(args.sessionStartedAt, args.confirmedAt, args.respondedAt, createdAt) ??
					createdAt,
			}
		case "notarized":
			return {
				label: "Notarized",
				at: firstIso(args.completedAt, args.respondedAt, createdAt) ?? createdAt,
			}
		case "completed":
			return {
				label: "Consultation done",
				at: firstIso(args.completedAt, args.respondedAt, createdAt) ?? createdAt,
			}
		case "cancelled":
			return {
				label: "Cancelled",
				at: firstIso(args.respondedAt, args.confirmedAt, createdAt) ?? createdAt,
			}
		case "awaiting_lawyer":
			return { label: "Uploaded", at: createdAt }
		case "under_review":
			return { label: "Under review", at: createdAt }
		case "awaiting_notary":
		default:
			return { label: "Uploaded", at: createdAt }
	}
}
