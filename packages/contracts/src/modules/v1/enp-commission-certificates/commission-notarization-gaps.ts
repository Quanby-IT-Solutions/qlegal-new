/**
 * Why an approved commission certificate still can't notarize, in the four terms Ken asked the
 * admin page to name (T-007 upload on behalf): Roll number, NPN number, validity, SC status.
 *
 * Display only. It mirrors, never replaces, the strict server guard
 * (`assertEnpCommissionAllowsNotarialActs`), which stays the authority and also checks the other
 * certificate fields (PTR, IBP, MCLE, office address, …).
 */

/** Supreme Court status words that block notarization (same list as the server guard). */
export const SC_BLOCKING_COMMISSION_STATUSES: ReadonlySet<string> = new Set([
	"inactive",
	"cancelled",
	"canceled",
	"revoked",
	"disqualified",
	"suspended",
	"unknown",
])

export type CommissionNotarizationGapsInput = {
	rollNo: string | null | undefined
	npnCommissionNo: string | null | undefined
	commissionValidUntil: Date | string | null | undefined
	scCommissionStatus: string | null | undefined
}

export type CommissionNotarizationGaps = {
	/** Missing fields, in display order: `Roll number`, `NPN number`, `Validity date`. */
	missing: string[]
	/** The validity date has passed (end of that UTC day, as the server guard counts it). */
	validityExpired: boolean
	/** The SC status word when it blocks notarization, lower-cased. */
	scStatusBlocked: string | null
}

function filled(value: string | null | undefined): boolean {
	return String(value ?? "").trim().length > 0
}

export function commissionNotarizationGaps(
	input: CommissionNotarizationGapsInput,
	now: Date = new Date()
): CommissionNotarizationGaps {
	const missing: string[] = []
	if (!filled(input.rollNo)) missing.push("Roll number")
	if (!filled(input.npnCommissionNo)) missing.push("NPN number")

	let validityExpired = false
	const raw = input.commissionValidUntil
	const end = raw === null || raw === undefined || raw === "" ? null : new Date(raw)
	if (!end || Number.isNaN(end.getTime())) {
		missing.push("Validity date")
	} else {
		end.setUTCHours(23, 59, 59, 999)
		validityExpired = end.getTime() <= now.getTime()
	}

	const sc = String(input.scCommissionStatus ?? "")
		.trim()
		.toLowerCase()
	return {
		missing,
		validityExpired,
		scStatusBlocked: sc && SC_BLOCKING_COMMISSION_STATUSES.has(sc) ? sc : null,
	}
}

/**
 * `Can't notarize: missing Roll number, NPN number; validity expired; SC status suspended`, or
 * `null` when none of the four applies.
 */
export function formatCannotNotarizeReason(gaps: CommissionNotarizationGaps): string | null {
	const parts: string[] = []
	if (gaps.missing.length > 0) parts.push(`missing ${gaps.missing.join(", ")}`)
	if (gaps.validityExpired) parts.push("validity expired")
	if (gaps.scStatusBlocked) parts.push(`SC status ${gaps.scStatusBlocked}`)
	return parts.length > 0 ? `Can't notarize: ${parts.join("; ")}` : null
}
