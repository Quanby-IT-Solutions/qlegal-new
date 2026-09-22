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

	it("lets a firm's client post an upload without naming a notary", () => {
		// `WN-223`. The refusal was the mobile wizard's dead end: its document step has no
		// notary picker, so a firm client could neither upload nor submit from the phone.
		expect(source).not.toContain("FIRM_OPEN_POOL_MESSAGE")
	})

	it("scopes the open pool by firm everywhere it is exposed", () => {
		const claim = source.slice(source.indexOf("async claim("), source.indexOf("async cancel("))
		expect(claim).toContain("enpMayTakeOpenUpload")

		const openAccess = source.slice(source.indexOf("private async assertAccessOrOpenPool"))
		expect(openAccess).toContain("enpMayTakeOpenUpload")

		// The listing is the one that was never filtered: a firm client's open request was
		// returned to every independent ENP, even though opening it was already refused.
		const list = source.slice(source.indexOf("async list("), source.indexOf("async getOne("))
		expect(list).toContain("filterOpenPoolByFirm")

		const notify = source.slice(source.indexOf("private async notifyCertifiedEnpsOfOpenUpload"))
		expect(notify).toContain("evaluateFirmPairing")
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
		expect(listFn).toContain("clientOwned")
		expect(listFn).toContain("ownedVisibility")
		// Firm client-owned: exact workspace. Assigned ENP rows stay visible regardless of client stamp.
		expect(listFn).toMatch(
			/ctx\.activeSubOrgId && ctx\.activeContext === "firm"\s*\?\s*and\(\s*eq\(documentReviewRequests\.clientUserId,\s*ctx\.userId\),\s*eq\(documentReviewRequests\.workspaceSubOrgId,\s*ctx\.activeSubOrgId\)\s*\)/
		)
		expect(listFn).toContain("const ownedVisibility = or(clientOwned")
		expect(listFn).toContain("isVisibleInPersonalWorkspace")
		expect(listFn).toContain('ctx.activeContext !== "firm"')
		// Marketplace open rows still allowed without personal workspace equality
		expect(listFn).toContain(
			'and(isNull(documentReviewRequests.enpUserId), eq(documentReviewRequests.status, "open"))'
		)
		expect(listFn).toContain('eq(subOrgs.kind, "firm")')
	})

	it("stamps quote staging appointments with the review workspace", () => {
		expect(source).toMatch(
			/insert\(appointments\)\s*\.values\(\{\s*clientUserId:\s*row\.clientUserId,\s*enpUserId,\s*workspaceSubOrgId:\s*row\.workspaceSubOrgId\s*\?\?\s*null/
		)
	})

	it("gates marketplace claim via firm pairing, not a blanket firm-membership refusal", () => {
		// `WN-223`: claim uses client↔ENP pairing (`enpMayTakeOpenUpload`) so a firm notary
		// can take that firm's open upload. The old blanket "Firm notaries cannot claim…"
		// refusal must stay gone.
		const claimFn = source.slice(source.indexOf("async claim("), source.indexOf("async cancel("))
		expect(claimFn).toContain("enpMayTakeOpenUpload")
		expect(claimFn).toContain("This upload is limited to the client's law firm")
		expect(claimFn).not.toContain("Firm notaries cannot claim marketplace uploads")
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
})
