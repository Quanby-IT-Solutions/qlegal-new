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

export const EdstAtcCodeSchema = z
	.string()
	.trim()
	.toUpperCase()
	.min(1, "ATC code is required")
	.max(EDST_ATC_CODE_MAX_LENGTH)
	.regex(/^[A-Z0-9]+$/, "ATC code must be letters and numbers")

/** One BIR eDST stamp: its own amount and ATC (stamps on a document may differ). */
export const EdstStampSchema = z.object({
	amountPhp: z.number().int().positive().max(999_999_999),
	atcCode: EdstAtcCodeSchema,
})

export const EdstStampsSchema = z.array(EdstStampSchema).max(EDST_COUNT_MAX)

/** Persisted jsonb shape (centavos). */
export type EdstStampRow = {
	amountCentavos: number
	atcCode: string
}

export type EdstStamp = z.infer<typeof EdstStampSchema>

/** BIR eDST receipt details recorded per instrument after the client pays the quote. */
export const AppointmentEdstDocumentSchema = z.object({
	fileObjectId: z.string(),
	displayName: z.string().nullable(),
	documentType: z.string().nullable(),
	edstCount: z.number().int(),
	/** Per-stamp amounts and ATC codes. Empty when no stamps are attached. */
	stamps: EdstStampsSchema.default([]),
	/** Sum of stamp amounts (whole pesos). 0 when none entered. */
	quotedAmountPhp: z.number(),
	/** Sum of stamp amounts after save; null until receipts are saved. */
	amountPhp: z.number().nullable(),
	/** First stamp ATC (compat). Null until typed. */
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

export const UpdateAppointmentDocumentEdstSchema = z
	.object({
		id: z.coerce.string(),
		fileObjectId: z.string().min(1),
		transactionNo: z.string().trim().min(1, "Transaction number is required").max(64),
		paidAt: z.iso.datetime({ offset: true }),
		/** Preferred: one amount + ATC per stamp. */
		stamps: EdstStampsSchema.optional(),
		/** Legacy single total — coerced when `stamps` is omitted. */
		amountPhp: z
			.number()
			.positive("Amount must be greater than zero")
			.max(999_999_999.99)
			.optional(),
		atcCode: EdstAtcCodeSchema.optional(),
	})
	.superRefine((data, ctx) => {
		if (data.stamps && data.stamps.length > 0) return
		if (data.amountPhp === undefined) {
			ctx.addIssue({
				code: "custom",
				message: "Enter the eDST amount paid.",
				path: ["stamps"],
			})
		}
		if (!data.atcCode) {
			ctx.addIssue({
				code: "custom",
				message: "Enter the eDST ATC code.",
				path: ["stamps"],
			})
		}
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

export function sumEdstStampsAmountPhp(
	stamps: ReadonlyArray<{ amountPhp?: number | string | null } | null | undefined>
): number {
	let total = 0
	for (const stamp of stamps) {
		if (!stamp) continue
		total += parseEdstAmountPhp(stamp.amountPhp)
	}
	return total
}

/**
 * Quoted DST pesos for a document.
 * One shared draft row is the per-stamp unit amount × `edstCount`.
 * Multiple rows (legacy) are already a total — sum them as-is.
 */
export function edstQuotedAmountPhp(
	stamps: ReadonlyArray<{ amountPhp?: number | string | null } | null | undefined> | null | undefined,
	edstCount?: number | null
): number {
	const rows = stamps ?? []
	const sum = sumEdstStampsAmountPhp(rows)
	if (rows.length === 0) return 0
	if (rows.length === 1) {
		const count = normalizeEdstCount(edstCount)
		return count > 0 ? sum * count : 0
	}
	return sum
}

/**
 * Prefer `edstStamps` when present; otherwise coerce legacy count + single amount/ATC
 * into one stamp (document total).
 */
export function normalizeEdstStampsInput(input: {
	edstStamps?: ReadonlyArray<{ amountPhp?: number | null; atcCode?: string | null }> | null
	edstCount?: number | null
	edstAmountPhp?: number | null
	edstAtcCode?: string | null
}): EdstStamp[] {
	const fromArray = (input.edstStamps ?? [])
		.map(stamp => {
			const amountPhp = parseEdstAmountPhp(stamp?.amountPhp)
			const atcCode = normalizeEdstAtcCode(stamp?.atcCode)
			if (amountPhp <= 0 || !atcCode) return null
			return { amountPhp, atcCode }
		})
		.filter((stamp): stamp is EdstStamp => stamp !== null)
		.slice(0, EDST_COUNT_MAX)
	if (fromArray.length > 0) return fromArray

	const count = normalizeEdstCount(input.edstCount ?? 0)
	if (count <= 0) return []
	const amountPhp = parseEdstAmountPhp(input.edstAmountPhp)
	const atcCode = normalizeEdstAtcCode(input.edstAtcCode)
	if (amountPhp <= 0 || !atcCode) return []
	// Legacy: one total amount/code for the document (not split across count).
	return [{ amountPhp, atcCode }]
}

/** Read path: jsonb stamps, or synthesize from legacy scalar columns. */
export function resolveEdstStampsFromRow(row: {
	edstCount?: number | null
	edstAmountCentavos?: number | null
	edstAtcCode?: string | null
	edstStamps?: ReadonlyArray<{ amountCentavos?: number; atcCode?: string }> | null
}): EdstStamp[] {
	const count = normalizeEdstCount(row.edstCount ?? 0)
	const stored = (row.edstStamps ?? [])
		.map(stamp => {
			const amountCentavos =
				typeof stamp.amountCentavos === "number" && Number.isFinite(stamp.amountCentavos)
					? Math.max(0, Math.floor(stamp.amountCentavos))
					: 0
			const atcCode = normalizeEdstAtcCode(stamp.atcCode)
			if (amountCentavos <= 0 || !atcCode) return null
			return { amountPhp: Math.floor(amountCentavos / 100), atcCode }
		})
		.filter((stamp): stamp is EdstStamp => stamp !== null)
		.slice(0, EDST_COUNT_MAX)
	if (stored.length > 0) {
		// One shared BIR row may still hold a count-inflated total from buggy receipt saves.
		if (stored.length === 1 && count > 1) {
			const only = stored[0]!
			const repaired = repairBuggyEdstReceiptAmountPhp(only.amountPhp, count)
			if (repaired !== only.amountPhp) return [{ ...only, amountPhp: repaired }]
		}
		return stored
	}

	if (count <= 0) return []
	const rawAmountPhp =
		typeof row.edstAmountCentavos === "number" && row.edstAmountCentavos > 0
			? Math.floor(row.edstAmountCentavos / 100)
			: 0
	const amountPhp = repairBuggyEdstReceiptAmountPhp(rawAmountPhp, count)
	const atcCode = normalizeEdstAtcCode(row.edstAtcCode)
	if (amountPhp <= 0 || !atcCode) return []
	return [{ amountPhp, atcCode }]
}

export function edstStampsToPersistedRows(stamps: readonly EdstStamp[]): EdstStampRow[] {
	return stamps.map(stamp => ({
		amountCentavos: stamp.amountPhp * 100,
		atcCode: stamp.atcCode,
	}))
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
 * Prefer `edstStamps` for amount/ATC. One shared draft row is per-stamp × `edstCount`;
 * the resolved amount (and persisted stamp row) is that document DST total for BIR.
 */
export function resolveQuotedFeeAndEdst(
	enteredFeePhp: number,
	edstCount: number,
	edstAmountPhp = 0,
	edstStamps?: ReadonlyArray<{ amountPhp?: number | null; atcCode?: string | null }> | null
): {
	feePhp: number
	edstCount: number
	edstAmountPhp: number
	edstStamps: EdstStamp[]
} {
	const countHint = normalizeEdstCount(edstCount)
	const fromArray = normalizeEdstStampsInput({ edstStamps })
	if (fromArray.length > 0) {
		const count = countHint > 0 ? countHint : fromArray.length
		const amount = edstQuotedAmountPhp(fromArray, count)
		const stamps: EdstStamp[] =
			fromArray.length === 1
				? [{ amountPhp: amount, atcCode: fromArray[0]!.atcCode }]
				: fromArray
		return {
			feePhp: quotedFeePhpWithEdstFloor(enteredFeePhp, amount),
			edstCount: count,
			edstAmountPhp: amount,
			edstStamps: stamps,
		}
	}
	const count = countHint
	const amount = count > 0 ? parseEdstAmountPhp(edstAmountPhp) : 0
	return {
		feePhp: quotedFeePhpWithEdstFloor(enteredFeePhp, amount),
		edstCount: count,
		edstAmountPhp: amount,
		edstStamps: [],
	}
}

/** Columns written when a quote is saved. Count 0 clears stamps, amount, and ATC. */
export function persistedEdstQuote(input: {
	edstCount: number
	edstAmountPhp?: number | null
	edstAtcCode?: string | null
	edstStamps?: ReadonlyArray<{ amountPhp?: number | null; atcCode?: string | null }> | null
}): {
	edstCount: number
	edstAmountCentavos: number | null
	edstAtcCode: string | null
	edstStamps: EdstStampRow[]
} {
	const countHint = normalizeEdstCount(input.edstCount)
	const fromArray = normalizeEdstStampsInput({ edstStamps: input.edstStamps })
	if (fromArray.length > 0) {
		const count = countHint > 0 ? countHint : fromArray.length
		// Prefer an already-resolved document total when present; otherwise unit × count.
		const resolvedTotal = parseEdstAmountPhp(input.edstAmountPhp)
		const amountPhp =
			resolvedTotal > 0 ? resolvedTotal : edstQuotedAmountPhp(fromArray, count)
		const shared = [{ amountPhp, atcCode: fromArray[0]!.atcCode }]
		return {
			edstCount: count,
			edstAmountCentavos: amountPhp > 0 ? amountPhp * 100 : null,
			edstAtcCode: shared[0]?.atcCode ?? null,
			edstStamps: edstStampsToPersistedRows(shared),
		}
	}

	const count = normalizeEdstCount(input.edstCount)
	if (count <= 0) {
		return {
			edstCount: 0,
			edstAmountCentavos: null,
			edstAtcCode: null,
			edstStamps: [],
		}
	}
	const amountPhp = parseEdstAmountPhp(input.edstAmountPhp)
	const atcCode = normalizeEdstAtcCode(input.edstAtcCode)
	return {
		edstCount: count,
		edstAmountCentavos: amountPhp > 0 ? amountPhp * 100 : null,
		edstAtcCode: atcCode,
		edstStamps:
			amountPhp > 0 && atcCode
				? edstStampsToPersistedRows([{ amountPhp, atcCode }])
				: [],
	}
}

/**
 * Resolve stamps from an update payload (prefers array; coerces legacy scalars).
 *
 * One stamp row is the document BIR total (quote already did unit × quantity). Do not
 * expand that row across `edstCount` — older code did, then summed, so each receipt save
 * multiplied the amount by stamp count (₱90 → ₱270 → ₱810 for 3×₱30).
 */
export function resolveUpdateEdstStamps(
	input: UpdateAppointmentDocumentEdst,
	_expectedCount: number
): EdstStamp[] {
	if (input.stamps && input.stamps.length > 0) {
		return input.stamps.map(stamp => ({
			amountPhp: parseEdstAmountPhp(stamp.amountPhp),
			atcCode: normalizeEdstAtcCode(stamp.atcCode) ?? stamp.atcCode,
		}))
	}
	const amountPhp = parseEdstAmountPhp(input.amountPhp)
	const atcCode = normalizeEdstAtcCode(input.atcCode)
	if (amountPhp > 0 && atcCode) return [{ amountPhp, atcCode }]
	return []
}

/**
 * Undo receipt-save inflation for the default ₱30/stamp quote when amount is
 * `(₱30 × count) × count^k` for k ≥ 1 (one or more buggy saves).
 */
export function repairBuggyEdstReceiptAmountPhp(amountPhp: number, edstCount: number): number {
	const count = normalizeEdstCount(edstCount)
	const amount = parseEdstAmountPhp(amountPhp)
	if (count <= 1 || amount <= 0) return amount
	const correct = EDST_AMOUNT_PHP * count
	let inflated = correct * count
	for (let k = 1; k <= 5; k++) {
		if (amount === inflated) return correct
		inflated *= count
	}
	return amount
}
