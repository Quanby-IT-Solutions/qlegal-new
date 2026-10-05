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

	it("serves open slots to guests and signed-in users with the optional session fallback", () => {
		expect(source).toContain("@AllowAnonymous()\n\t@Implement(v1.appointment.listEnpOpenSlots)")
		expect(source).toContain("async listEnpOpenSlots(@Req() req: Request)")
		expect(source).toContain(
			"this.service.listEnpOpenSlots(readOptionalQlegal(context, req), input)"
		)
		const method = serviceSource.slice(
			serviceSource.indexOf("async listEnpOpenSlots("),
			serviceSource.indexOf("private buildListEnpOpenSlotsResult(")
		)
		expect(method).toContain("await this.assertEnpListedForGuests(enpId)")
		expect(method).toContain("resolveDirectoryFirmAudience(null)")
	})

	it("keeps ENP availability management authenticated", () => {
		expect(source).toContain(
			"async getMyEnpAvailability(@Req() req: Request, @Session() session: UserSession)"
		)
		expect(source).toContain(
			"async updateMyEnpAvailability(@Req() req: Request, @Session() session: UserSession)"
		)
		expect(source).toContain(
			"const qlegal = readQlegal(context) ?? req?.qlegalSessionContext ?? null"
		)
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

	it("resolves appointment list and pending IEN with request session when oRPC qlegal is null", () => {
		expect(source).toContain("async list(@Req() req: Request, @Session() session: UserSession)")
		expect(source).toContain(
			"const qlegal = resolveQlegalContext(context, session, req)\n\t\t\treturn this.service.list(qlegal,"
		)
		expect(source).toContain(
			"async listPendingPrincipalIenQuicksign(@Req() req: Request, @Session() session: UserSession)"
		)
		expect(source).toContain(
			"resolveQlegalContext(context, session, req)\n\t\t\t\treturn this.service.listPendingPrincipalIenQuicksign(qlegal)"
		)
	})

	it("resolves lobby appointment reads with request session when oRPC qlegal is null", () => {
		expect(source).toContain("async get(@Req() req: Request, @Session() session: UserSession)")
		expect(source).toContain(
			"const qlegal = resolveQlegalContext(context, session, req)\n\t\t\treturn this.service.getOne(qlegal, input.id)"
		)
		expect(source).toContain(
			"async listAttachments(@Req() req: Request, @Session() session: UserSession)"
		)
		expect(source).toContain(
			"return this.service.listAttachments(qlegal, input.id)"
		)
		expect(source).toContain(
			"async listBookedDocumentTypes(@Req() req: Request, @Session() session: UserSession)"
		)
		expect(source).toContain(
			"return this.service.listBookedDocumentTypes(qlegal, input.id)"
		)
	})

	it("resolves appointment status updates with request session when oRPC qlegal is null", () => {
		expect(source).toContain(
			"async updateStatus(@Req() req: Request, @Session() session: UserSession)"
		)
		expect(source).toContain(
			"const qlegal = resolveQlegalContext(context, session, req)\n\t\t\treturn this.service.updateStatus("
		)
	})

	it("resolves live meeting document and recording actions with request session", () => {
		for (const signature of [
			"async listMeetingRecordings(@Req() req: Request, @Session() session: UserSession)",
			"async linkMeetingDocument(@Req() req: Request, @Session() session: UserSession)",
			"async createMeetingDocumentProject(@Req() req: Request, @Session() session: UserSession)",
			"async updateMeetingDocumentFee(@Req() req: Request, @Session() session: UserSession)",
			"async deleteMeetingDocument(@Req() req: Request, @Session() session: UserSession)",
			"async linkMeetingRecording(@Req() req: Request, @Session() session: UserSession)",
			"async deleteMeetingRecording(@Req() req: Request, @Session() session: UserSession)",
		]) {
			expect(source).toContain(signature)
		}
		const liveMeetingSlice = source.slice(
			source.indexOf("@Implement(v1.appointment.listMeetingRecordings)"),
			source.indexOf("@Implement(v1.appointment.getSigningScreenShareStatus)")
		)
		expect(liveMeetingSlice.match(/resolveQlegalContext\(context, session, req\)/g)).toHaveLength(7)
	})

	it("scopes appointment lists by firm exact workspace vs personal non-firm stamps", () => {
		const helpers = serviceSource.slice(
			serviceSource.indexOf("private firmSubOrgIdSubquery("),
			serviceSource.indexOf("private excludeDocumentReviewStagingAppointments(")
		)
		expect(helpers).toContain("personalAppointmentWorkspaceScope")
		expect(helpers).toContain('eq(subOrgs.kind, "firm")')
		expect(helpers).toContain("notInArray(appointments.workspaceSubOrgId")
		expect(helpers).toContain("isNull(appointments.workspaceSubOrgId)")
		const scopeFn = serviceSource.slice(
			serviceSource.indexOf("private appointmentsScopeWhere("),
			serviceSource.indexOf("private appointmentWorkspaceScope(")
		)
		expect(scopeFn).toContain('ctx.activeContext === "firm"')
		expect(scopeFn).toContain("eq(appointments.workspaceSubOrgId, ctx.activeSubOrgId)")
		expect(scopeFn).toContain("this.personalAppointmentWorkspaceScope()")
		// Firm branch uses exact match; personal uses non-firm scope helper
		expect(scopeFn).toMatch(
			/ctx\.activeContext === "firm" && ctx\.activeSubOrgId[\s\S]*eq\(appointments\.workspaceSubOrgId,\s*ctx\.activeSubOrgId\)/
		)
	})

	it("scopes appointment reads by active platform", () => {
		const helpers = serviceSource.slice(
			serviceSource.indexOf("private appointmentPlatformScope("),
			serviceSource.indexOf("private excludeDocumentReviewStagingAppointments(")
		)
		expect(helpers).toContain("eq(users.platformId, platformId)")
		expect(helpers).toContain("eq(subOrgs.platformId, platformId)")

		const scopeFn = serviceSource.slice(
			serviceSource.indexOf("private appointmentsScopeWhere("),
			serviceSource.indexOf("private appointmentWorkspaceScope(")
		)
		expect(scopeFn).toContain("const platformScope = this.appointmentPlatformScope(ctx)")
		expect(scopeFn).toContain("and(roleScope, platformScope")

		const accessFn = serviceSource.slice(
			serviceSource.indexOf("private async assertAppointmentParticipantAccess("),
			serviceSource.indexOf("private async assertAppointmentPlatformAccess(")
		)
		expect(accessFn).toContain("await this.assertAppointmentPlatformAccess(ctx, row)")
	})

	it("scopes pending principal IEN quicksign by appointment workspace", () => {
		const method = serviceSource.slice(
			serviceSource.indexOf("async listPendingPrincipalIenQuicksign("),
			serviceSource.indexOf("async listPendingPrincipalIenQuicksign(") + 2500
		)
		expect(method).toContain("this.appointmentWorkspaceScope(ctx)")
	})

	it("stamps reassignment replacement appointments with source workspace", () => {
		const method = serviceSource.slice(
			serviceSource.indexOf("async acceptEnpReassignment("),
			serviceSource.indexOf(
				"async denyEnpReassignment(",
				serviceSource.indexOf("async acceptEnpReassignment(")
			)
		)
		expect(method).toContain("workspaceSubOrgId: source.workspaceSubOrgId ?? null")
	})
})
