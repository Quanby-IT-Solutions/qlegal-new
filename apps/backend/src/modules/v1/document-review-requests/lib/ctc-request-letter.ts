import { randomInt } from "node:crypto"

import {
	buildCopyRequestLetterModel,
	COPY_REQUEST_LETTER_TITLE,
	type CtcRequestLetter,
	type CtcRequestLetterInput,
} from "@repo/contracts"
import type { documentReviewRequestFiles } from "@repo/db/schema"

import { CTC_NOTARIZATION_TYPE } from "./ctc-decision"
import { createBrandedLetter } from "./ctc-letterhead"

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
export function shapeCtcRequestLetterSummary(stored: StoredCtcRequestLetter | null | undefined):
	| (Omit<CtcRequestLetter, "signature"> & {
			signatureType: CtcRequestLetter["signature"]["signatureType"]
	  })
	| null {
	if (!stored) return null
	const { signature, ...rest } = stored
	return { ...rest, signatureType: signature.signatureType }
}

/**
 * RON-140: the signed Copy Request PDF is the same letter the principal previewed and signed
 * (shared model `buildCopyRequestLetterModel`), on the branded letterhead, with the e-signature
 * and the "Signed electronically on …" line.
 */
export async function renderCtcRequestLetterPdf(letter: StoredCtcRequestLetter): Promise<Buffer> {
	const model = buildCopyRequestLetterModel(letter)
	const doc = await createBrandedLetter(COPY_REQUEST_LETTER_TITLE)
	const write = doc.write

	write(`${model.dateOfRequest.label}: ${model.dateOfRequest.value}`, { gap: 12 })
	for (const block of model.addressees) {
		block.forEach((line, i) => write(line, { bold: i === 0, align: "center", gap: 0 }))
		doc.moveDown(10)
	}
	write(model.subject, { bold: true, align: "center", gap: 12 })
	write(model.salutation, { gap: 8 })
	write(model.intro, { gap: 8 })
	for (const row of model.details) write(`${row.label}: ${row.value}`, { gap: 1 })
	doc.moveDown(8)
	write(model.confirmationsIntro, { gap: 4 })
	model.confirmations.forEach((item, i) => write(`${i + 1}. ${item}`, { indent: 14, gap: 4 }))
	doc.moveDown(4)
	for (const paragraph of model.paragraphs) write(paragraph, { gap: 8 })
	write(model.valediction, { gap: 10 })

	const match = /^data:image\/(png|jpeg);base64,(.+)$/.exec(letter.signature.imageDataUrl)
	if (match) {
		const bytes = Buffer.from(match[2]!, "base64")
		const image = match[1] === "png" ? await doc.pdf.embedPng(bytes) : await doc.pdf.embedJpg(bytes)
		doc.drawImage(image, 200, 60)
	}
	doc.rule()
	write(model.signatory.name, { bold: true, gap: 0 })
	for (const line of model.signatory.lines) write(line, { gap: 0 })
	doc.moveDown(6)
	write(`Signed electronically on ${letter.signedAt}`, { size: 9 })

	return doc.finish()
}
