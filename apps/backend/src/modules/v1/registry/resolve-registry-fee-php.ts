import { notarialBookFeePhp } from "@repo/contracts"

/** Positive fee only — 0/negative/missing treated as unset (legacy merge heuristics). */
export function positiveFeePhp(value: number | null | undefined): number | null {
	if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return null
	return Math.floor(value)
}

/**
 * Explicit quoted/meeting fee including waived ₱0.
 * Null/undefined/NaN/negative means the fee was never set.
 */
export function explicitFeePhp(value: number | null | undefined): number | null {
	if (value === null || value === undefined || !Number.isFinite(value) || value < 0) return null
	return Math.floor(value)
}

export function parseFeesFromDescription(description: string | null): number | null {
	if (!description) return null
	const m = description.match(/Fees:\s*PHP\s*(\d+)/i)
	if (!m?.[1]) return null
	const n = Number.parseInt(m[1], 10)
	return Number.isFinite(n) ? n : null
}

/**
 * Amount recorded in the ENB.
 * Prefer appointment document fee, then document-review quote fee. An explicit ₱0 is a waived
 * quote — do not fall back to the ENP directory default (often ₱500).
 */
export function resolveRegistryFeePhp(args: {
	appointmentDocumentFeePhp?: number | null
	appointmentDocumentEdstCount?: number | null
	/** ENP-entered DST pesos. Null keeps the ₱30 × count fallback for older rows. */
	appointmentDocumentEdstAmountPhp?: number | null
	/** Quoted fee from document-review when appointment docs omitted feePhp (IEN prepare). */
	reviewDocumentFeePhp?: number | null
	reviewDocumentEdstCount?: number | null
	reviewDocumentEdstAmountPhp?: number | null
	projectDescription?: string | null
	defaultFeePhp: number
}): number {
	const appointmentFee = explicitFeePhp(args.appointmentDocumentFeePhp)
	const reviewFee = explicitFeePhp(args.reviewDocumentFeePhp)
	const base =
		appointmentFee ??
		reviewFee ??
		positiveFeePhp(parseFeesFromDescription(args.projectDescription ?? null)) ??
		args.defaultFeePhp
	const edstCount =
		appointmentFee !== null
			? (args.appointmentDocumentEdstCount ?? 0)
			: reviewFee !== null
				? (args.reviewDocumentEdstCount ?? args.appointmentDocumentEdstCount ?? 0)
				: (args.appointmentDocumentEdstCount ?? args.reviewDocumentEdstCount ?? 0)
	const edstAmountPhp =
		appointmentFee !== null
			? args.appointmentDocumentEdstAmountPhp
			: reviewFee !== null
				? (args.reviewDocumentEdstAmountPhp ?? args.appointmentDocumentEdstAmountPhp)
				: (args.appointmentDocumentEdstAmountPhp ?? args.reviewDocumentEdstAmountPhp)
	return notarialBookFeePhp(base, edstCount, edstAmountPhp)
}

function edstPesos(count: number | null | undefined, amountPhp: number | null | undefined): number {
	if (typeof amountPhp === "number" && Number.isFinite(amountPhp) && amountPhp > 0) {
		return Math.floor(amountPhp)
	}
	const stamps =
		typeof count === "number" && Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0
	return stamps * 30
}

/**
 * DST pesos on the quote that supplied the book fee.
 * An explicit appointment fee wins over the review quote, including a waived ₱0.
 * Returns null when neither quote set a fee.
 */
export function resolveQuotedEdstAmountPhp(args: {
	appointmentDocumentFeePhp?: number | null
	appointmentDocumentEdstCount?: number | null
	appointmentDocumentEdstAmountPhp?: number | null
	reviewDocumentFeePhp?: number | null
	reviewDocumentEdstCount?: number | null
	reviewDocumentEdstAmountPhp?: number | null
}): number | null {
	const appointmentFee = explicitFeePhp(args.appointmentDocumentFeePhp)
	const reviewFee = explicitFeePhp(args.reviewDocumentFeePhp)
	const count =
		appointmentFee !== null
			? (args.appointmentDocumentEdstCount ?? 0)
			: reviewFee !== null
				? (args.reviewDocumentEdstCount ?? args.appointmentDocumentEdstCount ?? 0)
				: 0
	const amount =
		appointmentFee !== null
			? args.appointmentDocumentEdstAmountPhp
			: reviewFee !== null
				? (args.reviewDocumentEdstAmountPhp ?? args.appointmentDocumentEdstAmountPhp)
				: null
	if (appointmentFee === null && reviewFee === null) return null
	const dst = edstPesos(count, amount)
	return dst > 0 ? dst : null
}

/** Appointment-document remarks win. A blank appointment note falls through to the review quote. */
export function resolveRegistryFeeRemarks(args: {
	appointmentDocumentFeeRemarks?: string | null
	reviewDocumentFeeRemarks?: string | null
}): string | null {
	const appointment = args.appointmentDocumentFeeRemarks?.trim() ?? ""
	if (appointment) return appointment
	const review = args.reviewDocumentFeeRemarks?.trim() ?? ""
	return review || null
}
