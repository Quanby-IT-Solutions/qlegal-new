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

	it("gates marketplace claim on the firm pairing, not on context or mere membership", () => {
		const claimFn = source.slice(
			source.indexOf("async claim("),
			source.indexOf("private async sendMarketplaceOffer")
		)
		// `WN-223` replaced the active-firm-context gate with a pairing: a firm's notary may
		// take that firm's client, an independent notary an independent client, neither may
		// cross. The context a notary happens to be browsing in does not decide this.
		expect(claimFn).toContain("enpMayTakeOpenUpload")
		expect(claimFn).not.toContain('ctx.activeContext === "firm"')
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
		expect(declineFn).not.toContain('status: "declined"')
		const rejectFn = source.slice(source.indexOf("async reject("), source.indexOf("async cancel("))
		expect(rejectFn).toContain("releaseUploadToOpenPool")
		expect(rejectFn).not.toContain('status: "rejected"')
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

	it("bootstraps client profiles under the current platform when ENPs upload as principals", () => {
		const createFn = source.slice(source.indexOf("async create("), source.indexOf("async createOnBehalfOfClient("))

		expect(createFn).toContain('const platformId = ctx.platformId ?? "qlegal"')
		expect(createFn).toContain("eq(clientProfiles.platformId, platformId)")
		expect(createFn).toContain("platformId,")
		expect(createFn).toContain('assertProfileKycVerified(ctx.userId, "enp", "booking", platformId)')
		expect(createFn).toContain("assertGovernmentIdAllowsNotarialActs(ctx.userId, platformId)")
	})

	it("stamps new review requests with the active platform", () => {
		const createFn = source.slice(source.indexOf("async create("), source.indexOf("async createOnBehalfOfClient("))
		const createOnBehalfFn = source.slice(
			source.indexOf("async createOnBehalfOfClient("),
			source.indexOf("async claim(")
		)

		// CON-22: the row is inserted through the slot guard, which receives these values.
		expect(createFn).toMatch(/this\.insertHoldingProposedSlots\([\s\S]*platformId,/)
		expect(createOnBehalfFn).toMatch(/this\.insertHoldingProposedSlots\([\s\S]*platformId,/)
	})

	it("CON22-T12 inserts every new request through the slot guard, which locks the lawyer before it checks", () => {
		const createFn = source.slice(source.indexOf("async create("), source.indexOf("async createOnBehalfOfClient("))
		const createOnBehalfFn = source.slice(
			source.indexOf("async createOnBehalfOfClient("),
			source.indexOf("async claim(")
		)
		for (const fn of [createFn, createOnBehalfFn]) {
			expect(fn).toContain("this.insertHoldingProposedSlots(")
			expect(fn).not.toMatch(/await db\s*\.insert\(documentReviewRequests\)/)
		}

		const guard = source.slice(source.indexOf("private async insertHoldingProposedSlots("))
		const lock = guard.indexOf("pg_advisory_xact_lock")
		const check = guard.indexOf("findProposedSlotClash(")
		const insert = guard.indexOf("tx.insert(documentReviewRequests)")
		expect(lock).toBeGreaterThan(-1)
		expect(check).toBeGreaterThan(lock)
		expect(insert).toBeGreaterThan(check)
		expect(guard.slice(0, insert)).toContain('new ORPCError("CONFLICT"')
	})

	it("CONDEV18-T01 answers a replayed create with the original, before any work and before the slot guard", () => {
		const createFn = source.slice(source.indexOf("async create("), source.indexOf("async createOnBehalfOfClient("))
		const replay = createFn.indexOf("findReplayedRequest(db, ctx.userId, idempotencyKey)")
		expect(replay).toBeGreaterThan(-1)
		// Before the KYC checks, the uploads, and the insert through the slot guard.
		expect(replay).toBeLessThan(createFn.indexOf("assertProfileKycVerified("))
		expect(replay).toBeLessThan(createFn.indexOf("this.insertHoldingProposedSlots("))
		// The key is stored with the row, and a replay that lost the race returns before the
		// files and the notifications are written a second time.
		expect(createFn).toMatch(/clientUserId: ctx\.userId,\s*idempotencyKey,/)
		const replayedReturn = createFn.indexOf("if (replayed) {")
		expect(replayedReturn).toBeGreaterThan(-1)
		expect(replayedReturn).toBeLessThan(createFn.indexOf("documentReviewRequestFiles"))
		expect(replayedReturn).toBeLessThan(createFn.indexOf('"document-review:pending"'))
	})

	it("CONDEV18-T02 checks for a replay under the lawyer's lock, before the clash check, and turns a key conflict into the original", () => {
		const guard = source.slice(source.indexOf("private async insertHoldingProposedSlots("))
		const lock = guard.indexOf("pg_advisory_xact_lock")
		const replay = guard.indexOf("findReplayedRequest(tx, values.clientUserId, key)")
		const check = guard.indexOf("findProposedSlotClash(")
		expect(replay).toBeGreaterThan(lock)
		expect(check).toBeGreaterThan(replay)
		const recover = guard.indexOf("isIdempotencyKeyConflict(error)")
		expect(recover).toBeGreaterThan(guard.indexOf("} catch (error) {"))
		expect(guard.slice(recover)).toContain("findReplayedRequest(db, values.clientUserId, key)")
	})

	it("CONDEV18-T03 reads the Idempotency-Key header on create", () => {
		const controller = readFileSync(join(__dirname, "document-review-requests.controller.ts"), "utf8")
		expect(controller).toContain("normalizeIdempotencyKey(req.headers[IDEMPOTENCY_HEADER])")
	})

	it("scopes direct review lookups by platform", () => {
		expect(source).toContain("private reviewPlatformFilter(")
		expect(source).toContain('eq(documentReviewRequests.platformId, ctx.platformId ?? "qlegal")')
		expect(source).toContain("this.reviewPlatformFilter(ctx)")
	})

	/**
	 * Both disclaimers are conditions of the action, not screens in front of it.
	 *
	 * A client is told the platform is not their lawyer; a lawyer undertakes not to record
	 * the session. If either only holds in the browser, it holds until someone calls the API
	 * directly — and the row keeps no record of what was agreed.
	 */
	it("refuses a consultation quote without the lawyer's acknowledgment, and records it", () => {
		const sendQuote = source.slice(
			source.indexOf("async sendQuote("),
			source.indexOf("async acceptQuote(")
		)

		expect(sendQuote).toContain("input.professionalAcknowledgmentAccepted !== true")
		expect(sendQuote).toContain("lawyerAcknowledgmentAcceptedAt: now")
	})

	it("records when the client accepted the consultation disclaimer", () => {
		const stamps = source.match(
			/clientDisclaimerAcceptedAt: appointmentPurpose === "consultation"/g
		)

		// Both create paths: the client's own upload and the one raised on their behalf.
		expect(stamps?.length ?? 0).toBe(2)
	})
})
