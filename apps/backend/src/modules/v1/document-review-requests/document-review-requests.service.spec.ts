import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("DocumentReviewRequestsService source contract", () => {
	const source = readFileSync(join(__dirname, "document-review-requests.service.ts"), "utf8")

	it("does not prune live REN appointment documents when no QuickSign project was bootstrapped", () => {
		const guardedByActiveProject = source.match(
			/if \(\s*activeQuicksignProjectId\s*\) \{\s*await pruneOrphanAppointmentDocumentLinks/g
		)
		const guardedByBootstrapProjectId = source.match(
			/if \(\s*projectId\s*\)\s*await pruneOrphanAppointmentDocumentLinks/g
		)
		const guardedPruneCalls =
			(guardedByActiveProject?.length ?? 0) + (guardedByBootstrapProjectId?.length ?? 0)
		expect(guardedPruneCalls).toBeGreaterThanOrEqual(2)
	})

	it("requires attestation templates before approving a review for QuickSign", () => {
		const approveForQuicksign = source.slice(source.indexOf("private async approveForQuicksign"))
		expect(approveForQuicksign).toContain("assertSelectedTemplatesReady")
		expect(approveForQuicksign.indexOf("assertSelectedTemplatesReady")).toBeLessThan(
			approveForQuicksign.indexOf("bootstrapQuicksignForReviewFile")
		)
	})

	it("repairs stale approved uploads to their accepted replacement appointment", () => {
		expect(source).toContain("relinkAcceptedReassignment")
		expect(source).toContain("appointmentReassignmentProposals.acceptedReplacementAppointmentId")
		expect(source).toContain("approvedAppointmentId: replacement.id")
	})

	it("scopes firm owned reviews exactly; personal owned skips viewer personal-id equality", () => {
		const listFn = source.slice(source.indexOf("async list("), source.indexOf("async getOne("))
		expect(listFn).toContain('ctx.activeContext === "firm"')
		expect(listFn).toContain("inFirmContext")
		expect(listFn).toContain("canBrowseOpenPool")
		expect(listFn).toContain("ownedVisibility")
		expect(listFn).toContain("clientOwned")
		expect(listFn).toContain("ownedWorkspaceFilter")
		// Firm owned: exact workspace via ownedWorkspaceFilter; personal owned: clientUserId only.
		expect(listFn).toMatch(
			/ctx\.activeSubOrgId && ctx\.activeContext === "firm"\s*\?\s*eq\(documentReviewRequests\.workspaceSubOrgId,\s*ctx\.activeSubOrgId\)/
		)
		expect(listFn).toMatch(
			/ownedWorkspaceFilter\s*\?\s*and\(eq\(documentReviewRequests\.clientUserId,\s*ctx\.userId\),\s*ownedWorkspaceFilter\)/
		)
		expect(listFn).toContain("isVisibleInPersonalWorkspace")
		expect(listFn).toContain('ctx.activeContext !== "firm"')
		// Marketplace open rows still allowed without personal workspace equality
		expect(listFn).toContain(
			'and(isNull(documentReviewRequests.enpUserId), eq(documentReviewRequests.status, "open"))'
		)
		expect(listFn).toContain("loadAlreadyApprovedReviewIds")
		expect(listFn).toContain('eq(subOrgs.kind, "firm")')
	})

	it("gates marketplace claim on active firm context, not mere firm membership", () => {
		const claimFn = source.slice(
			source.indexOf("async claim("),
			source.indexOf("private async sendMarketplaceOffer")
		)
		expect(claimFn).toContain(
			'if (ctx.activeContext === "firm" && (await firmSubOrgIdForEnpUser(ctx.userId)))'
		)
		expect(claimFn).toContain("enpAlreadyApprovedReview")
		expect(claimFn).toContain("isEnpApproveLimitEnabled")
		expect(claimFn).toContain("enpAtExclusiveUploadLimit")
		expect(claimFn).toContain("recordEnpApproval")
		expect(claimFn).not.toMatch(
			/if \(await firmSubOrgIdForEnpUser\(ctx\.userId\)\) \{\s*throw new ORPCError\("FORBIDDEN", \{\s*message: "Firm notaries cannot claim marketplace uploads"/
		)
	})

	it("stamps quote staging appointments with the review workspace", () => {
		expect(source).toMatch(
			/insert\(appointments\)\s*\.values\(\{\s*clientUserId:\s*row\.clientUserId,\s*enpUserId,\s*workspaceSubOrgId:\s*row\.workspaceSubOrgId\s*\?\?\s*null/
		)
	})

	it("releases disagreed uploads back to the open pool instead of terminal decline/reject", () => {
		expect(source).toContain("releaseUploadToOpenPool")
		expect(source).toContain("Approve this upload first, then send a quote")
		const declineFn = source.slice(
			source.indexOf("async declineQuote("),
			source.indexOf("async advanceQuicksign(")
		)
		expect(declineFn).toContain("releaseUploadToOpenPool")
		expect(declineFn).not.toMatch(/\.set\(\{[^}]*status: "declined"/)
		const rejectFn = source.slice(source.indexOf("async reject("), source.indexOf("async cancel("))
		expect(rejectFn).toContain("releaseUploadToOpenPool")
		expect(rejectFn).not.toContain('status: "rejected"')
	})

	it("closes ENP-initiated uploads instead of releasing them to the open pool", () => {
		const declineFn = source.slice(
			source.indexOf("async declineQuote("),
			source.indexOf("async advanceQuicksign(")
		)
		const rejectFn = source.slice(source.indexOf("async reject("), source.indexOf("async cancel("))
		const cancelFn = source.slice(source.indexOf("async cancel("), source.indexOf("async replaceFile("))
		for (const fn of [declineFn, rejectFn, cancelFn]) {
			expect(fn.indexOf('row.initiatedBy === "enp"')).toBeGreaterThan(-1)
			expect(fn.indexOf("closeEnpInitiatedReview")).toBeLessThan(
				fn.indexOf("releaseUploadToOpenPool")
			)
		}
	})

	it("applies marketplace offers with ENP personal workspace, not the client's activeSubOrgId", () => {
		const applyFn = source.slice(
			source.indexOf("private async applyMarketplaceOfferForAccept"),
			source.indexOf("async selectOffer(")
		)
		expect(applyFn).toContain("buildEnpSessionContext(offer.enpUserId)")
		expect(applyFn).not.toMatch(/const enpCtx:\s*QlegalSessionContext\s*=\s*\{\s*\.\.\.clientCtx/)
		expect(applyFn).toContain(
			"This notary no longer has enough Qredits for this session. Choose another offer or try again later."
		)
		expect(applyFn).toContain("before approving this upload")
	})

	/** The meeting place is part of an in-person quote, and the notary gets it back next time. */
	it("requires and remembers the meeting address on an in-person notarization quote", () => {
		const sendQuote = source.slice(
			source.indexOf("async sendQuote("),
			source.indexOf("async acceptQuote(")
		)

		expect(sendQuote).toContain('row.sessionMode === "in_person" && !meetingAddress')
		expect(sendQuote).toContain("Add the meeting address for this in-person session")
		expect(sendQuote).toContain("quoteMeetingAddress: meetingAddress || null")
		expect(sendQuote).toContain("rememberEnpMeetingAddress(")
		expect(source).toContain("location: row.quoteMeetingAddress ?? null")
	})

	it("aligns hybrid quote slots to participants and resets the client confirmation on send", () => {
		const sendQuote = source.slice(
			source.indexOf("async sendQuote("),
			source.indexOf("async ensureQuoteAppointment(")
		)
		expect(sendQuote).toContain("if (row.hybridSetupLockedAt)")
		expect(sendQuote).toContain("alignSlotsWithParticipants(slots, row.hybridParticipants, quoteFallbackSchedule)")
		expect(sendQuote).toContain("})(), lineSigningMode)")
		expect(sendQuote).toContain("hybridSetupConfirmedAt: null")
	})

	it("requires hybrid setup confirmation before paying or accepting a sent quote", () => {
		const ensure = source.slice(
			source.indexOf("async ensureQuoteAppointment("),
			source.indexOf("private checkHybridSetupConfirmed(")
		)
		expect(ensure).toContain("this.checkHybridSetupConfirmed(row, input.confirmHybridSetup)")
		expect(ensure.indexOf("checkHybridSetupConfirmed")).toBeLessThan(
			ensure.indexOf("ensureQuoteAppointmentForRow(")
		)

		const accept = source.slice(source.indexOf("async acceptQuote("))
		const gate = accept.indexOf("this.checkHybridSetupConfirmed(initialRow, input.confirmHybridSetup)")
		expect(gate).toBeGreaterThan(-1)
		expect(gate).toBeLessThan(accept.indexOf("applyMarketplaceOfferForAccept("))
		expect(accept).toContain('initialRow.status === "approved"')
		expect(accept.indexOf("stampHybridSetupConfirmed(row.id)")).toBeGreaterThan(
			accept.indexOf("Only review requests with a sent quote can be accepted")
		)
		expect(source).toContain("if (row.hybridSetupLockedAt) return false")
	})
})
