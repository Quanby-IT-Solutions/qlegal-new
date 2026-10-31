import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Source contract for the client accept/deny step between ENP approval and the quote.
 */
const source = readFileSync(join(__dirname, "document-review-requests.service.ts"), "utf8")

function section(from: string, to: string): string {
	const start = source.indexOf(from)
	const end = source.indexOf(to)
	expect(start).toBeGreaterThan(-1)
	expect(end).toBeGreaterThan(start)
	return source.slice(start, end)
}

describe("client accept or deny assigned ENP", () => {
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

	it("gates a client-initiated quote until the client accepts, and leaves ENP-initiated quotes open", () => {
		const sendQuote = section("async sendQuote(", "async acceptQuote(")
		expect(sendQuote).toContain('!== "enp"')
		expect(sendQuote).toContain("!existing.clientAcceptedEnpAt")
		expect(sendQuote).toContain("Wait for the client to accept you before sending a quote")
	})

	it("accept stamps the decision and tells the assigned ENP", () => {
		const accept = section("async acceptAssignedEnp(", "async denyAssignedEnp(")
		expect(accept).toContain("clientAcceptedEnpAt: now")
		expect(accept).toContain('eq(documentReviewRequests.status, "pending")')
		expect(accept).toContain('eq(documentReviewRequests.initiatedBy, "client")')
		expect(accept).toContain('clientEnpDecision: "accepted"')
		expect(accept).toContain('notifyEnpOfClientDecision(shaped, "accepted")')
	})

	it("deny records the cooldown and closes or returns the upload", () => {
		const deny = section("async denyAssignedEnp(", "private async sendMarketplaceOffer")
		expect(deny).toContain("clientDeniedAt: now")
		expect(deny).toContain("closeOrPoolUpload")
		expect(deny).toContain('clientEnpDecision: "denied"')
		expect(deny).toContain('notifyEnpOfClientDecision(shaped, "denied"')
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
		expect(direct).toContain('status: "cancelled"')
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
		expect(list).toContain("viewerApprovals.blockedIds.has(request.id)")
		expect(list).not.toContain("viewerApprovals.permanentIds.has(request.id)")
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
		expect(claim).toContain("isNull(documentReviewRequests.deckOfferedEnpUserId)")
		expect(claim).toContain("eq(documentReviewRequests.deckOfferedEnpUserId, ctx.userId)")
		expect(claim).toContain("already approved by another notary")
	})

	it("lets an expired denial back into the deck", () => {
		const deck = section("private async loadDeckCandidates(", "async advanceDeck(")
		expect(deck).toContain("enpExcludedFromDeck")
		expect(deck).toContain("clientDeniedAt")
	})

	it("clears the client's acceptance when the upload returns to the pool", () => {
		const release = section("async releaseUploadToOpenPool(", "private notifySecretaryUsersForEnp(")
		expect(release).toContain("clientAcceptedEnpAt: null")
	})
})
