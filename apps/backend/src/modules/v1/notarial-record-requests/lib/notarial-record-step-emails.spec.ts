import { renderTransactionalEmail } from "@/services/email/transactional-templates"

import {
	NOTARIAL_RECORD_EMAIL_ATTACHMENT,
	NOTARIAL_RECORD_EMAIL_TEMPLATES,
	notarialRecordAttachmentFilename,
	notarialRecordStepEmails,
	type NotarialRecordStep,
	type NotarialRecordStepContext,
} from "./notarial-record-step-emails"

jest.mock("@/config/env.config", () => ({
	publicAppUrl: () => "http://localhost:3001",
	privacyPolicyUrl: () => "http://localhost:3001/privacy",
	termsUrl: () => "http://localhost:3001/terms",
}))

const ctx: NotarialRecordStepContext = {
	kind: "inspection",
	requestId: "req-1",
	referenceNo: "INS-20261129-ABC123",
	documentTitle: "Deed of Sale",
	principalName: "Juan Dela Cruz",
	principalEmail: "juan@example.com",
	enpEmail: "enp@example.com",
	appUrl: "https://app.example.com/",
}

describe("Inspection / Reproduction step emails (RON-148)", () => {
	it("submission emails the principal and the originating ENP only, with the signed request", () => {
		const inspection = notarialRecordStepEmails("submitted", ctx)
		expect(inspection.map(e => [e.to, e.template, e.attachment])).toEqual([
			["juan@example.com", "notarial_inspection_received_principal", "inspection_request"],
			["enp@example.com", "notarial_inspection_received_enp", "inspection_request"],
		])
		const reproduction = notarialRecordStepEmails("submitted", { ...ctx, kind: "reproduction" })
		expect(reproduction.map(e => e.attachment)).toEqual([
			"reproduction_request",
			"reproduction_request",
		])
		expect(inspection[0]!.vars.reviewUrl).toBe("https://app.example.com/notarized/requests/req-1")
	})

	it.each<[NotarialRecordStep, string, string | null]>([
		["pending_requirements", "juan@example.com", null],
		["inspection_approved", "juan@example.com", "Notice-of-Approval-INS-20261129-ABC123.pdf"],
		["inspection_rescheduled", "juan@example.com", "Notice-of-Approval-INS-20261129-ABC123.pdf"],
		["inspection_declined", "juan@example.com", "Notice-of-Denial-INS-20261129-ABC123.pdf"],
		["attendance_confirmed", "enp@example.com", null],
		["inspection_completed", "juan@example.com", null],
		["reproduction_accepted", "juan@example.com", "Acknowledgment-INS-20261129-ABC123.pdf"],
		["fee_quote_sent", "juan@example.com", null],
		["payment_confirmed", "juan@example.com", null],
		["reproduction_approved", "juan@example.com", "Notice-of-Approval-INS-20261129-ABC123.pdf"],
		[
			"reproduction_unable_to_verify",
			"juan@example.com",
			"Notice-of-Unable-to-Verify-INS-20261129-ABC123.pdf",
		],
		["reproduction_released", "juan@example.com", null],
	])("%s goes to %s with attachment %s", (step, to, filename) => {
		const emails = notarialRecordStepEmails(step, ctx)
		expect(emails).toHaveLength(1)
		expect(emails[0]!.to).toBe(to)
		expect(notarialRecordAttachmentFilename(emails[0]!.template, ctx.referenceNo)).toBe(filename)
	})

	it("skips a recipient without an email", () => {
		expect(notarialRecordStepEmails("submitted", { ...ctx, enpEmail: null })).toHaveLength(1)
	})

	it.each([...NOTARIAL_RECORD_EMAIL_TEMPLATES])("%s renders on the branded shell", template => {
		const doc = {
			title: "NOTICE",
			subject: "Notice subject",
			blocks: [{ type: "para", text: "Body line" }],
		}
		const withDoc = NOTARIAL_RECORD_EMAIL_ATTACHMENT[template] !== null
		const email = renderTransactionalEmail(template, {
			referenceNo: ctx.referenceNo,
			documentTitle: ctx.documentTitle,
			principalName: ctx.principalName,
			reviewUrl: "https://app.example.com/notarized/requests/req-1",
			missing: "Valid ID",
			...(withDoc ? { document: JSON.stringify(doc) } : {}),
		})
		expect(email.subject.length).toBeGreaterThan(0)
		expect(email.html).toContain("https://app.example.com/notarized/requests/req-1")
		expect(email.text).not.toContain("<text")
		if (withDoc) expect(email.text).toContain("Body line")
		if (template === "notarial_inspection_pending_requirements")
			expect(email.text).toContain("Valid ID")
	})
})
