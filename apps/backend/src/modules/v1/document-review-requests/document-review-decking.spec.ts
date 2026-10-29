import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Source contracts for the decking invariants, in the same style as
 * `document-review-requests.service.spec.ts`: the load-bearing predicates are
 * asserted as text so a refactor cannot silently drop them.
 */
const source = readFileSync(join(__dirname, "document-review-requests.service.ts"), "utf8")

function section(from: string, to: string): string {
	const start = source.indexOf(from)
	const end = source.indexOf(to)
	expect(start).toBeGreaterThan(-1)
	expect(end).toBeGreaterThan(start)
	return source.slice(start, end)
}

describe("decking source contract", () => {
	it("claim refuses an upload reserved for another ENP's live window", () => {
		const claimFn = section("async claim(", "private async sendMarketplaceOffer")
		// The deck gate must live INSIDE the atomic claim UPDATE, not as a pre-check.
		expect(claimFn).toContain("isNull(documentReviewRequests.deckOfferedEnpUserId)")
		expect(claimFn).toContain("eq(documentReviewRequests.deckOfferedEnpUserId, ctx.userId)")
		// A lapsed-but-unadvanced offer must NOT be claimable by anyone — that gap
		// briefly revived fastest-click-wins and made the card flicker for every
		// ENP between windows. Only the sweep moves the deck forward.
		expect(claimFn).not.toContain("lte(documentReviewRequests.deckOfferExpiresAt, now)")
		// A successful claim clears the reservation and records the accepted turn.
		expect(claimFn).toContain("deckOfferedEnpUserId: null")
		expect(claimFn).toContain('this.settleDeckTurn(updated.id, ctx.userId, "accepted")')
		// A lost race against a live reservation gets honest copy, not a generic error.
		expect(claimFn).toContain("another notary's turn")
		// The client's share-link token claims through a live reservation — the
		// QR hand-off outranks the rotation.
		expect(claimFn).toContain("eq(documentReviewRequests.claimToken, claimToken)")
		// And the displaced live turn is closed out, never left dangling.
		expect(claimFn).toContain('"superseded"')
	})

	it("the share token is minted at create for pool uploads only", () => {
		const createFn = section("async create(", "async listEnpClients(")
		expect(createFn).toContain("claimToken: targetEnpId ? null : randomUUID()")
	})

	it("advanceDeck mints the turn before offering and withdraws it on a lost race", () => {
		const advanceFn = section("async advanceDeck(", "async passDeckOffer(")
		expect(advanceFn).toContain("onConflictDoNothing")
		// The offer write re-checks the pool predicate — never an unguarded write.
		expect(advanceFn).toContain('eq(documentReviewRequests.status, "open")')
		expect(advanceFn).toContain("isNull(documentReviewRequests.enpUserId)")
		// Lost race: the minted turn is deleted so the ENP is not barred from a
		// future round they never actually received.
		expect(advanceFn).toContain('eq(documentReviewDeckTurns.outcome, "offered")')
		// Nobody online: hold the upload. Do not exhaust the deck onto offline ENPs.
		expect(advanceFn).toContain("none are online")
		expect(advanceFn).toContain("return false")
		// Deck exhaustion falls back to the legacy broadcast so clients never starve.
		expect(advanceFn).toContain("deckExhaustedAt: now")
		expect(advanceFn).toContain("notifyCertifiedEnpsOfOpenUpload")
	})

	it("passing is only possible for the ENP who holds the live offer", () => {
		const passFn = section("async passDeckOffer(", "async sweepExpiredDeckOffers(")
		expect(passFn).toContain("eq(documentReviewRequests.deckOfferedEnpUserId, ctx.userId)")
		expect(passFn).toContain('this.settleDeckTurn(id, ctx.userId, "passed")')
		expect(passFn).toContain("this.advanceDeck(id)")
	})

	it("the pool list hides lapsed offers and nudges the sweep as a liveness backstop", () => {
		const listFn = section("async list(", "async listEdstDocuments(")
		// Visibility must not leak a lapsed offer to non-holders…
		expect(listFn).not.toContain("lte(documentReviewRequests.deckOfferExpiresAt")
		expect(listFn).toContain("eq(documentReviewRequests.deckOfferedEnpUserId, ctx.userId)")
		// Offline ENPs do not see pool uploads. Waiting uploads stay hidden until
		// an online ENP is offered the turn; an exhausted deck is the open fallback.
		expect(listFn).toContain("isEnpDeckOnline")
		expect(listFn).toContain("isNotNull(documentReviewRequests.deckExhaustedAt)")
		// Opening the ENP app polls this list. That poll is presence, so the
		// only logged-in notary is online even when the websocket never stamped.
		const heartbeatAt = listFn.indexOf("touchFromSession")
		const onlineAfterHeartbeat = listFn.indexOf("isEnpDeckOnline", heartbeatAt)
		expect(heartbeatAt).toBeGreaterThan(-1)
		expect(onlineAfterHeartbeat).toBeGreaterThan(heartbeatAt)
		expect(listFn).toContain("justCameOnline")
		// A live `/events` socket counts as online even when the presence row is stale,
		// so the only logged-in notary is offered the upload at create time.
		const seenFn = section(
			"private async loadDeckLastSeenByUser(",
			"private async isEnpDeckOnline("
		)
		expect(seenFn).toContain("connectedUserIds")
		expect(seenFn).toContain("liveWorkspaceByUser")
		expect(source).toContain("onUserSocketConnected")
		expect(source).toContain("advanceWaitingDeckUploads")
		// …so reads must keep the deck alive if the cron dies.
		expect(listFn).toContain("sweepExpiredDeckOffers")
		expect(listFn).toContain("lazyDeckSweepAtMs")
	})

	it("the sweep clears each lapsed offer with a guarded CAS before advancing", () => {
		const sweepFn = section(
			"async sweepExpiredDeckOffers(",
			"private async assertAccessOrOpenPool("
		)
		expect(sweepFn).toContain("lte(documentReviewRequests.deckOfferExpiresAt, now)")
		expect(sweepFn).toContain(
			"eq(documentReviewRequests.deckOfferedEnpUserId, row.deckOfferedEnpUserId!)"
		)
		expect(sweepFn).toContain('"expired"')
		// A holder who goes offline loses the card, and uploads waiting on presence
		// are offered once somebody is online.
		expect(sweepFn).toContain("releaseOffersHeldByOfflineEnps")
		expect(sweepFn).toContain("advanceWaitingDeckUploads")
		expect(sweepFn).toContain("isDeckCandidateOnline")
	})

	it("re-pooling resets the deck and supersedes a live turn", () => {
		const releaseFn = section(
			"async releaseUploadToOpenPool(",
			"private notifySecretaryUsersForEnp("
		)
		expect(releaseFn).toContain('"superseded"')
		expect(releaseFn).toContain("deckExhaustedAt: null")
		expect(releaseFn).toContain("this.advanceDeck(row.id)")
		// Legacy broadcast stays available behind the flag.
		expect(releaseFn).toContain("this.deckingEnabled()")
	})

	it("create offers via the deck when enabled and broadcasts when disabled", () => {
		const createFn = section("async create(", "async listEnpClients(")
		expect(createFn).toContain("this.deckingEnabled()")
		expect(createFn).toContain("this.advanceDeck(inserted.id)")
		expect(createFn).toContain("notifyCertifiedEnpsOfOpenUpload(inserted.id, ctx.userId)")
	})
})
