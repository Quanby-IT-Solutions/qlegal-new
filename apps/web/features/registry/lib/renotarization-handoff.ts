/** Carries cancelled-ENB renotarization fee remarks into Upload for client / quote flows. */
export const PENDING_NOTARIAL_FEE_REMARKS_KEY = "qlegal.pendingNotarialFeeRemarks"

export const RENOTARIZATION_FEE_REMARKS_PREFIX = "Re-notarization for entry number "

export function formatRenotarizationFeeRemarks(entryNumber: string): string {
	const trimmed = entryNumber.trim()
	return `${RENOTARIZATION_FEE_REMARKS_PREFIX}${trimmed}`
}

/** True when remarks were seeded from a cancelled-ENB renotarization handoff. */
export function isLockedRenotarizationFeeRemarks(value: string | null | undefined): boolean {
	const trimmed = value?.trim() ?? ""
	if (!trimmed.startsWith(RENOTARIZATION_FEE_REMARKS_PREFIX)) return false
	return trimmed.slice(RENOTARIZATION_FEE_REMARKS_PREFIX.length).trim().length > 0
}

export function setPendingNotarialFeeRemarks(remarks: string): void {
	if (typeof window === "undefined") return
	const trimmed = remarks.trim()
	if (!trimmed) return
	try {
		sessionStorage.setItem(PENDING_NOTARIAL_FEE_REMARKS_KEY, trimmed)
	} catch {
		// Ignore quota / private mode failures.
	}
}

export function peekPendingNotarialFeeRemarks(): string | null {
	if (typeof window === "undefined") return null
	try {
		const raw = sessionStorage.getItem(PENDING_NOTARIAL_FEE_REMARKS_KEY)
		const trimmed = raw?.trim() ?? ""
		return trimmed.length > 0 ? trimmed : null
	} catch {
		return null
	}
}

/** Read and clear pending remarks so they apply only once. */
export function consumePendingNotarialFeeRemarks(): string | null {
	const pending = peekPendingNotarialFeeRemarks()
	if (!pending) return null
	if (typeof window === "undefined") return pending
	try {
		sessionStorage.removeItem(PENDING_NOTARIAL_FEE_REMARKS_KEY)
	} catch {
		// ignore
	}
	return pending
}

/** Prefill empty remarks from handoff; returns `existing` when already set. */
export function applyPendingNotarialFeeRemarks(existing: string | null | undefined): string {
	const current = existing?.trim() ?? ""
	if (current) return current
	return consumePendingNotarialFeeRemarks() ?? ""
}

/**
 * Prefiller for multi-line fee forms: consumes pending remarks once and reuses
 * that value for every empty field in the same open/seed pass.
 */
export function createPendingFeeRemarksPrefiller(): (
	existing?: string | null
) => string {
	let cached: string | null | undefined
	return existing => {
		const current = existing?.trim() ?? ""
		if (current) return current
		if (cached === undefined) cached = consumePendingNotarialFeeRemarks()
		return cached ?? ""
	}
}
