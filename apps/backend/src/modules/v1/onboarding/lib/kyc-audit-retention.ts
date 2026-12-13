/** Days the DPO configured. Unset or 0 means no retention deadline and no deletion. */
export function kycRetentionUntil(
	decidedAt: Date,
	retentionDays: number | null | undefined
): Date | null {
	if (
		retentionDays === undefined ||
		retentionDays === null ||
		!Number.isFinite(retentionDays) ||
		retentionDays <= 0
	) {
		return null
	}
	const until = new Date(decidedAt.getTime())
	until.setUTCDate(until.getUTCDate() + Math.floor(retentionDays))
	return until
}
