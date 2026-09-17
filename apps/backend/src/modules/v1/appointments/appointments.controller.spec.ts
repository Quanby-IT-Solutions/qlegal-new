import { readFileSync } from "node:fs"
import path from "node:path"

describe("AppointmentsController source contract", () => {
	const source = readFileSync(path.join(__dirname, "appointments.controller.ts"), "utf8").replace(
		/\r\n/g,
		"\n"
	)
	const serviceSource = readFileSync(
		path.join(__dirname, "appointments.service.ts"),
		"utf8"
	).replace(/\r\n/g, "\n")

	it("scopes firm directory search from request session when oRPC qlegal is null", () => {
		expect(source).toContain("@AllowAnonymous()\n\t@Implement(v1.appointment.searchDirectory)")
		expect(source).toContain("async searchDirectory(@Req() req: Request)")
		expect(source).toContain(
			"this.service.searchDirectory(input, readOptionalQlegal(context, req))"
		)
		expect(source).toContain("return readQlegal(context) ?? req.qlegalSessionContext ?? null")
	})

	it("resolves firm booking invites with the same optional session fallback", () => {
		expect(source).toContain(
			"this.service.resolveBookingInvite(input.token, readOptionalQlegal(context, req))"
		)
	})

	it("blocks session document fee updates after session charges are paid", () => {
		const start = serviceSource.indexOf("async updateMeetingDocumentFee(")
		const end = serviceSource.indexOf("async deleteMeetingDocument(", start)
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = serviceSource.slice(start, end)

		expect(method).toContain("await this.assertMeetingDocumentFeesEditable(row)")
	})

	it("repoints an approved upload to the replacement appointment after reassignment", () => {
		const start = serviceSource.indexOf("async acceptEnpReassignment(")
		const end = serviceSource.indexOf("async denyEnpReassignment(", start)
		const method = serviceSource.slice(start, end)

		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		expect(method).toContain("documentReviewRequests.approvedAppointmentId")
		expect(method).toContain("approvedAppointmentId: replacement.id")
		expect(method).toContain("enpUserId: replacement.enpUserId")
		expect(method).toContain('"document-review:updated"')
	})
})
