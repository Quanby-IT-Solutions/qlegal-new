import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Source contract: ENP approval is final. The client accept/deny step is retired.
 */
const source = readFileSync(join(__dirname, "document-review-requests.service.ts"), "utf8")

function section(from: string, to: string): string {
	const start = source.indexOf(from)
	const end = source.indexOf(to)
	expect(start).toBeGreaterThan(-1)
	expect(end).toBeGreaterThan(start)
	return source.slice(start, end)
}

describe("ENP approval is final", () => {
	it("marks a valid ENP invite upload as already accepted", () => {
		const create = section("async create(", "async createOnBehalfOfClient(")
		expect(create).toContain("enpClientInviteToken")
		expect(create).toContain("directEnpBooking = true")
		expect(create).toContain("enpSelectedByClient")
		expect(create).toContain("clientAcceptedEnpAt: directEnpBooking ? now : null")
		expect(create).toContain("directEnpUserId: directEnpBooking ? targetEnpId : null")
		expect(create).toContain("enpProfiles.clientJoinToken")
		expect(create).toContain("enpProfiles.personalClientJoinToken")
	})

	it("skips the quote-send timer for direct client→ENP bookings", () => {
		const create = section("async create(", "async createOnBehalfOfClient(")
		expect(create).toContain("directEnpBooking")
		expect(create).toContain("? null")
		expect(create).toContain("documentReviewQuoteSendExpiresAt(now)")
		expect(create).toContain("documentReviewOpenPoolExpiresAt(now)")
		// Direct bookings must not get the 30-minute deadline used for open-pool claims.
		expect(create).toMatch(
			/offersOpenUntil:\s*!targetEnpId\s*\?\s*documentReviewOpenPoolExpiresAt\(now\)\s*:\s*directEnpBooking\s*\?\s*null\s*:\s*documentReviewQuoteSendExpiresAt\(now\)/
		)
		const claim = section("async claim(", "async acceptAssignedEnp(")
		expect(claim).toContain("offersOpenUntil: documentReviewQuoteSendExpiresAt(now)")
		const replaceFile = section("async replaceFile(", "async removeFile(")
		expect(replaceFile).toContain("row.directEnpUserId")
		expect(replaceFile).toMatch(
			/row\.directEnpUserId\s*\?\s*null\s*:\s*documentReviewQuoteSendExpiresAt\(now\)/
		)
	})

	it("does not gate a quote on the client accepting the notary", () => {
		const sendQuote = section("async sendQuote(", "async acceptQuote(")
		expect(sendQuote).toContain("Approve this upload first, then send a quote")
		expect(sendQuote).toContain("That approval is final")
		expect(sendQuote).not.toContain("Wait for the client to accept you before sending a quote")
		expect(sendQuote).not.toContain("!existing.clientAcceptedEnpAt")
	})

	it("stamps ENP approval as final and sends the old acceptance notices once", () => {
		const claim = section("async claim(", "async acceptAssignedEnp(")
		expect(claim).toContain("clientAcceptedEnpAt: now")
		expect(claim).toContain("enpApprovalFinal: true")
		expect(claim).toContain("notifyClientOfAssignedEnp(shaped)")
		expect(claim).toContain('notifyEnpOfClientDecision(shaped, "accepted")')
		expect(claim).toContain("notifyClientUploadNeedsQuote(shaped)")
	})

	it("retired accept and deny endpoints fail without changing the request", () => {
		const accept = section("async acceptAssignedEnp(", "async denyAssignedEnp(")
		expect(accept).toContain('throw new ORPCError("CONFLICT"')
		expect(accept).toContain("approval is final")
		expect(accept).not.toContain(".update(")
		expect(accept).not.toContain("clientAcceptedEnpAt: now")
		const deny = section("async denyAssignedEnp(", "private async sendMarketplaceOffer")
		expect(deny).toContain('throw new ORPCError("CONFLICT"')
		expect(deny).toContain("approval is final")
		expect(deny).not.toContain(".update(")
		expect(deny).not.toContain("closeOrPoolUpload")
		expect(deny).not.toContain("clientDeniedAt")
	})

	it("finalizes legacy pending-client-acceptance rows without dropping the ENP", () => {
		const promote = section(
			"private async promoteLegacyPendingClientAcceptances(",
			"private async notifyPromotedEnpApprovals("
		)
		expect(promote).toContain("isLegacyPendingClientAcceptance")
		expect(promote).toContain("clientAcceptedEnpAt: now")
		expect(promote).toContain("isNull(documentReviewRequests.clientAcceptedEnpAt)")
		expect(promote).toContain('eq(documentReviewRequests.status, "pending")')
		expect(promote).not.toContain("enpUserId: null")
		const notice = section("private async notifyPromotedEnpApprovals(", "async claim(")
		expect(notice).toContain('notifyEnpOfClientDecision(review, "accepted")')
		expect(notice).toContain("notifyClientUploadNeedsQuote(review)")
		expect(notice).toContain("enpApprovalFinal: true")
		const list = section("async list(", "async listAvailableDocuments(")
		expect(list).toContain("promoteLegacyPendingClientAcceptances")
		const getOne = section("async getOne(", "async getClientKycId(")
		expect(getOne).toContain("promoteLegacyPendingClientAcceptances")
	})

	it("cancels a directory booking instead of returning it to the open pool", () => {
		const helper = section(
			"private async closeOrPoolUpload(",
			"private async cancelDirectEnpBooking("
		)
		expect(helper.indexOf('row.initiatedBy === "enp"')).toBeLessThan(
			helper.indexOf("row.directEnpUserId")
		)
		expect(helper.indexOf("closeEnpInitiatedReview")).toBeLessThan(
			helper.indexOf("cancelDirectEnpBooking")
		)
		expect(helper.indexOf("cancelDirectEnpBooking")).toBeLessThan(
			helper.indexOf("releaseUploadToOpenPool")
		)
		const direct = section(
			"private async cancelDirectEnpBooking(",
			"private async notifyClientDirectBookingClosed("
		)
		expect(direct).toContain("status: opts.status")
		expect(direct).toContain('"rejected" | "declined" | "cancelled"')
		expect(direct).not.toContain("enpUserId: null")
		expect(direct).not.toContain("directEnpUserId: null")
		expect(direct).not.toContain("advanceDeck")
		const notice = section(
			"private async notifyClientDirectBookingClosed(",
			"private async closeEnpInitiatedReview("
		)
		expect(notice).toContain("Find a Notary")
		expect(notice).toContain("/book-appointments?tab=find-notary")
	})

	it("claim blocks an active denial, then clears it when the cooldown has elapsed", () => {
		const claim = section("async claim(", "async acceptAssignedEnp(")
		expect(claim).toContain("enpAlreadyApprovedReview")
		expect(claim).toContain("clearExpiredEnpDenial")
		expect(claim).toContain("notifyClientOfAssignedEnp")
		const block = section(
			"private async enpAlreadyApprovedReview(",
			"private async clearExpiredEnpDenial("
		)
		expect(block).toContain("classifyEnpApproval")
		expect(block).toContain('block.kind === "cooldown"')
		expect(block).toContain('block.kind === "permanent"')
		expect(block).toContain("denialCooldownMessage")
	})

	it("does not treat a cooled-down denial as a permanent approval", () => {
		const loader = section(
			"private async loadAlreadyApprovedReviewIds(",
			"private async recordEnpApproval("
		)
		expect(loader).toContain("classifyEnpApproval")
		expect(loader).toContain('block.kind === "permanent"')
		expect(loader).toContain('block.kind === "cooldown"')
		expect(loader).toContain("reclaimAvailableAtById")
		const list = section("async list(", "async listEdstDocuments(")
		expect(list).toContain("viewerDeclineHistory.blockedIds.has(request.id)")
		expect(list).toContain("request.declinedByViewer")
		expect(list).toContain("declinedHistoryIds")
		expect(list).not.toContain("viewerApprovals.permanentIds.has(request.id)")
		const release = section("async releaseUploadToOpenPool(", "private notifySecretaryUsersForEnp(")
		expect(release).toContain("recordEnpDecline")
		expect(release).toContain("enpDeclineReason")
	})

	it("hides an in-cooldown denial from the open-pool detail view", () => {
		const access = section("private async assertAccessOrOpenPool(", "private async signKycIdImage(")
		expect(access).toContain("classifyEnpApproval")
		expect(access).toContain('block.kind === "cooldown"')
		expect(access).toContain("denialCooldownMessage")
	})

	it("lets only one ENP claim an open upload", () => {
		const claim = section("async claim(", "async acceptAssignedEnp(")
		expect(claim).toContain('eq(documentReviewRequests.status, "open")')
		expect(claim).toContain("isNull(documentReviewRequests.enpUserId)")
		expect(claim).not.toContain("deckOfferedEnpUserId")
		expect(claim).toContain("already approved by another notary")
	})

	it("clears the client's acceptance when the upload returns to the pool", () => {
		const release = section("async releaseUploadToOpenPool(", "private notifySecretaryUsersForEnp(")
		expect(release).toContain("clientAcceptedEnpAt: null")
	})

	it("stops open-pool recirculation after retention, past schedule, or too many declines", () => {
		const release = section("async releaseUploadToOpenPool(", "private notifySecretaryUsersForEnp(")
		expect(release).toContain("openPoolCancelInsteadOfReleaseReason")
		expect(release).toContain("cancelOpenPoolUpload")
		expect(release).toContain("countOpenPoolEnpDeclines")
		const expire = section(
			"async expireStaleOpenPoolUploads(",
			"private async notifyClientOpenPoolCompletenessReminder("
		)
		expect(expire).toContain("openPoolCancelInsteadOfReleaseReason")
		expect(expire).toContain("cancelOpenPoolUpload")
		const claim = section("async claim(", "async acceptAssignedEnp(")
		expect(claim).toContain("openPoolCancelInsteadOfReleaseReason")
		expect(claim).toContain("proposed meeting time has passed")
	})

	it("notifies the client in-app and by email when decline cancels instead of re-pooling", () => {
		const close = section(
			"private async closeOrPoolUpload(",
			"private async cancelDirectEnpBooking("
		)
		expect(close).toContain('kind: "cancelled_pool"')
		expect(close).toContain('released.status === "cancelled"')

		const rejectFn = section("async reject(", "async cancel(")
		expect(rejectFn).toContain('closed.kind === "cancelled_pool"')
		expect(rejectFn).toContain('status: "cancelled"')

		const cancelHelper = section(
			"private async cancelOpenPoolUpload(",
			"private async releaseUploadToOpenPool("
		)
		expect(cancelHelper).toContain("notifyClientOpenPoolUploadExpired")
		expect(cancelHelper).toContain("reuploadRequired: true")
		expect(cancelHelper).toContain("clientNotice: reason")
	})
})
