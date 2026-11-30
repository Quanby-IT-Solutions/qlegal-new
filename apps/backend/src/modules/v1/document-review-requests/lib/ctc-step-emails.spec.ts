import { ctcStepEmailDocument, ctcStepEmails, type CtcStepContext } from "./ctc-step-emails"

const ctx: CtcStepContext = {
	reviewId: "rev-1",
	referenceNo: "CTC-20261129-ABCDEF",
	documentTitle: "Deed of Sale",
	principalName: "Juan Dela Cruz",
	principalEmail: "juan@example.com",
	enpEmail: "enp@example.com",
	feePhp: 500,
	appUrl: "https://app.example.test/",
}

const docText = (template: Parameters<typeof ctcStepEmailDocument>[0], vars: Record<string, string>) => {
	const { doc, intro } = ctcStepEmailDocument(template, vars)
	return [doc.subject, intro, JSON.stringify(doc.blocks)].join("\n")
}

describe("CTC step emails (RON-153)", () => {
	it("on submit emails the originating ENP and the principal only", () => {
		const emails = ctcStepEmails("submitted", ctx)
		expect(emails.map(e => [e.to, e.template])).toEqual([
			["enp@example.com", "ctc_request_received_enp"],
			["juan@example.com", "ctc_request_received_principal"],
		])
		expect(emails[0]!.vars.reviewUrl).toBe("https://app.example.test/upload-document/rev-1")
	})

	it("on quote sent emails only the principal, with CTC (not booking) wording", () => {
		const emails = ctcStepEmails("quote_sent", ctx)
		expect(emails.map(e => [e.to, e.template])).toEqual([["juan@example.com", "ctc_quote_sent"]])
		const text = docText("ctc_quote_sent", emails[0]!.vars)
		expect(text).toContain("Certified True Copy")
		expect(text).toContain("PHP 500")
		expect(text.toLowerCase()).not.toMatch(/session|booking|appointment/)
	})

	it("on paid / ready emails only the ENP", () => {
		const emails = ctcStepEmails("paid_ready", ctx)
		expect(emails.map(e => [e.to, e.template])).toEqual([["enp@example.com", "ctc_paid_ready_enp"]])
		expect(ctcStepEmailDocument("ctc_paid_ready_enp", emails[0]!.vars).doc.subject).toContain(
			"CTC-20261129-ABCDEF"
		)
	})

	it("skips a recipient with no email", () => {
		expect(ctcStepEmails("submitted", { ...ctx, enpEmail: null })).toHaveLength(1)
		expect(ctcStepEmails("paid_ready", { ...ctx, enpEmail: "  " })).toHaveLength(0)
	})

	it("every step template carries the reference number and document", () => {
		for (const template of [
			"ctc_request_received_enp",
			"ctc_request_received_principal",
			"ctc_quote_sent",
			"ctc_paid_ready_enp",
		] as const) {
			const text = docText(template, { referenceNo: "CTC-1", documentTitle: "Doc", principalName: "P" })
			expect(text).toContain("CTC-1")
			expect(text).toContain("Doc")
		}
	})
})
