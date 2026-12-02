import { PDFDocument } from "pdf-lib"

import {
	buildInspectionApprovalNotice,
	buildInspectionDenialNotice,
	buildInspectionRequestLetter,
	buildReproductionAcknowledgment,
	buildReproductionApprovalNotice,
	buildReproductionRequestLetter,
	buildReproductionUnableToVerifyNotice,
	type NotarialLetterDocument,
} from "@repo/contracts"

import {
	hex,
	pageContent,
	pageImageCount,
} from "@/modules/v1/document-review-requests/lib/ctc-letterhead.test-utils"

import { renderNotarialRecordPdf } from "./notarial-record-documents"

const signatory = { enpName: "Atty. Ana Santos", commissionNo: "ENP-1", contact: "ana@example.com" }
const details = {
	requestingParty: "Juan Dela Cruz",
	enpName: "Atty. Ana Santos",
	commissionNo: "ENP-1",
	dateOfNotarization: "November 1, 2026",
	enbEntryNo: "2026-11-0001",
	documentTitle: "Deed of Sale",
	mode: "ien" as const,
}

const DOCUMENTS: Array<[string, NotarialLetterDocument]> = [
	[
		"inspection request",
		buildInspectionRequestLetter({ requester: { fullName: "Juan Dela Cruz" } }),
	],
	[
		"reproduction request",
		buildReproductionRequestLetter({ requestingPartyName: "Juan Dela Cruz" }),
	],
	[
		"inspection approval",
		buildInspectionApprovalNotice({
			dateLabel: "x",
			referenceNo: "INS-1",
			to: { name: "Juan", email: "j@example.com" },
			details,
			approvedNature: ["physical_inspection"],
			authorizedCopy: false,
			schedule: {
				method: "physical",
				date: "d",
				time: "t",
				venueOrMeeting: "v",
				authorizedRepresentative: "",
			},
			additionalDocuments: "",
			signatory,
			approvedBy: "Atty. Ana Santos",
			dateOfApproval: "x",
		}),
	],
	[
		"inspection denial",
		buildInspectionDenialNotice({
			dateLabel: "x",
			referenceNo: "INS-1",
			to: { name: "Juan", email: "j@example.com" },
			details,
			reasons: ["overly_broad"],
			reasonOther: "",
			explanation: "e",
			reconsideration: "",
			signatory,
			dateOfDecision: "x",
		}),
	],
	[
		"reproduction acknowledgment",
		buildReproductionAcknowledgment({
			dateLabel: "x",
			referenceNo: "REP-1",
			to: { name: "Juan", email: "j@example.com", contact: "0917" },
			from: { enpName: "Atty. Ana Santos", commissionNo: "ENP-1" },
			dateOfRequest: "x",
			details: { ...details, documentType: "Deed", principals: "Juan" },
			dateOfAcceptance: "x",
		}),
	],
	[
		"reproduction approval",
		buildReproductionApprovalNotice({
			dateLabel: "x",
			referenceNo: "REP-1",
			to: { name: "Juan", email: "j@example.com" },
			verification: details,
			approvedItems: ["notarial_record_copy"],
			releaseMode: "electronic",
			releaseOther: "",
			signatory,
		}),
	],
	[
		"reproduction unable to verify",
		buildReproductionUnableToVerifyNotice({
			dateLabel: "x",
			referenceNo: "REP-1",
			to: { name: "Juan", email: "j@example.com" },
			details,
			reasons: ["records_unavailable"],
			reasonOther: "",
			additionalInformation: "a",
			signatory,
		}),
	],
]

describe("Inspection / Reproduction PDFs on the RON-140 letterhead (RON-148)", () => {
	it.each(DOCUMENTS)(
		"%s: both logos and the footer on every page, no [X] text",
		async (_name, doc) => {
			const pdf = await PDFDocument.load(await renderNotarialRecordPdf(doc))
			expect(pdf.getTitle()).toBe(doc.title)
			for (let i = 0; i < pdf.getPageCount(); i++) {
				expect(pageImageCount(pdf, i)).toBeGreaterThanOrEqual(2)
				const content = pageContent(pdf, i)
				expect(content).toContain(hex(`Page ${i + 1} of ${pdf.getPageCount()}`))
				expect(content).not.toContain(hex("[X]"))
				expect(content).not.toContain(hex("[ ]"))
			}
		}
	)

	it("draws the principal's e-signature image above the signature line", async () => {
		const doc = buildReproductionRequestLetter({ requestingPartyName: "Juan" })
		// 1x1 transparent PNG
		const png =
			"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
		const signed = await PDFDocument.load(
			await renderNotarialRecordPdf(doc, { signatureImageDataUrl: png })
		)
		const unsigned = await PDFDocument.load(await renderNotarialRecordPdf(doc))
		const count = (p: PDFDocument) =>
			Array.from({ length: p.getPageCount() }, (_, i) => pageImageCount(p, i)).reduce(
				(a, b) => a + b,
				0
			)
		expect(count(signed)).toBe(count(unsigned) + 1)
	})

	it("draws semibold template markup as bold text, never the literal tag", async () => {
		const pdf = await PDFDocument.load(
			await renderNotarialRecordPdf({
				title: "T",
				subject: "S",
				blocks: [{ type: "para", text: 'A <text weight="semibold">Bold</text> B' }],
			})
		)
		const content = pageContent(pdf, 0)
		expect(content).not.toContain(hex("<text"))
		expect(content).toContain(hex("Bold"))
	})
})
