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
export const EDST_COUNT_DEFAULT = 0

export const EdstCountSchema = z.number().int().min(EDST_COUNT_MIN).max(EDST_COUNT_MAX)

/** BIR eDST receipt details the ENP records per instrument after the client pays the quote. */
export const AppointmentEdstDocumentSchema = z.object({
	fileObjectId: z.string(),
	displayName: z.string().nullable(),
	documentType: z.string().nullable(),
	edstCount: z.number().int(),
	/** Stamp total from the quote (₱30 × stamps); default when the ENP has not entered an amount. */
	quotedAmountPhp: z.number(),
	amountPhp: z.number().nullable(),
	transactionNo: z.string().nullable(),
	/** ISO timestamp of the BIR portal payment. */
	paidAt: z.string().nullable(),
	/**
	 * Notarial book entry (`doc-page-month-year`). A preview until the ENP saves,
	 * then the number recorded on the registry act for this document.
	 */
	entryNumber: z.string().nullable(),
	/** True once saving eDST details has reserved this entry in the notarial book. */
	entryNumberLocked: z.boolean(),
})

export const ListAppointmentEdstDocumentsSchema = z.object({
	id: z.coerce.string(),
})

export const AppointmentEdstDocumentsResponseSchema = z.object({
	/** True while the ENP can still edit (quote paid, session not ended). */
	editable: z.boolean(),
	documents: z.array(AppointmentEdstDocumentSchema),
})

export const UpdateAppointmentDocumentEdstSchema = z.object({
	id: z.coerce.string(),
	fileObjectId: z.string().min(1),
	transactionNo: z.string().trim().min(1, "Transaction number is required").max(64),
	paidAt: z.iso.datetime({ offset: true }),
	amountPhp: z.number().positive("Amount must be greater than zero").max(999_999_999.99),
})

export type AppointmentEdstDocument = z.infer<typeof AppointmentEdstDocumentSchema>
export type AppointmentEdstDocumentsResponse = z.infer<
	typeof AppointmentEdstDocumentsResponseSchema
>
export type UpdateAppointmentDocumentEdst = z.infer<typeof UpdateAppointmentDocumentEdstSchema>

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
	/** Keep an explicit free quote at ₱0 when stamp count changes. */
	if (current === 0) return 0
	const previous = normalizeEdstCount(previousCount)
	const next = normalizeEdstCount(nextCount)
	const adjusted = current + (next - previous) * EDST_AMOUNT_PHP
	return Math.max(edstInclusiveFeePhp(next), adjusted)
}

/** Quoted notarial fee must at least cover the attached DST, unless the ENP waives the fee (₱0). */
export function quotedFeePhpWithEdstFloor(enteredFeePhp: number, count: number): number {
	const entered = parseQuotedFeePhp(enteredFeePhp)
	if (entered === 0) return 0
	return Math.max(entered, edstInclusiveFeePhp(count))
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
 * already included in `feePhp`. A waived (₱0) fee never adds DST.
 */
export function notarialBookFeePhp(feePhp: number, edstCount: number): number {
	const fee = parseQuotedFeePhp(feePhp)
	if (fee === 0) return 0
	const dst = edstInclusiveFeePhp(edstCount)
	if (dst <= 0) return fee
	if (feePhpIncludesAttachedEdst(fee, edstCount)) return fee
	return fee + dst
}

/**
 * Resolve quoted fee and stamp count for persistence.
 * ₱0 waives the charged amount but keeps any ENP-attached eDST stamps on the document.
 */
export function resolveQuotedFeeAndEdst(
	enteredFeePhp: number,
	edstCount: number
): {
	feePhp: number
	edstCount: number
} {
	return {
		feePhp: quotedFeePhpWithEdstFloor(enteredFeePhp, edstCount),
		edstCount: normalizeEdstCount(edstCount),
	}
}
