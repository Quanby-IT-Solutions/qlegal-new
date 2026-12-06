import { sessionUsesVideoMeeting, type DocumentReviewRequest } from "@repo/contracts"

export function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

export function renRecordingSummary(request: DocumentReviewRequest): string | null {
	if ((request.appointmentPurpose ?? "notarization") === "consultation") return null
	if (!sessionUsesVideoMeeting(request.sessionMode)) return null

	const clientOpted = Boolean(request.clientRecordingRequested)
	const enpOpted = Boolean(request.enpRecordingRequested)
	if (clientOpted && enpOpted) return "Yes — client and ENP"
	if (clientOpted) return "Yes — client only"
	if (enpOpted) return "Yes — ENP only"
	return "No"
}

export function requestTotalPhp(request: DocumentReviewRequest): number | null {
	// A consultation carries its duration-based estimate (₱50 / 30 min) on the request from
	// upload time, before the ENP has quoted anything. Money shows only once a quote was
	// actually sent — the same rule the client transactions list applies to its Amount column.
	if (!request.quoteSentAt) return null
	if (typeof request.quoteTotalPhp === "number" && request.quoteTotalPhp > 0) {
		return request.quoteTotalPhp
	}
	const total = request.files.reduce(
		(sum, file) => sum + (typeof file.feePhp === "number" && file.feePhp > 0 ? file.feePhp : 0),
		0
	)
	return total > 0 ? total : null
}
