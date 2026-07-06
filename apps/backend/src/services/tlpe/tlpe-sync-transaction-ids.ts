/** Parse TLPE gateway id from hosted checkout URL (`?id=TRX-…`). */
export function extractTlpeTransactionIdFromCheckoutUrl(
	checkoutUrl: string | null | undefined
): string | null {
	const url = checkoutUrl?.trim()
	if (!url) return null
	try {
		const id = new URL(url).searchParams.get("id")?.trim()
		return id || null
	} catch {
		return null
	}
}

/** TLPE gateway transaction id from checkout (not our merchant reference / intent uuid). */
export function resolveTlpeCheckoutExternalId(
	tlpeTransactionId: string | null | undefined,
	merchantReferenceId: string
): string | null {
	const tlpeId = tlpeTransactionId?.trim()
	if (!tlpeId || tlpeId === merchantReferenceId.trim()) return null
	return tlpeId
}

function readMetadataTlpeTransactionId(metadata: unknown): string | null {
	if (!metadata || typeof metadata !== "object") return null
	const record = metadata as Record<string, unknown>
	for (const key of ["tlpeTransactionId", "tlpeGatewayTransactionId"] as const) {
		const value = record[key]
		if (typeof value === "string" && value.trim()) return value.trim()
	}
	return null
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

	const metadataId = readMetadataTlpeTransactionId(input.metadata)
	if (metadataId && metadataId !== intentId) return [metadataId]

	return []
}

/** Resolve the TLPE transaction id for POST /reversal or POST /refund. */
export function resolveTlpeUndoTransactionId(input: {
	externalId?: string | null
	intentId: string
	metadata?: unknown
}): string | null {
	return resolveTlpeSyncTransactionIds(input)[0] ?? null
}
