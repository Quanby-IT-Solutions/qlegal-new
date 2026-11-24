import { z } from "zod"

/**
 * Face value used only for older rows that stored a stamp count and no amount.
 * New quotes use the amount the ENP types.
 */
export const EDST_AMOUNT_PHP = 30
export const EDST_ATC_CODE_MAX_LENGTH = 16
export const EDST_HEADER = "eDST PAID"
export const EDST_STAMP_TITLE = "DOCUMENTARY STAMP"
export const EDST_CERTIFICATE_FOOTER = "CERTIFICATE OF REGISTRATION (BIR eSTAMPS)"
export const EDST_COUNT_MIN = 0
export const EDST_COUNT_MAX = 10
/** Default stamps the ENP attaches when composing a quote. */
export const EDST_COUNT_DEFAULT = 0

/** Acts that always need at least one documentary stamp on the quote. */
const NOTARIAL_ACTS_REQUIRING_EDST = new Set(["acknowledgment", "jurat"])

export const EDST_REQUIRED_FOR_ACT_MESSAGE =
	"Acknowledgment and Jurat quotes require at least 1 eDST stamp."

export function notarialActRequiresEdst(act: string | null | undefined): boolean {
	return typeof act === "string" && NOTARIAL_ACTS_REQUIRING_EDST.has(act)
}

export function minEdstCountForNotarialAct(act: string | null | undefined): number {
	return notarialActRequiresEdst(act) ? 1 : EDST_COUNT_MIN
}

export function defaultEdstCountForNotarialAct(act: string | null | undefined): number {
	return notarialActRequiresEdst(act) ? 1 : EDST_COUNT_DEFAULT
}

export const EdstCountSchema = z.number().int().min(EDST_COUNT_MIN).max(EDST_COUNT_MAX)

/** BIR eDST receipt details recorded per instrument after the client pays the quote. */
export const AppointmentEdstDocumentSchema = z.object({
	fileObjectId: z.string(),
	displayName: z.string().nullable(),
	documentType: z.string().nullable(),
	edstCount: z.number().int(),
	/** Whole pesos the ENP entered for this document. 0 when they have not entered an amount. */
	quotedAmountPhp: z.number(),
	amountPhp: z.number().nullable(),
	/** BIR ATC code the ENP entered. Null until they type one. */
	atcCode: z.string().nullable(),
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
	/**
	 * True while an authorized ENP or assigned secretary can still edit: the quote is paid,
	 * the session is still open, and the IEN appointment plus its required certificate are
	 * not both finalized.
	 */
	editable: z.boolean(),
	documents: z.array(AppointmentEdstDocumentSchema),
})

export const UpdateAppointmentDocumentEdstSchema = z.object({
	id: z.coerce.string(),
	fileObjectId: z.string().min(1),
	transactionNo: z.string().trim().min(1, "Transaction number is required").max(64),
	paidAt: z.iso.datetime({ offset: true }),
	amountPhp: z.number().positive("Amount must be greater than zero").max(999_999_999.99),
	atcCode: z
		.string()
		.trim()
		.toUpperCase()
		.min(1, "ATC code is required")
		.max(EDST_ATC_CODE_MAX_LENGTH)
		.regex(/^[A-Z0-9]+$/, "ATC code must be letters and numbers"),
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

/** Whole pesos from an eDST amount input. Invalid values become 0. */
export function parseEdstAmountPhp(value: unknown): number {
	if (typeof value === "number") {
		return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0
	}
	if (typeof value === "string") {
		const n = Number.parseFloat(value)
		return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0
	}
	return 0
}

/** Uppercase ATC, or null when the ENP has not entered one. */
export function normalizeEdstAtcCode(value: unknown): string | null {
	if (typeof value !== "string") return null
	const trimmed = value.trim().toUpperCase()
	if (!/^[A-Z0-9]{1,16}$/.test(trimmed)) return null
	return trimmed
}

/** Pesos of DST the ENP entered. An empty amount is ₱0, not ₱30 per stamp. */
export function edstInclusiveFeePhp(amountPhp: number): number {
	return parseEdstAmountPhp(amountPhp)
}

/** ₱30 × stamp count for documents saved before the ENP typed an amount. */
export function legacyEdstFeePhp(edstCount: number): number {
	return normalizeEdstCount(edstCount) * EDST_AMOUNT_PHP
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

/** Service fee plus the DST amount the ENP entered. */
export function seedQuotedFeePhp(serviceFeePhp: number, edstAmountPhp: number): number {
	return parseQuotedFeePhp(serviceFeePhp) + edstInclusiveFeePhp(edstAmountPhp)
}

/**
 * When the ENP changes the eDST amount, add or remove that difference from the fee.
 * Never drop a positive fee below the new DST amount. An explicit ₱0 fee stays ₱0.
 */
export function adjustQuotedFeePhpForEdstAmount(
	currentFeePhp: number,
	previousAmountPhp: number,
	nextAmountPhp: number
): number {
	const current = parseQuotedFeePhp(currentFeePhp)
	if (current === 0) return 0
	const previous = parseEdstAmountPhp(previousAmountPhp)
	const next = parseEdstAmountPhp(nextAmountPhp)
	const adjusted = current + (next - previous)
	return Math.max(next, adjusted)
}

/** Quoted notarial fee must at least cover the entered DST, unless the ENP waives the fee (₱0). */
export function quotedFeePhpWithEdstFloor(enteredFeePhp: number, edstAmountPhp: number): number {
	const entered = parseQuotedFeePhp(enteredFeePhp)
	if (entered === 0) return 0
	return Math.max(entered, parseEdstAmountPhp(edstAmountPhp))
}

/**
 * True when `feePhp` already includes this DST amount (quote seed: service fee + entered DST).
 * Meeting fees are often the document-type price only (e.g. ₱500) with DST stored separately.
 */
export function feePhpIncludesAttachedEdst(feePhp: number, edstAmountPhp: number): boolean {
	const fee = parseQuotedFeePhp(feePhp)
	const dst = parseEdstAmountPhp(edstAmountPhp)
	if (dst <= 0 || fee < dst) return false
	const withoutDst = fee - dst
	return withoutDst > 0 && withoutDst % 50 === 0
}

/**
 * Amount recorded in the notarial book.
 * A stored ENP amount is used when present. Older rows with stamps and no amount still add
 * ₱30 per stamp when that DST is not already inside `feePhp`. A waived (₱0) fee never adds DST.
 */
export function notarialBookFeePhp(
	feePhp: number,
	edstCount: number,
	edstAmountPhp?: number | null
): number {
	const fee = parseQuotedFeePhp(feePhp)
	if (fee === 0) return 0
	const stored =
		typeof edstAmountPhp === "number" && Number.isFinite(edstAmountPhp) && edstAmountPhp > 0
			? parseEdstAmountPhp(edstAmountPhp)
			: null
	const dst = stored ?? legacyEdstFeePhp(edstCount)
	if (dst <= 0) return fee
	if (feePhpIncludesAttachedEdst(fee, dst)) return fee
	return fee + dst
}

/**
 * Resolve quoted fee, stamp count, and DST amount for persistence.
 * ₱0 waives the charged amount but keeps any ENP-attached eDST stamps on the document.
 */
export function resolveQuotedFeeAndEdst(
	enteredFeePhp: number,
	edstCount: number,
	edstAmountPhp = 0
): {
	feePhp: number
	edstCount: number
	edstAmountPhp: number
} {
	const count = normalizeEdstCount(edstCount)
	const amount = count > 0 ? parseEdstAmountPhp(edstAmountPhp) : 0
	return {
		feePhp: quotedFeePhpWithEdstFloor(enteredFeePhp, amount),
		edstCount: count,
		edstAmountPhp: amount,
	}
}

/** Columns written when a quote is saved. Count 0 clears the amount and ATC. */
export function persistedEdstQuote(input: {
	edstCount: number
	edstAmountPhp?: number | null
	edstAtcCode?: string | null
}): {
	edstCount: number
	edstAmountCentavos: number | null
	edstAtcCode: string | null
} {
	const resolved = resolveQuotedFeeAndEdst(0, input.edstCount, input.edstAmountPhp ?? 0)
	return {
		edstCount: resolved.edstCount,
		edstAmountCentavos: resolved.edstAmountPhp > 0 ? resolved.edstAmountPhp * 100 : null,
		edstAtcCode: resolved.edstCount > 0 ? normalizeEdstAtcCode(input.edstAtcCode) : null,
	}
}
