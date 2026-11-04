import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib"

import { sanitizePdfText, wrapText } from "@/features/legal-templates/lib/pdf-export"
import {
	defaultCopyRequestVerification,
	type CopyRequestVerificationData,
} from "@/features/legal-templates/types"

const PAGE_W = 612
const PAGE_H = 792
const MARGIN_H = 72
const MARGIN_TOP = 72
const MARGIN_BOTTOM = 72
const CONTENT_W = PAGE_W - MARGIN_H * 2
const SIZE_BODY = 10
const INK = rgb(0, 0, 0)

function blank(value: string | undefined, fallback = "_____________") {
	return value && value.trim() ? sanitizePdfText(value.trim()) : fallback
}

/** Minimum fields before the letter can become the REN/IEN session document. */
export function validateCopyRequestVerification(data: CopyRequestVerificationData | null | undefined): {
	valid: boolean
	errors: string[]
} {
	const errors: string[] = []
	const value = data ?? defaultCopyRequestVerification
	if (!value.dateOfRequest.trim()) errors.push("Enter the date of request on the Copy Request form.")
	if (!value.requestingPartyName.trim()) {
		errors.push("Enter the requesting party name on the Copy Request form.")
	}
	if (!value.enpName.trim()) errors.push("Enter the ENP name on the Copy Request form.")
	if (!value.purpose.trim()) errors.push("Enter the purpose of request on the Copy Request form.")
	return { valid: errors.length === 0, errors }
}

export function isCopyRequestVerificationComplete(
	data: CopyRequestVerificationData | null | undefined
): boolean {
	return validateCopyRequestVerification(data).valid
}

/** Builds the Copy Request letter PDF bytes used as the notarization session document. */
export async function buildCopyRequestVerificationPdfBytes(
	data: CopyRequestVerificationData
): Promise<Uint8Array> {
	const pdf = await PDFDocument.create()
	const regular = await pdf.embedFont(StandardFonts.Helvetica)
	const bold = await pdf.embedFont(StandardFonts.HelveticaBold)

	let page = pdf.addPage([PAGE_W, PAGE_H])
	const LH = SIZE_BODY * 1.55
	const x = MARGIN_H
	let y = PAGE_H - MARGIN_TOP

	const draw = (text: string, size = SIZE_BODY, font: PDFFont = regular, indent = 0) => {
		const lines = wrapText(text, font, size, CONTENT_W - indent)
		for (const line of lines) {
			if (y < MARGIN_BOTTOM + LH) {
				page = pdf.addPage([PAGE_W, PAGE_H])
				y = PAGE_H - MARGIN_TOP
			}
			page.drawText(line, { x: x + indent, y, size, font, color: INK })
			y -= LH
		}
	}

	const drawCentered = (text: string, size = SIZE_BODY, font: PDFFont = regular) => {
		const cleaned = sanitizePdfText(text)
		const textW = font.widthOfTextAtSize(cleaned, size)
		if (y < MARGIN_BOTTOM + LH) {
			page = pdf.addPage([PAGE_W, PAGE_H])
			y = PAGE_H - MARGIN_TOP
		}
		page.drawText(cleaned, { x: (PAGE_W - textW) / 2, y, size, font, color: INK })
		y -= LH
	}

	const party = blank(data.requestingPartyName, "[Name of Requesting Party]")
	const enp = blank(data.enpName, "[Name of ENP]")

	draw(`Date of Request: ${blank(data.dateOfRequest, "_________________________")}`)
	y -= LH * 0.5

	drawCentered("OFFICE OF THE ELECTRONIC NOTARY ADMINISTRATOR", SIZE_BODY, bold)
	drawCentered("Supreme Court of the Philippines")
	drawCentered("ens.enfaccreditation@judiciary.gov.ph")
	y -= LH * 0.4

	drawCentered("QUANBY LEGAL - QUANBY SOLUTIONS INC.", SIZE_BODY, bold)
	drawCentered("chrisma@quanbyit.com")
	y -= LH * 0.5

	drawCentered(
		"Subject: Copy Request for Verification of Electronic Notarial Commission and/or Electronic Notarization",
		SIZE_BODY,
		bold
	)
	y -= LH * 0.4

	draw("Ladies and Gentlemen:")
	y -= LH * 0.3
	draw(
		`I/We, ${party}, respectfully request verification and confirmation of the electronic notarization described below pursuant to A.M. No. 24-10-14-SC, or the Rules on Electronic Notarization:`
	)
	y -= LH * 0.3

	draw(`Electronic Notary Public (ENP): ${blank(data.enpName, "____________________________")}`)
	draw(`Date of Notarization: ${blank(data.dateOfNotarization, "_______________")}`)
	draw(
		`Electronic Notarial Commission No.: ${blank(data.commissionNo, "________________________")}`
	)
	draw(`Document Type: ${blank(data.documentType, "___________________")}`)
	draw(
		`Principal/s: ${blank(data.principals, "____________________________________________________________________________")}`
	)
	draw(
		`Electronic Notarization Facility (ENF): ${blank(data.enfName, "_______________________")}`
	)
	draw(`ENB Doc Entry No.: ${blank(data.enbDocEntryNo, "_______________")}`)
	y -= LH * 0.3

	draw("In particular, I/we respectfully request confirmation of the following:")
	y -= LH * 0.2
	draw(
		`1. Whether ${enp} held a valid and subsisting electronic notarial commission on the date of the above notarization, including the validity period of such commission; and/or`
	)
	draw(
		"2. Whether the above-described document and electronic notarization are reflected in the official electronic notarial records maintained by or submitted to the proper authority."
	)
	y -= LH * 0.3

	draw(
		"I/We likewise respectfully request a copy of the relevant electronic notarial record, electronically notarized document, and/or appropriate certification or record confirming the ENP's commission, as may be available and subject to applicable rules and procedures."
	)
	y -= LH * 0.3

	draw(
		`This request is being made for ${blank(
			data.purpose,
			"[briefly state purpose, e.g., verification, due diligence, legal proceeding, transaction, records purposes]"
		)}. The requested information is necessary for, and will be used solely in connection with, such purpose, pursuant to an applicable lawful basis under the Data Privacy Act, except as otherwise required by law.`
	)
	y -= LH * 0.3

	draw(
		`Attached are copies of ${blank(
			data.attachments,
			"[the document sought to be verified / valid identification / proof of authority / other supporting documents]"
		)} for reference.`
	)
	y -= LH * 0.3

	draw(
		"Should additional information or documentation be required to process this request, please advise me/us accordingly. Thank you."
	)
	y -= LH * 0.8

	draw("Very truly yours,")
	y -= LH * 0.8
	draw(blank(data.requestingPartyName, "[NAME OF REQUESTING PARTY]").toUpperCase(), SIZE_BODY, bold)
	draw(blank(data.address, "[Address]"))
	draw(blank(data.email, "[Email Address]"))
	draw(blank(data.contactNumber, "[Contact Number]"))

	return pdf.save()
}

export function copyRequestVerificationPdfFile(
	bytes: Uint8Array,
	filename = `copy-request-verification-${Date.now()}.pdf`
): File {
	return new File([Uint8Array.from(bytes)], filename, { type: "application/pdf" })
}
