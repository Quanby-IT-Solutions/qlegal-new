/**
 * Copy eligible Send-quote fields from the first document onto the rest (QUA-380
 * pattern for the ENP quote wizard / Upload for a client).
 */

import type { SessionSignerSlot } from "@repo/contracts"

export const QUOTE_LINE_AUTOFILL_FIELDS = [
	"documentType",
	"documentTypeSelection",
	"enpDocumentTypeId",
	"notarizationType",
	"purposeOfNotarization",
	"feePhp",
	"feeRemarks",
	"signingMode",
	"sessionSignerSlots",
	"edstCount",
	"edstAmountPhp",
	"edstAtcCode",
	"documentTypeConfirmed",
	"signingStatusConfirmed",
	"partySigningStatuses",
] as const

export type QuoteLineAutofillField = (typeof QUOTE_LINE_AUTOFILL_FIELDS)[number]

const FIELD_LABELS: Record<QuoteLineAutofillField, string> = {
	documentType: "Document type",
	documentTypeSelection: "Document type",
	enpDocumentTypeId: "Document type",
	notarizationType: "Notarial act / request",
	purposeOfNotarization: "Purpose of notarization",
	feePhp: "Fee",
	feeRemarks: "Fee remarks",
	signingMode: "Client signing status",
	sessionSignerSlots: "Signer roles & schedules",
	edstCount: "eDST count",
	edstAmountPhp: "eDST amount",
	edstAtcCode: "eDST ATC",
	documentTypeConfirmed: "Document type confirmation",
	signingStatusConfirmed: "Signing status confirmation",
	partySigningStatuses: "Party signing statuses",
}

export interface QuoteLineAutofillSource {
	fileObjectId: string
	label: string
	notarizationType: string
	feePhp: string
	feeRemarks: string
	documentType: string
	documentTypeSelection: string
	enpDocumentTypeId?: string
	signingMode: "live" | "pre_signed"
	sessionSignerSlots: SessionSignerSlot[]
	edstCount: number
	edstAmountPhp: string
	edstAtcCode: string
	documentTypeConfirmed: boolean
	signingStatusConfirmed: boolean
	partySigningStatuses: ReadonlyArray<{
		signingStatus: "pre_signed" | "to_sign"
		signedAt: string | null
		signedLocation: string | null
	}>
	purposeOfNotarization: string
}

export interface QuoteLineAutofillOverwrite {
	fileObjectId: string
	documentName: string
	field: QuoteLineAutofillField
	label: string
	fromLabel: string
	toLabel: string
}

export interface QuoteLineAutofillPlan<T extends QuoteLineAutofillSource> {
	sourceId: string
	orderedIds: string[]
	overwrites: QuoteLineAutofillOverwrite[]
	nextLines: T[]
}

function cloneSlots(slots: SessionSignerSlot[]): SessionSignerSlot[] {
	return slots.map(slot => ({ ...slot }))
}

function clonePartyStatuses(
	statuses: QuoteLineAutofillSource["partySigningStatuses"]
): QuoteLineAutofillSource["partySigningStatuses"] {
	return statuses.map(status => ({ ...status }))
}

/** Fresh copy of autofill-eligible fields from `source` onto `target` identity fields. */
export function copyEligibleQuoteLineFields<T extends QuoteLineAutofillSource>(
	source: T,
	target: T
): T {
	return {
		...target,
		notarizationType: source.notarizationType,
		feePhp: source.feePhp,
		feeRemarks: source.feeRemarks,
		documentType: source.documentType,
		documentTypeSelection: source.documentTypeSelection,
		enpDocumentTypeId: source.enpDocumentTypeId,
		signingMode: source.signingMode,
		sessionSignerSlots: cloneSlots(source.sessionSignerSlots),
		edstCount: source.edstCount,
		edstAmountPhp: source.edstAmountPhp,
		edstAtcCode: source.edstAtcCode,
		documentTypeConfirmed: source.documentTypeConfirmed,
		signingStatusConfirmed: source.signingStatusConfirmed,
		partySigningStatuses: [...clonePartyStatuses(source.partySigningStatuses)],
		purposeOfNotarization: source.purposeOfNotarization,
	}
}

function displayValue(field: QuoteLineAutofillField, line: QuoteLineAutofillSource): string {
	switch (field) {
		case "documentType":
		case "documentTypeSelection":
			return line.documentType.trim() || "—"
		case "enpDocumentTypeId":
			return line.enpDocumentTypeId?.trim() || "—"
		case "notarizationType":
			return line.notarizationType
		case "purposeOfNotarization":
			return line.purposeOfNotarization.trim() || "—"
		case "feePhp":
			return line.feePhp.trim() || "0"
		case "feeRemarks":
			return line.feeRemarks.trim() || "—"
		case "signingMode":
			return line.signingMode === "pre_signed" ? "Signed" : "Unsigned"
		case "sessionSignerSlots":
			return `${line.sessionSignerSlots.length} signer${line.sessionSignerSlots.length === 1 ? "" : "s"}`
		case "edstCount":
			return String(line.edstCount)
		case "edstAmountPhp":
			return line.edstAmountPhp.trim() || "—"
		case "edstAtcCode":
			return line.edstAtcCode.trim() || "—"
		case "documentTypeConfirmed":
			return line.documentTypeConfirmed ? "Confirmed" : "Not confirmed"
		case "signingStatusConfirmed":
			return line.signingStatusConfirmed ? "Confirmed" : "Not confirmed"
		case "partySigningStatuses":
			return line.partySigningStatuses.length
				? `${line.partySigningStatuses.length} part${line.partySigningStatuses.length === 1 ? "y" : "ies"}`
				: "—"
	}
}

function fieldDiffers(
	field: QuoteLineAutofillField,
	source: QuoteLineAutofillSource,
	dest: QuoteLineAutofillSource
): boolean {
	switch (field) {
		case "documentType":
			return source.documentType.trim() !== dest.documentType.trim()
		case "documentTypeSelection":
			return source.documentTypeSelection !== dest.documentTypeSelection
		case "enpDocumentTypeId":
			return (source.enpDocumentTypeId ?? "") !== (dest.enpDocumentTypeId ?? "")
		case "notarizationType":
			return source.notarizationType !== dest.notarizationType
		case "purposeOfNotarization":
			return source.purposeOfNotarization.trim() !== dest.purposeOfNotarization.trim()
		case "feePhp":
			return source.feePhp.trim() !== dest.feePhp.trim()
		case "feeRemarks":
			return source.feeRemarks.trim() !== dest.feeRemarks.trim()
		case "signingMode":
			return source.signingMode !== dest.signingMode
		case "sessionSignerSlots":
			return JSON.stringify(source.sessionSignerSlots) !== JSON.stringify(dest.sessionSignerSlots)
		case "edstCount":
			return source.edstCount !== dest.edstCount
		case "edstAmountPhp":
			return source.edstAmountPhp.trim() !== dest.edstAmountPhp.trim()
		case "edstAtcCode":
			return source.edstAtcCode.trim() !== dest.edstAtcCode.trim()
		case "documentTypeConfirmed":
			return source.documentTypeConfirmed !== dest.documentTypeConfirmed
		case "signingStatusConfirmed":
			return source.signingStatusConfirmed !== dest.signingStatusConfirmed
		case "partySigningStatuses":
			return JSON.stringify(source.partySigningStatuses) !== JSON.stringify(dest.partySigningStatuses)
	}
}

/** Skip noisy duplicate labels when both type fields change together. */
const OVERWRITE_DISPLAY_FIELDS: QuoteLineAutofillField[] = [
	"documentType",
	"notarizationType",
	"purposeOfNotarization",
	"feePhp",
	"feeRemarks",
	"signingMode",
	"sessionSignerSlots",
	"edstCount",
	"edstAmountPhp",
	"edstAtcCode",
	"documentTypeConfirmed",
	"signingStatusConfirmed",
	"partySigningStatuses",
]

export function planQuoteLineAutofill<T extends QuoteLineAutofillSource>(
	lines: readonly T[]
): QuoteLineAutofillPlan<T> | null {
	const source = lines[0]
	if (!source || lines.length < 2) return null

	const overwrites: QuoteLineAutofillOverwrite[] = []
	const nextLines = lines.map((line, index) => {
		if (index === 0) return line
		for (const field of OVERWRITE_DISPLAY_FIELDS) {
			if (!fieldDiffers(field, source, line)) continue
			overwrites.push({
				fileObjectId: line.fileObjectId,
				documentName: line.label.trim() || `Document ${index + 1}`,
				field,
				label: FIELD_LABELS[field],
				fromLabel: displayValue(field, line),
				toLabel: displayValue(field, source),
			})
		}
		return copyEligibleQuoteLineFields(source, line)
	})

	return {
		sourceId: source.fileObjectId,
		orderedIds: lines.map(line => line.fileObjectId),
		overwrites,
		nextLines,
	}
}

export function quoteAutofillPlansMatch<T extends QuoteLineAutofillSource>(
	preview: QuoteLineAutofillPlan<T>,
	fresh: QuoteLineAutofillPlan<T>
): boolean {
	if (preview.sourceId !== fresh.sourceId) return false
	if (preview.orderedIds.length !== fresh.orderedIds.length) return false
	for (let index = 0; index < preview.orderedIds.length; index++) {
		if (preview.orderedIds[index] !== fresh.orderedIds[index]) return false
	}
	if (preview.overwrites.length !== fresh.overwrites.length) return false
	for (let index = 0; index < preview.overwrites.length; index++) {
		const left = preview.overwrites[index]!
		const right = fresh.overwrites[index]!
		if (
			left.fileObjectId !== right.fileObjectId ||
			left.field !== right.field ||
			left.fromLabel !== right.fromLabel ||
			left.toLabel !== right.toLabel
		) {
			return false
		}
	}
	return true
}

export function groupQuoteAutofillOverwrites(overwrites: readonly QuoteLineAutofillOverwrite[]) {
	const byDoc = new Map<
		string,
		{ fileObjectId: string; documentName: string; rows: QuoteLineAutofillOverwrite[] }
	>()
	for (const row of overwrites) {
		const existing = byDoc.get(row.fileObjectId)
		if (existing) {
			existing.rows.push(row)
			continue
		}
		byDoc.set(row.fileObjectId, {
			fileObjectId: row.fileObjectId,
			documentName: row.documentName,
			rows: [row],
		})
	}
	return [...byDoc.values()]
}
