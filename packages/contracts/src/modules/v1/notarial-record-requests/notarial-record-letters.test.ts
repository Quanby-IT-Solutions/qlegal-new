import { describe, expect, it } from "vitest"

import {
	buildInspectionApprovalNotice,
	buildInspectionDenialNotice,
	buildInspectionRequestLetter,
	buildReproductionAcknowledgment,
	buildReproductionApprovalNotice,
	buildReproductionRequestLetter,
	buildReproductionUnableToVerifyNotice,
	ENP_USE_ONLY_HEADING,
	normalizeTemplateMarkup,
	notarialRecordDocumentFilename,
	REPRODUCTION_QREDIT_PARAGRAPH,
	type NotarialLetterDocument,
} from "./notarial-record-letters.js"

const signatory = {
	enpName: "Atty. Ana Santos",
	commissionNo: "ENP-2026-001",
	contact: "ana@example.com",
}
const details = {
	requestingParty: "Juan Dela Cruz",
	enpName: "Atty. Ana Santos",
	commissionNo: "ENP-2026-001",
	dateOfNotarization: "November 1, 2026",
	enbEntryNo: "2026-11-0001",
	documentTitle: "Deed of Sale",
	mode: "ren" as const,
}

const text = (doc: NotarialLetterDocument) => JSON.stringify(doc.blocks)
const checked = (doc: NotarialLetterDocument) =>
	doc.blocks.filter(b => b.type === "check" && b.checked).map(b => (b as { text: string }).text)

describe("Inspection / Reproduction documents (RON-148)", () => {
	it("inspection request: Template A sections, exact citation, ENP block empty on the principal's copy", () => {
		const doc = buildInspectionRequestLetter({
			requester: { fullName: "Juan Dela Cruz" },
			nature: ["physical_inspection"],
			purposes: ["due_diligence"],
		})
		const t = text(doc)
		for (const heading of [
			"I. REQUESTING PARTY INFORMATION",
			"II. DETAILS OF THE ELECTRONIC NOTARIAL RECORD SOUGHT",
			"III. NATURE OF REQUEST",
			"IV. APPOINTMENT PREFERENCE",
			"V. PURPOSE AND LAWFUL BASIS",
			"VI. REQUEST AND UNDERTAKING",
			"VII. SUPPORTING DOCUMENTS",
			ENP_USE_ONLY_HEADING,
		]) {
			expect(t).toContain(heading)
		}
		expect(t).toContain("Rule VIII, Section 5 of A.M. No. 24-10-14-SC")
		expect(t).toContain("I/We, Juan Dela Cruz, respectfully request")
		expect(t).toContain("confirmation by Quanby Legal")
		// ENP-use-only block: nothing ticked on the principal's copy.
		const enpStart = doc.blocks.findIndex(
			b => b.type === "heading" && b.text === ENP_USE_ONLY_HEADING
		)
		expect(doc.blocks.slice(enpStart).some(b => b.type === "check" && b.checked)).toBe(false)
	})

	it("inspection request: ENP block is filled on the ENP's copy", () => {
		const doc = buildInspectionRequestLetter(
			{},
			{
				enpUseOnly: {
					referenceNo: "INS-1",
					identityVerification: "verified",
					requestAssessment: "approved",
				},
			}
		)
		expect(checked(doc)).toEqual(expect.arrayContaining(["Verified", "Approved"]))
		expect(text(doc)).toContain('{"label":"Request Reference Number","value":"INS-1"}')
	})

	it("reproduction request: THROUGH line printed, plural addressee, RA 10173 declaration", () => {
		const doc = buildReproductionRequestLetter({
			throughEmail: "through@example.com",
			requestTypes: ["enb_entry_copy"],
		})
		const t = text(doc)
		expect(t).toContain("ELECTRONIC NOTARIES PUBLIC")
		expect(t).toContain("QUANBY LEGAL – QUANBY SOLUTIONS, INC.")
		expect(t).toContain("Email: through@example.com")
		expect(t).toContain("Republic Act No. 10173")
		expect(t).toContain("Respectfully yours,")
		expect(checked(doc)).toEqual(["Copy of electronic notarial record / ENB entry"])
	})

	it("inspection Notice of Approval: schedule, conditions and the exact disclaimer", () => {
		const doc = buildInspectionApprovalNotice({
			dateLabel: "November 29, 2026",
			referenceNo: "INS-20261129-ABC123",
			to: { name: "Juan Dela Cruz", company: "", email: "juan@example.com" },
			details,
			approvedNature: ["virtual_inspection"],
			authorizedCopy: true,
			schedule: {
				method: "virtual",
				date: "Dec 2, 2026",
				time: "10:00 AM",
				venueOrMeeting: "ENF meeting",
				authorizedRepresentative: "",
			},
			additionalDocuments: "",
			signatory,
			approvedBy: "Atty. Ana Santos",
			dateOfApproval: "November 29, 2026",
		})
		const t = text(doc)
		expect(t).toContain("APPROVED")
		expect(t).toContain(
			"Approval does not automatically constitute certification of the authenticity, validity, or legal effect of the underlying document, nor a separate certification issued by the Supreme Court or OENA."
		)
		expect(t).toContain("5. Confirmation")
		expect(t).toContain("Notarial Seal")
		expect(t).toContain("Notarial Certificate")
		expect(checked(doc)).toEqual(
			expect.arrayContaining(["REN", "Virtual", "Reproduction or issuance of an authorized copy"])
		)
	})

	it("inspection Notice of Denial: reasons, decision DECLINED and the exact disclaimer", () => {
		const doc = buildInspectionDenialNotice({
			dateLabel: "x",
			referenceNo: "INS-1",
			to: { name: "Juan", email: "j@example.com" },
			details,
			reasons: ["overly_broad", "other"],
			reasonOther: "Duplicate request",
			explanation: "Please narrow the request.",
			reconsideration: "",
			signatory,
			dateOfDecision: "x",
		})
		const t = text(doc)
		expect(t).toContain("Decision")
		expect(t).toContain("DECLINED")
		expect(t).toContain(
			"This denial concerns the inspection/reproduction only and is not a finding that the notarization is invalid or the entry does not exist."
		)
		expect(checked(doc)).toEqual(["REN", "Request is overly broad", "Other: Duplicate request"])
	})

	it("reproduction Acknowledgment: 1 Qredit charge and the five advisories", () => {
		const doc = buildReproductionAcknowledgment({
			dateLabel: "x",
			referenceNo: "REP-1",
			to: { name: "Juan", email: "j@example.com", contact: "0917" },
			from: { enpName: "Atty. Ana Santos", commissionNo: "ENP-1" },
			dateOfRequest: "November 28, 2026",
			details: { ...details, documentType: "Deed", principals: "Juan" },
			dateOfAcceptance: "x",
		})
		const t = text(doc)
		expect(t).toContain(REPRODUCTION_QREDIT_PARAGRAPH)
		expect(t).toContain("Platform Processing Charge: 1 Qredit")
		const numbered = doc.blocks.filter(b => b.type === "numbered")
		expect((numbered[0] as { items: string[] }).items).toHaveLength(5)
		expect(t).toContain("IV. ACKNOWLEDGMENT OF LIMITATIONS")
	})

	it("reproduction Notice of Approval and Unable to Verify", () => {
		const approval = buildReproductionApprovalNotice({
			dateLabel: "x",
			referenceNo: "REP-1",
			to: { name: "Juan", email: "j@example.com" },
			verification: { ...details },
			approvedItems: ["notarial_record_copy"],
			releaseMode: "electronic",
			releaseOther: "",
			signatory,
		})
		expect(text(approval)).toContain("Verified against the available ENP records")
		expect(checked(approval)).toEqual([
			"REN",
			"Copy of the electronic notarial record",
			"Delivered electronically",
		])

		const unable = buildReproductionUnableToVerifyNotice({
			dateLabel: "x",
			referenceNo: "REP-1",
			to: { name: "Juan", email: "j@example.com" },
			details: { ...details, mode: "unknown" },
			reasons: ["no_matching_entry"],
			reasonOther: "",
			additionalInformation: "Send the ENB entry number.",
			signatory,
		})
		const t = text(unable)
		expect(t).toContain("UNABLE TO VERIFY")
		expect(t).toContain(
			"Inability to verify does not establish that the notarization did not occur or that the document is invalid."
		)
		expect(checked(unable)).toEqual(["Unknown", "No matching ENB entry was found"])
	})

	it("file names follow one pattern", () => {
		expect(notarialRecordDocumentFilename("inspection_approval", "INS-1")).toBe(
			"Notice-of-Approval-INS-1.pdf"
		)
		expect(notarialRecordDocumentFilename("inspection_denial", "INS-1")).toBe(
			"Notice-of-Denial-INS-1.pdf"
		)
		expect(notarialRecordDocumentFilename("reproduction_acknowledgment", "REP-1")).toBe(
			"Acknowledgment-REP-1.pdf"
		)
		expect(notarialRecordDocumentFilename("reproduction_unable_to_verify", "REP-1")).toBe(
			"Notice-of-Unable-to-Verify-REP-1.pdf"
		)
		expect(notarialRecordDocumentFilename("inspection_request", "INS-1")).toBe(
			"Inspection-Request-INS-1.pdf"
		)
		expect(notarialRecordDocumentFilename("reproduction_request", "REP 1/x")).toBe(
			"Reproduction-Request-REP-1-x.pdf"
		)
	})

	it("turns stray semibold template markup into bold text, never the literal tag", () => {
		const out = normalizeTemplateMarkup([
			{ type: "para", text: 'Before <text weight="semibold">Bold part</text> after' },
			{ type: "heading", text: '<text weight="semibold">Heading</text>' },
			{ type: "rows", rows: [{ label: "A", value: '<text weight="semibold">B</text>' }] },
		])
		expect(JSON.stringify(out)).not.toContain("<text")
		expect(out).toEqual([
			{ type: "para", text: "Before" },
			{ type: "para", text: "Bold part", bold: true },
			{ type: "para", text: "after" },
			{ type: "heading", text: "Heading" },
			{ type: "rows", rows: [{ label: "A", value: "B" }] },
		])
	})
})
