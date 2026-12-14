import {
	EDST_REQUIRED_FOR_ACT_MESSAGE,
	validateNotarialFeeRemarks,
	normalizeEdstAtcCode,
	notarialActRequiresEdst,
	parseEdstAmountPhp,
} from "@repo/contracts"

export const QUOTE_DOCUMENT_TYPE_REQUIRED_MESSAGE =
	"Select a document type before sending the quote."
export const QUOTE_DOCUMENT_TYPE_CONFIRM_MESSAGE =
	"Confirm the document type before sending the quote."
export const QUOTE_SIGNING_STATUS_CONFIRM_MESSAGE =
	"Confirm the signing status before sending the quote."
export const QUOTE_EDST_AMOUNT_REQUIRED_MESSAGE = "Enter the eDST amount paid."
export const QUOTE_EDST_ATC_REQUIRED_MESSAGE = "Enter the eDST ATC code."
export const QUOTE_FEE_REQUIRED_MESSAGE = "Enter the fee."
export const QUOTE_FEE_INVALID_MESSAGE = "Enter the fee as a whole number of pesos."

export type QuoteLineField =
	| "documentType"
	| "documentTypeConfirmed"
	| "signingStatusConfirmed"
	| "signedFacts"
	| "feePhp"
	| "feeRemarks"
	| "edstCount"
	| "edstAmount"
	| "edstAtc"
	| "sessionSigners"
	| "signingParties"

export interface QuoteLineValidationInput {
	fileObjectId: string
	label: string
	documentType: string
	documentTypeConfirmed: boolean
	signingStatusConfirmed: boolean
	feePhp: string
	feeRemarks: string
	notarizationType: string
	edstCount: number
	edstStamps: { amountPhp: string; atcCode: string }[]
}

export interface QuoteLineFieldIssue {
	fileObjectId: string
	label: string
	field: QuoteLineField
	message: string
}

export function shouldPaginateQuoteDocuments(documentCount: number): boolean {
	return documentCount >= 2
}

export function clampQuoteDocumentPage(index: number, documentCount: number): number {
	if (documentCount <= 0) return 0
	const page = Number.isFinite(index) ? Math.trunc(index) : 0
	return Math.min(Math.max(page, 0), documentCount - 1)
}

export function canShowPreviousQuoteDocument(index: number): boolean {
	return index > 0
}

export function canShowNextQuoteDocument(index: number, documentCount: number): boolean {
	return documentCount > 0 && index < documentCount - 1
}

export function quoteDocumentPositionLabel(index: number, documentCount: number): string {
	return `Document ${index + 1} of ${documentCount}`
}

/** Whole-peso sum of every quote line. Non-positive and invalid fees contribute nothing. */
export function sumQuotedFeePhp(fees: readonly unknown[]): number {
	return fees.reduce<number>((sum, fee) => {
		const feePhp = typeof fee === "number" ? fee : Number.parseInt(String(fee ?? ""), 10)
		return sum + (Number.isFinite(feePhp) && feePhp > 0 ? feePhp : 0)
	}, 0)
}

export function removeQuoteLineById<T extends { fileObjectId: string }>(
	lines: readonly T[],
	fileObjectId: string
): T[] {
	return lines.filter(line => line.fileObjectId !== fileObjectId)
}

export function patchQuoteLineById<T extends { fileObjectId: string }>(
	lines: readonly T[],
	fileObjectId: string,
	patch: Partial<T>
): T[] {
	return lines.map(line => (line.fileObjectId === fileObjectId ? { ...line, ...patch } : line))
}

export function reorderQuoteLines<T>(lines: readonly T[], fromIndex: number, toIndex: number): T[] {
	if (
		fromIndex === toIndex ||
		fromIndex < 0 ||
		toIndex < 0 ||
		fromIndex >= lines.length ||
		toIndex >= lines.length
	) {
		return [...lines]
	}
	const next = [...lines]
	const [moved] = next.splice(fromIndex, 1)
	if (moved === undefined) return [...lines]
	next.splice(toIndex, 0, moved)
	return next
}

/**
 * Stay on the same document id when the list order changes.
 * When that id is gone, keep the previous index clamped into the new list.
 */
export function pageIndexForDocumentId(
	ids: readonly string[],
	documentId: string | null,
	fallbackIndex: number
): number {
	if (documentId) {
		const found = ids.indexOf(documentId)
		if (found >= 0) return found
	}
	return clampQuoteDocumentPage(fallbackIndex, ids.length)
}

const QUOTE_LINE_PATCH_KEYS: Record<QuoteLineField, readonly string[]> = {
	documentType: ["documentType", "documentTypeSelection"],
	documentTypeConfirmed: ["documentTypeConfirmed"],
	signingStatusConfirmed: ["signingStatusConfirmed"],
	signedFacts: ["partySigningStatuses", "signingMode"],
	feePhp: ["feePhp"],
	feeRemarks: ["feeRemarks"],
	edstCount: ["edstCount"],
	edstAmount: ["edstStamps"],
	edstAtc: ["edstStamps"],
	sessionSigners: ["sessionSignerSlots"],
	signingParties: ["signers"],
}

/** An unrelated edit on the same document must not dismiss another field's inline error. */
export function quoteLinePatchClearsFieldError(
	field: QuoteLineField,
	patch: Readonly<Record<string, unknown>>
): boolean {
	return QUOTE_LINE_PATCH_KEYS[field].some(key => Object.prototype.hasOwnProperty.call(patch, key))
}

export function quoteLineFieldFocusId(fileObjectId: string, field: QuoteLineField): string | null {
	switch (field) {
		case "documentType":
			return `rq-document-type-${fileObjectId}`
		case "documentTypeConfirmed":
			return `rq-document-type-confirm-${fileObjectId}`
		case "signingStatusConfirmed":
			return `rq-signing-status-confirm-${fileObjectId}`
		case "signedFacts":
			return `rq-signing-${fileObjectId}-signed-at`
		case "feePhp":
			return `rq-fee-${fileObjectId}`
		case "feeRemarks":
			return `rq-fee-remarks-${fileObjectId}`
		case "sessionSigners":
			return `rq-signers-${fileObjectId}-count`
		case "signingParties":
			return `rq-quote-signers-${fileObjectId}`
		default:
			return null
	}
}

function issue(
	line: QuoteLineValidationInput,
	field: QuoteLineField,
	message: string
): QuoteLineFieldIssue {
	return { fileObjectId: line.fileObjectId, label: line.label, field, message }
}

/**
 * Send quote Fee (PHP) starts empty. Empty is missing (required); anything that is not a
 * whole number of pesos is invalid. An explicit 0 is allowed (with its remarks).
 */
export function validateQuotedFeeInput(feePhp: string): string | null {
	const text = feePhp.trim()
	if (!text) return QUOTE_FEE_REQUIRED_MESSAGE
	if (!/^\d+$/.test(text)) return QUOTE_FEE_INVALID_MESSAGE
	return null
}

/**
 * First Send quote failure, using the same check order as the review dialog:
 * document type, confirmations, ₱0 remarks, required eDST, then amount, ATC, and signer schedule.
 */
export function findFirstInvalidQuoteLine(
	lines: readonly QuoteLineValidationInput[],
	options: {
		isConsultation: boolean
		signerError?: (line: QuoteLineValidationInput) => string | null
	}
): QuoteLineFieldIssue | null {
	for (const line of lines) {
		if (line.documentType.trim().length === 0) {
			return issue(line, "documentType", QUOTE_DOCUMENT_TYPE_REQUIRED_MESSAGE)
		}
	}

	if (options.isConsultation) {
		for (const line of lines) {
			if (!line.documentTypeConfirmed) {
				return issue(line, "documentTypeConfirmed", QUOTE_DOCUMENT_TYPE_CONFIRM_MESSAGE)
			}
		}
		for (const line of lines) {
			const feeIssue = validateQuotedFeeInput(line.feePhp)
			if (feeIssue) {
				return issue(line, "feePhp", feeIssue)
			}
		}
		return null
	}

	for (const line of lines) {
		if (!line.documentTypeConfirmed) {
			return issue(line, "documentTypeConfirmed", QUOTE_DOCUMENT_TYPE_CONFIRM_MESSAGE)
		}
		if (!line.signingStatusConfirmed) {
			return issue(line, "signingStatusConfirmed", QUOTE_SIGNING_STATUS_CONFIRM_MESSAGE)
		}
	}

	for (const line of lines) {
		const remarksIssue = validateNotarialFeeRemarks({ feeRemarks: line.feeRemarks })
		if (remarksIssue) {
			return issue(line, "feeRemarks", remarksIssue)
		}
	}

	for (const line of lines) {
		const feeIssue = validateQuotedFeeInput(line.feePhp)
		if (feeIssue) {
			return issue(line, "feePhp", feeIssue)
		}
	}

	for (const line of lines) {
		if (notarialActRequiresEdst(line.notarizationType) && line.edstCount < 1) {
			return issue(line, "edstCount", EDST_REQUIRED_FOR_ACT_MESSAGE)
		}
	}

	for (const line of lines) {
		if (line.edstCount > 0) {
			// One shared amount/ATC covers the whole stamp quantity on the document.
			const stamps = line.edstStamps ?? []
			const shared = stamps[0]
			if (!shared || parseEdstAmountPhp(shared.amountPhp) <= 0) {
				return issue(line, "edstAmount", QUOTE_EDST_AMOUNT_REQUIRED_MESSAGE)
			}
			if (!normalizeEdstAtcCode(shared.atcCode)) {
				return issue(line, "edstAtc", QUOTE_EDST_ATC_REQUIRED_MESSAGE)
			}
		}
		const signerError = options.signerError?.(line)
		if (signerError) return issue(line, "sessionSigners", signerError)
	}

	return null
}

export function quoteSubmitToastForIssue(
	issue: QuoteLineFieldIssue,
	lines: readonly QuoteLineValidationInput[],
	isConsultation: boolean
): string {
	if (issue.field === "documentType") {
		return `${issue.label}: ${QUOTE_DOCUMENT_TYPE_REQUIRED_MESSAGE}`
	}
	if (issue.field === "documentTypeConfirmed" || issue.field === "signingStatusConfirmed") {
		if (isConsultation) {
			const labels = lines.filter(line => !line.documentTypeConfirmed).map(line => line.label)
			return `Confirm the document type for ${labels.join(", ")} before sending the quote.`
		}
		const labels = lines
			.filter(line => !line.documentTypeConfirmed || !line.signingStatusConfirmed)
			.map(line => line.label)
		return `Confirm the document type and signing status for ${labels.join(", ")} before sending the quote.`
	}
	if (issue.field === "feeRemarks") {
		return `${issue.label}: ${issue.message}`
	}
	if (issue.field === "edstCount") {
		return `${issue.label}: ${EDST_REQUIRED_FOR_ACT_MESSAGE}`
	}
	if (issue.field === "edstAmount") {
		return `${issue.label}: ${QUOTE_EDST_AMOUNT_REQUIRED_MESSAGE}`
	}
	if (issue.field === "edstAtc") {
		return `${issue.label}: ${QUOTE_EDST_ATC_REQUIRED_MESSAGE}`
	}
	return `${issue.label}: ${issue.message}`
}
