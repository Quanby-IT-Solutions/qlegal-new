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
		expect(claimFn).toContain("lte(documentReviewRequests.deckOfferExpiresAt, now)")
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
