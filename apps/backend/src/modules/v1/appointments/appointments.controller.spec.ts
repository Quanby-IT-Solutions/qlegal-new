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

	it("gates REN video confirmed→in_session on schedule window, not IEN in-person", () => {
		const start = serviceSource.indexOf('} else if (status === "in_session") {')
		const end = serviceSource.indexOf('} else if (status === "ended") {', start)
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = serviceSource.slice(start, end)

		expect(method).toContain("sessionUsesVideoMeeting(row.sessionMode)")
		expect(method).toContain("computeCanStart({")
		expect(method).toContain("formatRenMeetingStartBlockedMessage({")
		expect(method).toContain("appointments.parentAppointmentId")
		const videoGuard = method.indexOf("sessionUsesVideoMeeting(row.sessionMode)")
		const canStartCall = method.indexOf("computeCanStart({")
		expect(canStartCall).toBeGreaterThan(videoGuard)
	})
})
