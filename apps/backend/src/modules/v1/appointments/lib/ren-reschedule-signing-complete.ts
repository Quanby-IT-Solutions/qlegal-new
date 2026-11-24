/**
 * REN reschedule is only useful so participants can sign at a new time.
 * Once every meeting_signature_requests row is signed, block further schedule changes.
 */
export function renRescheduleBlockedByCompletedSigning(
	msrStatuses: ReadonlyArray<{ status: string }>
): boolean {
	if (msrStatuses.length === 0) return false
	return msrStatuses.every(row => row.status === "signed")
}

export const REN_RESCHEDULE_ALL_DOCUMENTS_SIGNED_MESSAGE =
	"Cannot reschedule — all documents have already been signed"
