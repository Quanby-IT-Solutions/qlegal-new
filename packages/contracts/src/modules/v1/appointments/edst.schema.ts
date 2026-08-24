import { z } from "zod"

/** BIR documentary stamp fee included in the ENP charged / notarial fee. */
export const EDST_AMOUNT_PHP = 30
export const EDST_ATC_CODE = "DS114"
export const EDST_HEADER = "eDST PAID"
export const EDST_STAMP_TITLE = "DOCUMENTARY STAMP"
export const EDST_CERTIFICATE_FOOTER = "CERTIFICATE OF REGISTRATION (BIR eSTAMPS)"
export const EDST_COUNT_MIN = 0
export const EDST_COUNT_MAX = 10
/** Default stamps the ENP attaches when composing a quote. */
export const EDST_COUNT_DEFAULT = 1

export const EdstCountSchema = z.number().int().min(EDST_COUNT_MIN).max(EDST_COUNT_MAX)

export function normalizeEdstCount(value: unknown): number {
	if (typeof value !== "number" || !Number.isFinite(value)) return 0
	const n = Math.floor(value)
	if (n < EDST_COUNT_MIN) return EDST_COUNT_MIN
	if (n > EDST_COUNT_MAX) return EDST_COUNT_MAX
	return n
}

export function edstInclusiveFeePhp(count: number): number {
	return normalizeEdstCount(count) * EDST_AMOUNT_PHP
}

/** Whole-peso fee from the quote input; invalid values become 0. */
export function parseQuotedFeePhp(value: unknown): number {
	if (typeof value === "number") {
		return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0
	}
	if (typeof value === "string") {
		const n = Number.parseInt(value, 10)
		return Number.isFinite(n) ? Math.max(0, n) : 0
	}
	return 0
}

/** Service fee plus DST for the current stamp count. */
export function seedQuotedFeePhp(serviceFeePhp: number, count: number): number {
	return parseQuotedFeePhp(serviceFeePhp) + edstInclusiveFeePhp(count)
}

/**
 * When stamp count changes, add or remove ₱30 per stamp.
 * Never drop the quoted fee below the DST for the new count.
 */
export function adjustQuotedFeePhpForEdstCount(
	currentFeePhp: number,
	previousCount: number,
	nextCount: number
): number {
	const current = parseQuotedFeePhp(currentFeePhp)
	const previous = normalizeEdstCount(previousCount)
	const next = normalizeEdstCount(nextCount)
	const adjusted = current + (next - previous) * EDST_AMOUNT_PHP
	return Math.max(edstInclusiveFeePhp(next), adjusted)
}

/** Quoted notarial fee must at least cover the attached DST. */
export function quotedFeePhpWithEdstFloor(enteredFeePhp: number, count: number): number {
	return Math.max(parseQuotedFeePhp(enteredFeePhp), edstInclusiveFeePhp(count))
}

/**
 * True when `feePhp` already includes the attached DST (quote seed: service fee + ₱30/stamp).
 * Meeting fees are often the document-type price only (e.g. ₱500) with DST stored separately.
 */
export function feePhpIncludesAttachedEdst(feePhp: number, edstCount: number): boolean {
	const fee = parseQuotedFeePhp(feePhp)
	const dst = edstInclusiveFeePhp(edstCount)
	if (dst <= 0 || fee < dst) return false
	const withoutDst = fee - dst
	return withoutDst > 0 && withoutDst % 50 === 0
}

/**
 * Amount recorded in the notarial book: notarial/service fee plus BIR eDST when DST is not
 * already included in `feePhp`.
 */
export function notarialBookFeePhp(feePhp: number, edstCount: number): number {
	const fee = parseQuotedFeePhp(feePhp)
	const dst = edstInclusiveFeePhp(edstCount)
	if (dst <= 0) return fee
	if (feePhpIncludesAttachedEdst(fee, edstCount)) return fee
	return fee + dst
}
