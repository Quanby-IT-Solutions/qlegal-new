export function isPendingDatelessGovernmentIdCase(row: {
	governmentIdValidUntil: Date | null
	identityStatus: string
	governmentIdExpiryKind: string | null
	governmentIdReviewStatus: string | null
}): boolean {
	if (row.governmentIdValidUntil) return false
	if (row.identityStatus !== "verified") return false
	if (row.governmentIdExpiryKind !== "none" && row.governmentIdExpiryKind !== "unknown")
		return false
	return row.governmentIdReviewStatus === null || row.governmentIdReviewStatus === "pending"
}
