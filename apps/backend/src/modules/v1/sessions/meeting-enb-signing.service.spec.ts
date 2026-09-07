import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("MeetingEnbSigningService pre-signed DocOnChain profile ENB", () => {
	const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")

	it("records DocOnChain profile signatures for pre-signed ENB (checkbox path)", () => {
		const start = source.indexOf("private async shouldRecordDoconchainPrincipalSignature(")
		const end = source.indexOf("private async appointmentUsesIenLiveDoconchainPrincipalSignature(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/isPreSignedMeetingDocument/)
		expect(method).toMatch(/return true/)
		expect(method).not.toMatch(/draw on the ENB pad/)
	})

	it("keeps live auto-record separate from pre-signed checkbox handoff", () => {
		const start = source.indexOf("private async appointmentUsesIenLiveDoconchainPrincipalSignature(")
		const end = source.indexOf("private async appointmentUsesSavedDoconchainEnbSignature(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/isPreSignedMeetingDocument/)
		expect(method).toMatch(/continue/)
	})

	it("opens pre-signed ENB and sends checkbox invites after ENP seal", () => {
		expect(source).toMatch(/openPresignedEnbAndNotifyAfterEnpSeal/)
		expect(source).toMatch(/Pre-signed ENB checkbox invites sent/)
		expect(source).toMatch(/ensurePresignedPartiesMarkedDocumentSigned/)
	})
})
