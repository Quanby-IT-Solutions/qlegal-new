import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * linkMeetingDocument has no DB-backed spec in this module, so pin the wiring that makes
 * PAL-76 safe: the client branch must use the client ownership check and must not be able
 * to set a fee or reach DocOnChain provisioning.
 */
describe("linkMeetingDocument client branch wiring", () => {
	const source = readFileSync(
		path.join(__dirname, "..", "appointments.service.ts"),
		"utf8"
	).replace(/\r\n/g, "\n")
	const start = source.indexOf("async linkMeetingDocument(")
	const method = source.slice(start, source.indexOf("Resolve the ENP's sub-org id", start))

	it("authorizes through the actor resolver before any file work", () => {
		const resolver = method.indexOf("resolveMeetingDocumentLinkActor(row, ctx.userId)")
		expect(resolver).toBeGreaterThan(-1)
		expect(method.indexOf("assertClientMeetingDocumentFile")).toBeGreaterThan(resolver)
	})

	it("checks the client owns the file, and the ENP path keeps the ENP check", () => {
		expect(method).toContain('if (actor === "client") {')
		expect(method).toContain(
			"await this.assertClientMeetingDocumentFile(ctx.userId, input.fileObjectId)"
		)
		expect(method).toContain(
			"await this.assertEnpMeetingDocumentFile(ctx.userId, input.fileObjectId)"
		)
	})

	it("never lets a client set a fee", () => {
		expect(method).toContain('const feePhp = actor === "client" ? 0 : Math.floor(input.feePhp)')
	})

	it("scopes the file ownership query to the client and the appointment attachment purpose", () => {
		const fn = source.slice(
			source.indexOf("private async assertClientMeetingDocumentFile("),
			source.indexOf("private async hasBookingAttachments(")
		)
		expect(fn).toContain("eq(fileObjects.ownerUserId, clientUserId)")
		expect(fn).toContain('eq(fileObjects.purpose, "appointment_attachment")')
		expect(fn).toContain("isNull(fileObjects.deletedAt)")
	})
})
