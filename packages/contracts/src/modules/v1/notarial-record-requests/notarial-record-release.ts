import type { NotarialLetterDocument } from "./notarial-record-letters.js"
import {
	NOTARIAL_RECORD_ENF_PLATFORM_LINE,
	NOTARIZATION_MODE_LABELS,
	REPRODUCTION_APPROVED_ITEM_LABELS,
	type NotarizationMode,
	type ReproductionApprovedItem,
} from "./notarial-record-request.options.js"

/**
 * RON-147 — reproduction release copies generated from the stored record. The copy of the
 * notarized document itself is the existing notarized PDF download (owner only). A reproduction
 * is never a certified true copy: no Certification of True Copy page, and every page says so.
 */

export const REPRODUCTION_RELEASE_COPY_ITEMS = [
	"enb_entry_reproduction",
	"notarization_verification",
] as const satisfies readonly ReproductionApprovedItem[]
export type ReproductionReleaseCopyItem = (typeof REPRODUCTION_RELEASE_COPY_ITEMS)[number]

export const REPRODUCTION_NOT_CTC_NOTICE = "Reproduction — not a certified true copy."

export type ReproductionReleaseCopyInput = {
	item: ReproductionReleaseCopyItem
	referenceNo: string
	releasedOn: string
	record: {
		enpName: string
		commissionNo: string
		enbEntryNo: string
		dateOfNotarization: string
		documentType: string
		documentTitle: string
		principals: string
		witnesses: string
		mode: NotarizationMode
	}
}

export function reproductionReleaseCopyFilename(
	item: ReproductionReleaseCopyItem,
	referenceNo: string
): string {
	const name = item === "enb_entry_reproduction" ? "enb-entry-reproduction" : "verification"
	return `${referenceNo}-${name}.pdf`
}

export function buildReproductionReleaseCopy(
	input: ReproductionReleaseCopyInput
): NotarialLetterDocument {
	const title = REPRODUCTION_APPROVED_ITEM_LABELS[input.item]
	const r = input.record
	const dash = (v: string) => v.trim() || "—"
	const recordRows = [
		{ label: "ENB Entry No.", value: dash(r.enbEntryNo) },
		{ label: "Date of Notarization", value: dash(r.dateOfNotarization) },
		{ label: "Document Type", value: dash(r.documentType) },
		{ label: "Document Title", value: dash(r.documentTitle) },
		{ label: "Principal(s)", value: dash(r.principals) },
		{ label: "Witness(es)", value: dash(r.witnesses) },
		{ label: "Electronic Notary Public (ENP)", value: dash(r.enpName) },
		{ label: "Commission No.", value: dash(r.commissionNo) },
		{ label: "Notarization Mode", value: NOTARIZATION_MODE_LABELS[r.mode] },
	]
	const footer = `${REPRODUCTION_NOT_CTC_NOTICE} Request ${input.referenceNo}, released ${input.releasedOn}. The original electronic notarial record is unchanged.`
	return {
		title,
		subject: `${title} — ${input.referenceNo}`,
		blocks: [
			{ type: "title", text: title },
			{ type: "subtitle", text: REPRODUCTION_NOT_CTC_NOTICE },
			{
				type: "rows",
				rows: [
					{ label: "Request Reference No.", value: input.referenceNo },
					{ label: "Date Released", value: input.releasedOn },
				],
			},
			{
				type: "heading",
				text:
					input.item === "enb_entry_reproduction"
						? "Electronic Notarial Book entry"
						: "Notarization verified against the Electronic Notarial Book",
			},
			{ type: "rows", rows: recordRows },
			...(input.item === "notarization_verification"
				? [
						{
							type: "para" as const,
							text: "The notarization above was verified by the originating Electronic Notary Public against the entry in the Electronic Notarial Book.",
						},
					]
				: []),
			{ type: "para", text: footer, bold: true },
			{ type: "lines", lines: [NOTARIAL_RECORD_ENF_PLATFORM_LINE] },
		],
	}
}
