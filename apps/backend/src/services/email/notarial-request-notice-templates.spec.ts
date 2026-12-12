import { renderNotarialRequestEmail } from "./notarial-request-notice-templates"

const vars = {
	referenceNo: "CTC-20261207-ABCDEF",
	requesterName: "Juan Dela Cruz",
	enpName: "Atty. Maria Santos",
	entryNumber: "2026-0042",
	note: "",
	link: "https://app.example.com/notarial-request/req-1",
}

const body = (mail: { text: string; html?: string }) => `${mail.text}\n${mail.html ?? ""}`

describe("notarial request notice emails", () => {
	it("tells the client the ENP-set fee, with no fixed amount or Qredit rate", () => {
		const mail = renderNotarialRequestEmail("notarial_ctc_enp_agreed_client", {
			...vars,
			fee: "PHP 750.00",
		})
		expect(body(mail)).toContain("PHP 750.00")
		expect(body(mail)).not.toMatch(/550|1 Qredit|Qredit =/)
	})

	it("still reads well when the fee is not known", () => {
		const mail = renderNotarialRequestEmail("notarial_ctc_enp_agreed_client", vars)
		expect(body(mail)).toContain("processing fee set by the ENP")
		expect(body(mail)).not.toContain("{feeClause}")
	})

	it("announces a changed fee to the client and to Quanby", () => {
		for (const template of [
			"notarial_ctc_fee_updated_client",
			"notarial_ctc_fee_updated_quanby",
		] as const) {
			const mail = renderNotarialRequestEmail(template, { ...vars, fee: "PHP 900.00" })
			expect(body(mail)).toContain("PHP 900.00")
			expect(body(mail)).not.toContain("{feeClause}")
		}
	})
})
