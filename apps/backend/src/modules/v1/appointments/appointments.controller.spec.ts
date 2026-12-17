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

	it("serves ENP busy holds only to the signed-in ENP", () => {
		expect(source).toContain("@Implement(v1.appointment.listMyEnpBusyHolds)")
		expect(source).toContain(
			"async listMyEnpBusyHolds(@Req() req: Request, @Session() session: UserSession)"
		)
		expect(source).toContain(
			"this.service.listMyEnpBusyHolds(resolveQlegalContext(context, session, req), input)"
		)
		expect(serviceSource).toContain("async listMyEnpBusyHolds(")
		expect(serviceSource).toContain("loadBookedHoldsForOpenSlots(")
		expect(serviceSource).toContain("Only ENPs can view their busy holds")
	})

	it("serves busy holds for QR invite or signed-in directory booking", () => {
		expect(source).toContain("@Implement(v1.appointment.listEnpBusyHolds)")
		expect(source).toContain(
			"async listEnpBusyHolds(@Req() req: Request, @Session() session: UserSession)"
		)
		expect(source).toContain(
			"this.service.listEnpBusyHolds(resolveQlegalContext(context, session, req), input)"
		)
		expect(serviceSource).toContain("async listEnpBusyHolds(")
		expect(serviceSource).toContain("This ENP invite link is no longer valid")
		expect(serviceSource).toContain("clientJoinToken")
		expect(serviceSource).toContain("personalClientJoinToken")
		expect(serviceSource).toContain("assertSameFirmOrIndependent(ctx.userId, enpId")
		expect(serviceSource).toContain("buildBusyHoldsForDay(")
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

	it("lets firm/platform usage viewers read appointments linked from Qredit usage", () => {
		const method = serviceSource.slice(
			serviceSource.indexOf("private async assertAppointmentParticipantAccess("),
			serviceSource.indexOf(
				"private assertAppointmentAccess(",
				serviceSource.indexOf("private async assertAppointmentParticipantAccess(")
			)
		)
		expect(method).toContain("canViewAppointmentAsUsageOperator(ctx, row)")
		expect(serviceSource).toContain(
			'import { canViewAppointmentAsUsageOperator } from "./lib/appointment-operator-read-access"'
		)
		// Mutations stay participant-only — do not broaden assertAppointmentAccess.
		const mutationGate = serviceSource.slice(
			serviceSource.indexOf("private assertAppointmentAccess("),
			serviceSource.indexOf(
				"private async assertValidBookingInvite(",
				serviceSource.indexOf("private assertAppointmentAccess(")
			)
		)
		expect(mutationGate).not.toContain("canViewAppointmentAsUsageOperator")
		expect(mutationGate).toContain(
			"ctx.userId === row.enpUserId || ctx.userId === row.clientUserId"
		)
	})

	it("keeps consultation quote holds visible while hiding notarization checkout shells", () => {
		const exclude = serviceSource.slice(
			serviceSource.indexOf("private excludeDocumentReviewStagingAppointments("),
			serviceSource.indexOf("private excludeInPersonQuicksignAppointments(")
		)
		expect(exclude).toContain('ne(appointments.status, "quote_sent")')
		expect(exclude).toContain('eq(appointments.appointmentPurpose, "consultation")')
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
		expect(scopeFn).toContain("this.firmAppointmentWorkspaceScope(ctx.userId, ctx.activeSubOrgId)")
		expect(scopeFn).toContain("this.personalAppointmentWorkspaceScope()")
		expect(scopeFn).toContain("guestInviteeAppointmentExists")
		// Firm branch: exact workspace match, plus (T-014) the ENP's own pool jobs keyed on its firm.
		expect(scopeFn).toMatch(
			/ctx\.activeContext === "firm" && ctx\.activeSubOrgId[\s\S]*firmAppointmentWorkspaceScope/
		)
		expect(scopeFn).toContain("eq(appointments.workspaceSubOrgId, activeSubOrgId)")
		expect(scopeFn).toContain("eq(appointments.enpUserId, userId)")
		expect(scopeFn).toContain("eq(appointments.enpFirmSubOrgId, activeSubOrgId)")
	})

	it("lists appointments the viewer was invited to as a guest principal/witness in every workspace", () => {
		const scopeFn = serviceSource.slice(
			serviceSource.indexOf("private appointmentsScopeWhere("),
			serviceSource.indexOf("private appointmentWorkspaceScope(")
		)
		// Guest invites are ORed outside the workspace filter, so a firm-stamped booking still
		// shows in the invitee's personal Transactions list (and in another firm workspace).
		expect(scopeFn).toContain("or(and(roleScope, workspaceWhere), guestInviteScope)")
	})

	it("scopes pending principal IEN quicksign by appointment workspace", () => {
		const method = serviceSource.slice(
			serviceSource.indexOf("async listPendingPrincipalIenQuicksign("),
			serviceSource.indexOf("async listPendingPrincipalIenQuicksign(") + 2500
		)
		expect(method).toContain("this.appointmentWorkspaceScope(ctx)")
	})

	it("stores an externally paid fee on a ₱0 booking quote and still confirms without checkout", () => {
		const sendQuote = serviceSource.slice(
			serviceSource.indexOf("async sendBookingQuote("),
			serviceSource.indexOf("async selectBookingQuotePaymentChannel(")
		)
		expect(sendQuote).toContain("resolveQuoteExternalPaidFeePhp")
		expect(sendQuote).toContain("quoteExternalPaidFeePhp")
		expect(sendQuote).toContain('"waived"')
		expect(sendQuote).toContain("clientChoosesPayment")
		expect(sendQuote).toContain("if (!clientChoosesPayment)")
		expect(sendQuote).toContain("await this.issueQuoteEinvoice(appointmentId)")
		const selectChannel = serviceSource.slice(
			serviceSource.indexOf("async selectBookingQuotePaymentChannel("),
			serviceSource.indexOf("async acceptBookingQuote(")
		)
		expect(selectChannel).toContain("resolveClientSelectableQuoteChannels")
		expect(selectChannel).toContain("await this.issueQuoteEinvoice(appointmentId)")
		const acceptQuote = serviceSource.slice(
			serviceSource.indexOf("async acceptBookingQuote("),
			serviceSource.indexOf("private async emailSignerScheduleChange(")
		)
		expect(acceptQuote).toContain('quotePaymentChannel === "waived"')
		expect(acceptQuote).toContain('quotePaymentChannel === "billing_arrangement"')
		expect(acceptQuote).toContain("recordRetainerUsage")
		expect(acceptQuote).toContain("billingCompanyId")
		expect(acceptQuote).toContain("if (notarialFeePhp <= 0)")
		expect(acceptQuote).toContain('return this.finalizeBookingQuoteAcceptance(row, "waived")')
		expect(acceptQuote).toContain("Choose how you will pay this quote before accepting")
		expect(acceptQuote).toContain("findSucceededMeetingPaymentIntent")
		expect(acceptQuote).not.toContain("quoteCoveredByWalletCredit")
		// RON-188: CTC quote shells cannot be finalized via cash / billed / waived.
		expect(acceptQuote).toContain("findCtcReviewForQuoteAppointment")
		expect(acceptQuote).toContain("CTC_CASH_ACCEPT_BLOCKED_MESSAGE")
	})

	it("RON-187: confirmExternalQuotePayment is idempotent when the intent already succeeded", () => {
		const confirm = serviceSource.slice(
			serviceSource.indexOf("async confirmExternalQuotePayment("),
			serviceSource.indexOf("async recordExternalQuotePaymentProofReceived(")
		)
		expect(confirm).toContain("latestOpenIntent")
		expect(confirm).toContain("findSucceededMeetingPaymentIntent")
		expect(confirm).toContain("healOnlineBookingPaymentSideEffects")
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

	it("publishes hybrid IEN QuickSign appointments to the notarial book like pure IEN", () => {
		const method = serviceSource.slice(
			serviceSource.indexOf("async publishIenQuicksignAppointmentToNotarialBook("),
			serviceSource.indexOf("async repairCompletedIenQuicksignAppointmentsForEnp(")
		)
		expect(method).toContain("appointmentSupportsIenSigning(row)")
		expect(method).not.toContain('sessionMode !== "in_person"')
		const repair = serviceSource.slice(
			serviceSource.indexOf("async repairCompletedIenQuicksignAppointmentsForEnp("),
			serviceSource.indexOf("async repairCompletedIenQuicksignAppointmentsForEnp(") + 900
		)
		expect(repair).toContain('inArray(appointments.sessionMode, ["in_person", "hybrid"])')
	})
})
