/**
 * The request letter and the approval letter PDFs draw the e-signature image (drawn, typed and
 * uploaded all arrive as a PNG/JPEG data URL). Real renderer, no mocks.
 */
import {
	buildNotarialCtcApprovalNotice,
	buildNotarialCtcRequestLetter,
	type NotarialCtcApprovalNotice,
	type NotarialCtcRequestLetterFields,
} from "@repo/contracts"
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib"

import { renderLetterPdf } from "@/modules/v1/document-review-requests/lib/ctc-letters"

const PNG_1X1 =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=="
// A real 1x1 JPEG.
const JPEG_1X1 = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5/ooooA//2Q=="

async function imageCount(pdf: Buffer): Promise<number> {
	const doc = await PDFDocument.load(pdf)
	let n = 0
	for (const [, obj] of doc.context.enumerateIndirectObjects()) {
		if (obj instanceof PDFRawStream && obj.dict.get(PDFName.of("Subtype")) === PDFName.of("Image")) n++
	}
	return n
}

const fields: NotarialCtcRequestLetterFields = {
	dateOfRequest: "December 7, 2026",
	requestingPartyName: "Juan Dela Cruz",
	address: "Albay",
	email: "juan@example.com",
	contactNumber: "0917",
	purpose: "Court filing",
	attachmentsDescribed: "",
	enpName: "Atty. Maria Santos",
	commissionNo: "ENP-2026-01",
	dateOfNotarization: "",
	documentType: "",
	principals: "",
	enfName: "Quanby",
	enbEntryNo: "2026-0042",
}

describe("e-signature on the letter PDFs", () => {
	const doc = buildNotarialCtcRequestLetter(fields)

	it("draws the client's signature image on the request letter", async () => {
		const without = await imageCount(await renderLetterPdf(doc, {}))
		const withPng = await imageCount(await renderLetterPdf(doc, { signatureImageDataUrl: PNG_1X1 }))
		expect(withPng).toBe(without + 1)
	})

	it("draws a JPEG signature too", async () => {
		const without = await imageCount(await renderLetterPdf(doc, {}))
		const withJpeg = await imageCount(
			await renderLetterPdf(doc, { signatureImageDataUrl: JPEG_1X1 })
		)
		expect(withJpeg).toBe(without + 1)
	})

	it("draws the ENP's signature image on the Notice of Approval", async () => {
		const notice: NotarialCtcApprovalNotice = {
			dateOfApproval: "December 8, 2026",
			referenceNo: "CTC-20261207-ABCDEF",
			requester: { name: "Juan Dela Cruz", address: "Albay", email: "juan@example.com" },
			dateOfRequest: "December 7, 2026",
			record: {
				enpName: "Atty. Maria Santos",
				commissionNo: "ENP-2026-01",
				dateOfNotarization: "April 10, 2026",
				documentType: "Affidavit of Loss",
				principals: "Pedro Penduko",
				enbEntryNo: "2026-0042",
			},
			commissionResult: "valid",
			commissionValidFrom: "2026-01-01",
			commissionValidTo: "2027-12-31",
			recordResults: ["reflected"],
			releaseItems: ["notarized_document"],
			releaseOther: "",
			modeOfRelease: "Email",
			dateOfRelease: "December 8, 2026",
			enpSignatory: { name: "Atty. Maria Santos", address: "Legazpi City", email: "maria@example.com" },
			attachments: ["Copy of the electronically notarized document"],
		}
		const approval = buildNotarialCtcApprovalNotice(notice)
		const without = await imageCount(await renderLetterPdf(approval, {}))
		const withSig = await imageCount(
			await renderLetterPdf(approval, { signatureImageDataUrl: PNG_1X1 })
		)
		expect(withSig).toBe(without + 1)
	})
})
