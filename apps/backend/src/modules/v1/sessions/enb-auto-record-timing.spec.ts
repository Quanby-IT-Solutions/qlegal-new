import { readFileSync } from "node:fs"
import path from "node:path"

/** DocOnChain ENB records the signature and acknowledgment already captured by the signing flow. */
describe("notarial book auto-record", () => {
	const service = readFileSync(path.join(__dirname, "meeting-enb-signing.service.ts"), "utf8")

	const auto = service.slice(
		service.indexOf("async autoRecordDoconchainEnbSignaturesIfDocumentComplete"),
		service.indexOf("private async signPendingForUser")
	)

	it("auto-records while the parties are still in the session", () => {
		expect(auto).not.toContain('if (apt.status === "in_session") {')
		for (const filling of [
			"resolveEsignPrincipalSignatureDataUrl",
			"resolveEnbAcknowledgmentFromPreSignAttestation",
			'status: "signed"',
		]) {
			expect(auto).toContain(filling)
		}
	})

	it("creates entries before recording them", () => {
		const create = auto.indexOf("await this.createSignatureRequests(apt.id, apt.clientUserId)")
		const record = auto.indexOf("resolveEsignPrincipalSignatureDataUrl", create)
		expect(create).toBeGreaterThan(-1)
		expect(record).toBeGreaterThan(create)
	})

	it("also remains a backstop once the meeting is over", () => {
		expect(auto).not.toContain('if (apt.status !== "in_session") return')
		expect(auto).toContain('status: "signed"')
	})
})
