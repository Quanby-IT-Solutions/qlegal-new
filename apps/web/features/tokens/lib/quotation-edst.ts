import {
	legacyEdstFeePhp,
	parseEdstAmountPhp,
	parseQuotedFeePhp,
	sumEdstStampsAmountPhp,
} from "@repo/contracts"

export type QuotationEdstLine = {
	/** Inclusive notarial fee for this document, when the caller is splitting a quote. */
	feePhp?: number | string | null
	edstCount?: number | null
	/**
	 * ENP-entered pesos. A string is the in-progress draft (including "" and "0").
	 * null or omitted means an older stored row that never saved an amount.
	 */
	edstAmountPhp?: number | string | null
	/** Per-stamp draft/persisted amounts. When present, their sum is the eDST charge. */
	edstStamps?: ReadonlyArray<{ amountPhp?: number | string | null } | null | undefined> | null
}

/**
 * eDST pesos attached to one quoted document.
 * Prefer the sum of `edstStamps` when that array is present (send-quote drafts).
 * A blank draft string is not an amount yet, so it stays ₱0. null/undefined is the
 * legacy ₱30 × stamp fallback. A typed number or numeric string, including 0, is used
 * as whole pesos — the same granularity the amount field stores.
 */
export function resolveQuotationEdstPhp(line: QuotationEdstLine): number {
	const stamps = line.edstStamps
	if (Array.isArray(stamps) && stamps.length > 0) {
		return sumEdstStampsAmountPhp(stamps)
	}
	const raw = line.edstAmountPhp
	if (typeof raw === "string") {
		if (raw.trim() === "") return 0
		return parseEdstAmountPhp(raw)
	}
	if (typeof raw === "number" && Number.isFinite(raw)) {
		return parseEdstAmountPhp(raw)
	}
	return legacyEdstFeePhp(line.edstCount ?? 0)
}

export function sumQuotedEdstPhp(lines: readonly QuotationEdstLine[]): number {
	return lines.reduce((sum, line) => sum + resolveQuotationEdstPhp(line), 0)
}

export type DisplayedNotarialFeeSplit = {
	/** Inclusive fee minus the eDST that is actually part of that charge. */
	serviceFeePhp: number
	/** eDST shown as its own line. Waived documents contribute nothing. */
	edstFeePhp: number
	/** Charged notarial total. Qredits, VAT, and payment totals keep using this. */
	inclusiveFeePhp: number
}

/**
 * Split a quote for display. The inclusive total already contains any charged eDST.
 * A ₱0 document keeps its stamps (see resolveQuotedFeeAndEdst) but must not subtract
 * that amount into a negative service fee or add a new charge.
 */
export function splitDisplayedNotarialFee(input: {
	inclusiveFeePhp: number
	lines: readonly QuotationEdstLine[]
	/** Consultation quotes have no documentary stamp line. */
	includeEdst?: boolean
}): DisplayedNotarialFeeSplit {
	const inclusiveFeePhp = parseQuotedFeePhp(input.inclusiveFeePhp)
	if (input.includeEdst === false || inclusiveFeePhp === 0) {
		return { serviceFeePhp: inclusiveFeePhp, edstFeePhp: 0, inclusiveFeePhp }
	}

	let chargedEdstPhp = 0
	for (const line of input.lines) {
		const lineFeePhp = parseQuotedFeePhp(line.feePhp)
		if (lineFeePhp <= 0) continue
		chargedEdstPhp += Math.min(resolveQuotationEdstPhp(line), lineFeePhp)
	}
	const edstFeePhp = Math.min(chargedEdstPhp, inclusiveFeePhp)
	return {
		serviceFeePhp: inclusiveFeePhp - edstFeePhp,
		edstFeePhp,
		inclusiveFeePhp,
	}
}
