import { randomInt } from "node:crypto"
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib"

import type { CtcRequestLetter, CtcRequestLetterInput } from "@repo/contracts"
import type { documentReviewRequestFiles } from "@repo/db/schema"

import { CTC_NOTARIZATION_TYPE } from "./ctc-decision"

/**
 * RON-127 — the Copy Request letter a principal e-signs before submitting a Certified True Copy.
 *
 * Stored on the review file row as JSON (the record of truth, including the signature image) and
 * rendered to a PDF on request. It is never a review file, so it is never quoted or notarized.
 */

export type StoredCtcRequestLetter = NonNullable<
	(typeof documentReviewRequestFiles.$inferSelect)["ctcRequestLetter"]
>

export const CTC_BLANK_UPLOAD_MESSAGE =
	"Request a Certified True Copy from the notarized document itself: open Notarized documents and choose Request copy."

/**
 * RON-127: a Certified True Copy starts from an existing ENB record (Notarized documents →
 * Request copy). A blank upload that asks for one is refused, so a CTC can never reach the pool.
 */
export function isBlankUploadCtc(
	documents: ReadonlyArray<{ notarizationType?: string | null }>,
	requestNotarizationType?: string | null
): boolean {
	if (requestNotarizationType === CTC_NOTARIZATION_TYPE) return true
	return documents.some(doc => doc.notarizationType === CTC_NOTARIZATION_TYPE)
}

/**
 * Request Reference No. for a CTC, e.g. `CTC-20261123-7F3K9Q`. The same number heads the Copy
 * Request, the Approval or Denial letter and the certificate page. Unique in the database.
 */
export function newCtcReferenceNo(
	now: Date,
	pick: (max: number) => number = max => randomInt(max)
): string {
	const ymd = now.toISOString().slice(0, 10).replace(/-/g, "")
	const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	let suffix = ""
	for (let i = 0; i < 6; i++) suffix += alphabet[pick(alphabet.length)]
	return `CTC-${ymd}-${suffix}`
}

export function toStoredCtcRequestLetter(
	input: CtcRequestLetterInput,
	signedAt: Date
): StoredCtcRequestLetter {
	return {
		dateOfRequest: input.dateOfRequest,
		requestingPartyName: input.requestingPartyName,
		enpName: input.enpName ?? "",
		dateOfNotarization: input.dateOfNotarization ?? "",
		commissionNo: input.commissionNo ?? "",
		documentType: input.documentType ?? "",
		principals: input.principals ?? "",
		enfName: input.enfName ?? "",
		enbDocEntryNo: input.enbDocEntryNo ?? "",
		purpose: input.purpose,
		attachments: input.attachments ?? "",
		address: input.address ?? "",
		email: input.email ?? "",
		contactNumber: input.contactNumber ?? "",
		signature: {
			imageDataUrl: input.signature.imageDataUrl,
			signatureType: input.signature.signatureType,
		},
		signedAt: signedAt.toISOString(),
	}
}

/** API shape: every field except the signature image (open the PDF for that). */
export function shapeCtcRequestLetterSummary(
	stored: StoredCtcRequestLetter | null | undefined
): (Omit<CtcRequestLetter, "signature"> & { signatureType: CtcRequestLetter["signature"]["signatureType"] }) | null {
	if (!stored) return null
	const { signature, ...rest } = stored
	return { ...rest, signatureType: signature.signatureType }
}

const PAGE = { width: 595.28, height: 841.89, margin: 56 } // A4 portrait, points

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
	const lines: string[] = []
	for (const paragraph of text.split(/\r?\n/)) {
		let line = ""
		for (const word of paragraph.split(/\s+/).filter(Boolean)) {
			const next = line ? `${line} ${word}` : word
			if (font.widthOfTextAtSize(next, size) <= maxWidth) {
				line = next
			} else {
				if (line) lines.push(line)
				line = word
			}
		}
		lines.push(line)
	}
	return lines
}

/** pdf-lib standard fonts are WinAnsi only; replace what they cannot draw. */
function winAnsi(text: string): string {
	return text
		.replace(/[‘’]/g, "'")
		.replace(/[“”]/g, '"')
		.replace(/[–—]/g, "-")
		.replace(/₱/g, "PHP ")
		.replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "?")
}

export async function renderCtcRequestLetterPdf(letter: StoredCtcRequestLetter): Promise<Buffer> {
	const pdf = await PDFDocument.create()
	pdf.setTitle("Copy Request Letter")
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
	const width = PAGE.width - PAGE.margin * 2
	let page: PDFPage = pdf.addPage([PAGE.width, PAGE.height])
	let y = PAGE.height - PAGE.margin

	const ensure = (height: number) => {
		if (y - height >= PAGE.margin) return
		page = pdf.addPage([PAGE.width, PAGE.height])
		y = PAGE.height - PAGE.margin
	}
	const text = (value: string, opts?: { size?: number; bold?: boolean; gap?: number }) => {
		const size = opts?.size ?? 11
		const face = opts?.bold ? bold : font
		for (const line of wrap(winAnsi(value), face, size, width)) {
			ensure(size + 4)
			page.drawText(line, { x: PAGE.margin, y: y - size, size, font: face, color: rgb(0, 0, 0) })
			y -= size + 4
		}
		y -= opts?.gap ?? 4
	}
	const row = (label: string, value: string) => {
		if (!value.trim()) return
		text(`${label}: ${value}`)
	}

	text("COPY REQUEST LETTER", { size: 15, bold: true, gap: 2 })
	text("Request for Certified True Copy of Entry in the Electronic Notarial Book (ENB)", {
		size: 11,
		gap: 14,
	})
	// Same order as the form (RON-127): request, record details, purpose, attachments, contact
	// details, then the e-signature last.
	row("Date of Request", letter.dateOfRequest)
	row("Requesting Party", letter.requestingPartyName)
	y -= 8
	text("Details of the notarized document", { bold: true })
	row("Electronic Notary Public", letter.enpName)
	row("Commission No.", letter.commissionNo)
	row("Date of Notarization", letter.dateOfNotarization)
	row("Document Type", letter.documentType)
	row("Principal(s)", letter.principals)
	row("Electronic Notarization Facility", letter.enfName)
	row("ENB Document Entry No.", letter.enbDocEntryNo)
	y -= 8
	text("Purpose of the request", { bold: true })
	text(letter.purpose)
	if (letter.attachments.trim()) {
		text("Attachments", { bold: true })
		text(letter.attachments)
	}
	y -= 8
	text("Contact details of the requesting party", { bold: true })
	row("Address", letter.address)
	row("Email", letter.email)
	row("Contact Number", letter.contactNumber)
	y -= 12
	text(
		"I certify that the information above is true and correct, and I request a Certified True Copy of the identified entry for the purpose stated.",
		{ gap: 16 }
	)

	const match = /^data:image\/(png|jpeg);base64,(.+)$/.exec(letter.signature.imageDataUrl)
	if (match) {
		const bytes = Buffer.from(match[2]!, "base64")
		const image = match[1] === "png" ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes)
		const scale = Math.min(200 / image.width, 70 / image.height, 1)
		const w = image.width * scale
		const h = image.height * scale
		ensure(h + 40)
		page.drawImage(image, { x: PAGE.margin, y: y - h, width: w, height: h })
		y -= h + 4
	}
	page.drawLine({
		start: { x: PAGE.margin, y },
		end: { x: PAGE.margin + 220, y },
		thickness: 0.8,
		color: rgb(0, 0, 0),
	})
	y -= 4
	text(letter.requestingPartyName, { bold: true, gap: 0 })
	text(`Signed electronically on ${letter.signedAt}`, { size: 9 })

	return Buffer.from(await pdf.save())
}
