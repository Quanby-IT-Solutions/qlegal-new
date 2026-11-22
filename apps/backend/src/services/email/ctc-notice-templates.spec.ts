import { renderTransactionalEmail } from "./transactional-templates"

jest.mock("@/config/env.config", () => ({
	publicAppUrl: () => "http://localhost:3001",
	privacyPolicyUrl: () => "http://localhost:3001/privacy",
	termsUrl: () => "http://localhost:3001/terms",
}))

const baseVars = {
	noticeDate: "November 22, 2026",
	referenceNo: "CTC-AB12CD34",
	requesterName: "Juan Dela Cruz",
	company: "",
	requesterEmail: "juan@example.com",
	enpName: "Atty. Maria Santos",
	commissionNo: "ENP-2026-001",
	enpContact: "maria@example.com",
	documentTitle: "Memorandum_of_Agreement.pdf",
	decisionDate: "November 22, 2026",
	reviewUrl: "https://app.example.com/upload-document/review-1",
}

describe("Certified True Copy notices (RON-125)", () => {
	it("renders the Notice of Approval with request details and no placeholders", () => {
		const email = renderTransactionalEmail("ctc_request_approved", baseVars)

		expect(email.subject).toBe("Notice of Approval — Certified True Copy request")
		expect(email.text).toContain("NOTICE OF APPROVAL")
		expect(email.text).toContain(
			"Request for Certified True Copy of Entry in the Electronic Notarial Book (ENB)"
		)
		expect(email.text).toContain("has been APPROVED")
		expect(email.text).toContain("Commission Number: ENP-2026-001")
		expect(email.text).toContain("Document Title/Type: Memorandum_of_Agreement.pdf")
		expect(email.text).toContain("Approved by: Atty. Maria Santos")
		expect(email.text).toContain("Office of the Electronic Notary Administrator (OENA)")
		expect(email.html).toContain("https://app.example.com/upload-document/review-1")
		// Inspection-only sections are dropped for CTC.
		expect(email.text).not.toContain("Inspection Schedule")
		expect(email.text).not.toMatch(/\[[A-Z][^\]]*\]/)
		// Empty values are omitted, not printed as blank rows.
		expect(email.text).not.toContain("Company/Organization")
		expect(email.text).not.toContain("ENB Entry Number")
	})

	it("renders the Notice of Denial with reasons, explanation and the no-refund note", () => {
		const email = renderTransactionalEmail("ctc_request_denied", {
			...baseVars,
			denialReasons:
				"Required supporting documents have not been submitted\nOther: Unreadable scan",
			explanation: "The uploaded copy is not legible.",
		})

		expect(email.subject).toBe("Notice of Denial — Certified True Copy request")
		expect(email.text).toContain("NOTICE OF DENIAL")
		expect(email.text).toContain("has been DECLINED")
		expect(email.text).toContain("- Required supporting documents have not been submitted")
		expect(email.text).toContain("- Other: Unreadable scan")
		expect(email.text).toContain("The uploaded copy is not legible.")
		expect(email.text).toContain("The fee paid for this request is non-refundable.")
		expect(email.text).toContain("Decision: DECLINED")
		expect(email.text).not.toMatch(/\[[A-Z][^\]]*\]/)
	})

	it("escapes HTML in client-supplied values", () => {
		const email = renderTransactionalEmail("ctc_request_denied", {
			...baseVars,
			denialReasons: "Other: <script>x</script>",
			explanation: "<b>no</b>",
		})
		expect(email.html).not.toContain("<script>")
		expect(email.html).toContain("&lt;script&gt;")
	})
})
