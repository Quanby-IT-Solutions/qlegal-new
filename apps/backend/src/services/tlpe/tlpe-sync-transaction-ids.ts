/** TLPE gateway transaction id from checkout (not our merchant reference / intent uuid). */
export function resolveTlpeCheckoutExternalId(
	tlpeTransactionId: string | null | undefined,
	merchantReferenceId: string
): string | null {
	const tlpeId = tlpeTransactionId?.trim()
	if (!tlpeId || tlpeId === merchantReferenceId.trim()) return null
	return tlpeId
}

/** IDs to pass to TLPE POST /sync for a payment intent. */
export function resolveTlpeSyncTransactionIds(input: {
	externalId?: string | null
	intentId: string
	metadata?: unknown
}): string[] {
	const intentId = input.intentId.trim()
	const externalId = input.externalId?.trim()

	// Only sync with a real TLPE gateway id — internal UUIDs always return ER.02.30.
	if (externalId && externalId !== intentId) return [externalId]

	return []
}
