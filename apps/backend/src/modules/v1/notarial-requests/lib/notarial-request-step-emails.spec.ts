import {
	DEFAULT_NOTARIAL_REQUEST_QUANBY_EMAILS,
	isNotarialRequestEmailTemplate,
	notarialRequestStepEmails,
	parseQuanbyRecipients,
} from "./notarial-request-step-emails"

const ctx = {
	requestId: "req-1",
	referenceNo: "CTC-20261207-ABCDEF",
	requesterName: "Juan Dela Cruz",
	enpName: "Atty. Maria Santos",
	entryNumber: "2026-0042",
	clientEmail: "juan@example.com",
	enpEmail: "maria@example.com",
	quanbyEmails: ["chrisma@quanbyit.com", "accounting@quanbyit.com"],
	appUrl: "https://app.example.com/",
}

describe("notarial request step emails", () => {
	it("tells the ENP, the client and Quanby on submit, with the signed letter", () => {
		const messages = notarialRequestStepEmails("submitted", ctx)
		expect(messages.map(m => m.to)).toEqual([
			"maria@example.com",
			"juan@example.com",
			"chrisma@quanbyit.com",
			"accounting@quanbyit.com",
		])
		expect(messages.every(m => m.attachment === "request_letter")).toBe(true)
		expect(messages[0]!.vars.link).toBe("https://app.example.com/notarial-request/req-1")
		expect(messages[2]!.vars.link).toBe(
			"https://app.example.com/admin/notarial-requests?request=req-1"
		)
		expect(messages.every(m => isNotarialRequestEmailTemplate(m.template))).toBe(true)
	})

	it("sends the acknowledgment to the client when the ENP agrees", () => {
		const messages = notarialRequestStepEmails("enp_agreed", ctx)
		const client = messages.find(m => m.to === "juan@example.com")
		expect(client?.attachment).toBe("acknowledgment")
	})

	it("does not email the client when the ENP disagrees (the super admin decides)", () => {
		const messages = notarialRequestStepEmails("enp_disagreed", ctx)
		expect(messages.some(m => m.to === "juan@example.com")).toBe(false)
		expect(messages.length).toBe(2)
	})

	it("attaches the approval and denial notices to the client's final email", () => {
		expect(
			notarialRequestStepEmails("approved", ctx).find(m => m.to === "juan@example.com")?.attachment
		).toBe("approval")
		expect(
			notarialRequestStepEmails("declined", ctx).find(m => m.to === "juan@example.com")?.attachment
		).toBe("denial")
	})

	it("skips missing addresses", () => {
		expect(notarialRequestStepEmails("submitted", { ...ctx, enpEmail: null }).length).toBe(3)
	})

	it("reads the Quanby mailboxes from config, with the CEO and accounting as fallback", () => {
		expect(parseQuanbyRecipients(" a@x.com; B@x.com ,bad ")).toEqual(["a@x.com", "b@x.com"])
		expect(parseQuanbyRecipients(undefined)).toEqual([...DEFAULT_NOTARIAL_REQUEST_QUANBY_EMAILS])
	})
})
