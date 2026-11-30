import { renderNotarialRecordEmail } from "@/services/email/notarial-record-notice-templates"

import { notarialRecordStepEmails } from "./notarial-record-step-emails"

describe("returned request and no-show emails (RON-159)", () => {
	const ctx = {
		requestId: "r1",
		referenceNo: "REP-1",
		documentTitle: "Deed of Sale",
		principalName: "Ana Cruz",
		principalEmail: "ana@example.com",
		enpEmail: "enp@example.com",
		appUrl: "https://app.example",
	}

	it("emails only the principal when a reproduction is returned, with the reason", () => {
		const messages = notarialRecordStepEmails("reproduction_returned", {
			...ctx,
			kind: "reproduction",
			missing: "The ENB entry number does not match",
		})
		expect(messages.map(m => [m.to, m.template, m.attachment])).toEqual([
			["ana@example.com", "notarial_reproduction_returned", null],
		])
		const email = renderNotarialRecordEmail(messages[0]!.template, messages[0]!.vars)
		expect(email.subject).toContain("Your reproduction request was returned")
		expect(email.text).toContain("The ENB entry number does not match")
		expect(email.html ?? "").toContain("The ENB entry number does not match")
	})

	it("emails only the principal on a no-show, with the note when there is one", () => {
		const messages = notarialRecordStepEmails("inspection_no_show", {
			...ctx,
			kind: "inspection",
			referenceNo: "INS-1",
			missing: "Waited 30 minutes",
		})
		expect(messages.map(m => [m.to, m.template])).toEqual([
			["ana@example.com", "notarial_inspection_no_show"],
		])
		const email = renderNotarialRecordEmail(messages[0]!.template, messages[0]!.vars)
		expect(email.subject).toContain("Inspection marked as no-show")
		expect(email.text).toContain("new inspection request")
		expect(email.text).toContain("Waited 30 minutes")
	})

	it("skips the email when the principal has no address", () => {
		expect(
			notarialRecordStepEmails("inspection_no_show", {
				...ctx,
				kind: "inspection",
				principalEmail: null,
			})
		).toEqual([])
	})
})