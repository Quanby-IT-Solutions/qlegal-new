/**
 * Flow A settlement ownership checks (PMT-1).
 * A remote gateway transaction may settle an intent only when it belongs to that
 * intent — either via matching merchant ref + amount when the gateway returns them,
 * or via a gateway id already bound to the intent at checkout (server-side).
 */

export type GatewayOwnershipRemote = {
	transactionId?: string | null
	merchantReferenceId?: string | null
	/** Remote amount in whole PHP (same unit as payment_intents.amount). */
	amountPhp?: number | string | null
}

export type GatewayOwnershipIntent = {
	id: string
	amount: number
}

export type GatewayOwnershipOptions = {
	/**
	 * Gateway ids already stored on the intent by our checkout create path
	 * (`externalId` / metadata). Client hints alone are not trusted.
	 */
	trustedBoundGatewayIds?: Array<string | null | undefined>
}

export type GatewayOwnershipResult =
	| { ok: true }
	| {
			ok: false
			reason:
				| "merchant_reference_mismatch"
				| "amount_mismatch"
				| "missing_ownership_proof"
			detail: string
	  }

function parseAmountPhp(value: number | string | null | undefined): number | null {
	if (value === null || value === undefined) return null
	if (typeof value === "number" && Number.isFinite(value)) return Math.floor(value)
	if (typeof value === "string" && value.trim()) {
		const n = Number(value.trim())
		if (Number.isFinite(n)) return Math.floor(n)
	}
	return null
}

function normalizeBoundIds(
	ids: Array<string | null | undefined> | undefined,
	intentId: string
): Set<string> {
	const out = new Set<string>()
	for (const raw of ids ?? []) {
		const id = raw?.trim()
		if (id && id !== intentId) out.add(id)
	}
	return out
}

/**
 * Verify a remote TLPE (or similar) paid transaction belongs to `intent`.
 *
 * - When the gateway returns merchant ref / amount, they must match (reject mismatches).
 * - When /sync omits those fields (common on TLPE), allow only if `remote.transactionId`
 *   is already bound to this intent from checkout — never from a bare client hint.
 */
export function assertGatewayOwnsIntent(
	intent: GatewayOwnershipIntent,
	remote: GatewayOwnershipRemote,
	opts?: GatewayOwnershipOptions
): GatewayOwnershipResult {
	const intentAmount = Math.floor(intent.amount)
	const remoteAmount = parseAmountPhp(remote.amountPhp)
	const ref = remote.merchantReferenceId?.trim() || null
	const remoteTxn = remote.transactionId?.trim() || null
	const bound = normalizeBoundIds(opts?.trustedBoundGatewayIds, intent.id)

	if (ref && ref !== intent.id) {
		return {
			ok: false,
			reason: "merchant_reference_mismatch",
			detail: `Remote merchant_reference_id=${ref} does not match intent ${intent.id}`,
		}
	}

	if (remoteAmount !== null && remoteAmount !== intentAmount) {
		return {
			ok: false,
			reason: "amount_mismatch",
			detail: `Remote amount ₱${remoteAmount} does not match intent ${intent.id} amount ₱${intentAmount}`,
		}
	}

	// Strong path: gateway returned a matching merchant reference (amount matched or omitted).
	if (ref === intent.id) {
		return { ok: true }
	}

	// Soft path: TLPE /sync often omits merchant ref + amount. Trust only checkout-bound ids.
	if (remoteTxn && bound.has(remoteTxn)) {
		return { ok: true }
	}

	return {
		ok: false,
		reason: "missing_ownership_proof",
		detail: `Remote transaction ${remoteTxn ?? "(unknown)"} has no merchant_reference_id/amount matching intent ${intent.id}, and is not a checkout-bound gateway id`,
	}
}

/** Collect trusted gateway ids already persisted on a payment intent row. */
export function trustedBoundGatewayIdsFromIntent(intent: {
	id: string
	externalId?: string | null
	metadata?: unknown
}): string[] {
	const ids: string[] = []
	const externalId = intent.externalId?.trim()
	if (externalId && externalId !== intent.id) ids.push(externalId)

	if (intent.metadata && typeof intent.metadata === "object") {
		const meta = intent.metadata as Record<string, unknown>
		for (const key of ["tlpeTransactionId", "tlpeGatewayTransactionId"] as const) {
			const value = meta[key]
			if (typeof value === "string" && value.trim() && value.trim() !== intent.id) {
				ids.push(value.trim())
			}
		}
	}
	return ids
}
