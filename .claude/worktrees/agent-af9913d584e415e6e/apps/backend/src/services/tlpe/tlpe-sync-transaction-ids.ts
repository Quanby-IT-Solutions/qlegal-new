/** Parse TLPE gateway id from hosted checkout or status URLs. */
export function extractTlpeTransactionIdFromCheckoutUrl(
	checkoutUrl: string | null | undefined
): string | null {
	const url = checkoutUrl?.trim()
	if (!url) return null
	try {
		const parsed = new URL(url)
		const fromQuery =
			parsed.searchParams.get("id")?.trim() ||
			parsed.searchParams.get("transaction_id")?.trim() ||
			parsed.searchParams.get("transactionId")?.trim() ||
			parsed.searchParams.get("txnid")?.trim() ||
			parsed.searchParams.get("payment_reference")?.trim() ||
			parsed.searchParams.get("paymentReference")?.trim()
		if (fromQuery) return fromQuery

		const pathMatch =
			parsed.pathname.match(/\/transaction\/([^/]+)/i) ||
			parsed.pathname.match(/\/checkout\/([^/]+)/i) ||
			parsed.pathname.match(/\/pay\/([^/]+)/i)
		return pathMatch?.[1]?.trim() || null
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

function readMetadataCheckoutUrl(metadata: unknown): string | null {
	if (!metadata || typeof metadata !== "object") return null
	const checkoutUrl = (metadata as Record<string, unknown>).checkoutUrl
	return typeof checkoutUrl === "string" && checkoutUrl.trim() ? checkoutUrl.trim() : null
}

function isUsableTlpeGatewayId(
	candidate: string | null | undefined,
	intentId: string
): candidate is string {
	const id = candidate?.trim()
	return Boolean(id && id !== intentId.trim())
}

/**
 * IDs to pass to TLPE POST /sync for a payment intent.
 *
 * PMT-1 / Flow A: a client `transactionIdHint` may *confirm* a stored gateway id,
 * never *override* it. When no stored id exists yet (fresh checkout return), the
 * hint may be used as a candidate — ownership (merchant ref + amount) is still
 * enforced by `assertGatewayOwnsIntent` before capture.
 */
export function resolveTlpeSyncTransactionIds(input: {
	externalId?: string | null
	intentId: string
	metadata?: unknown
	transactionIdHint?: string | null
}): string[] {
	const intentId = input.intentId.trim()
	const stored: string[] = []

	const externalId = input.externalId?.trim()
	// Only sync with a real TLPE gateway id — internal UUIDs always return ER.02.30.
	if (isUsableTlpeGatewayId(externalId, intentId)) stored.push(externalId)

	const metadataId = readMetadataTlpeTransactionId(input.metadata)
	if (isUsableTlpeGatewayId(metadataId, intentId) && !stored.includes(metadataId)) {
		stored.push(metadataId)
	}

	const fromCheckoutUrl = extractTlpeTransactionIdFromCheckoutUrl(
		readMetadataCheckoutUrl(input.metadata)
	)
	if (isUsableTlpeGatewayId(fromCheckoutUrl, intentId) && !stored.includes(fromCheckoutUrl)) {
		stored.push(fromCheckoutUrl)
	}

	const hinted = input.transactionIdHint?.trim()
	if (!isUsableTlpeGatewayId(hinted, intentId)) {
		return stored
	}

	// Hint confirms only: if we already have stored ids, ignore a different hint.
	if (stored.length > 0) {
		return stored.includes(hinted) ? stored : stored
	}

	return [hinted]
}

/** Resolve the TLPE transaction id for POST /reversal or POST /refund. */
export function resolveTlpeUndoTransactionId(input: {
	externalId?: string | null
	intentId: string
	metadata?: unknown
}): string | null {
	return resolveTlpeSyncTransactionIds(input)[0] ?? null
}
