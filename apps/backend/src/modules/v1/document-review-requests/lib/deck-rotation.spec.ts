import { DOCUMENT_REVIEW_DECK_OFFER_WINDOW_MS } from "@repo/contracts"

import {
	computeDeckOfferExpiresAt,
	DECK_PRESENCE_ONLINE_MS,
	isDeckCandidateOnline,
	pickNextDeckEnp,
	type DeckCandidate,
} from "./deck-rotation"

const NOW = new Date("2026-10-23T12:00:00Z")

function candidate(
	userId: string,
	opts: { seenAgoMs?: number | null; offeredAgoMs?: number | null } = {}
): DeckCandidate {
	return {
		userId,
		lastSeenAt:
			opts.seenAgoMs === null || opts.seenAgoMs === undefined
				? null
				: new Date(NOW.getTime() - opts.seenAgoMs),
		lastOfferedAt:
			opts.offeredAgoMs === null || opts.offeredAgoMs === undefined
				? null
				: new Date(NOW.getTime() - opts.offeredAgoMs),
	}
}

describe("pickNextDeckEnp", () => {
	it("returns null for an empty deck", () => {
		expect(pickNextDeckEnp([], NOW)).toBeNull()
	})

	it("prefers an online ENP over an offline one regardless of idleness", () => {
		const offlineButIdle = candidate("idle-offline", { seenAgoMs: null, offeredAgoMs: null })
		const onlineButRecent = candidate("recent-online", {
			seenAgoMs: 1_000,
			offeredAgoMs: 60_000,
		})

		expect(pickNextDeckEnp([offlineButIdle, onlineButRecent], NOW)?.userId).toBe("recent-online")
	})

	it("among online ENPs, the one who has waited longest since a turn wins", () => {
		const justServed = candidate("just-served", { seenAgoMs: 1_000, offeredAgoMs: 5_000 })
		const longestIdle = candidate("longest-idle", {
			seenAgoMs: 1_000,
			offeredAgoMs: 86_400_000,
		})

		expect(pickNextDeckEnp([justServed, longestIdle], NOW)?.userId).toBe("longest-idle")
	})

	it("an ENP who has never had a turn beats one who has", () => {
		const veteran = candidate("veteran", { seenAgoMs: 1_000, offeredAgoMs: 86_400_000 })
		const newcomer = candidate("newcomer", { seenAgoMs: 1_000 })

		expect(pickNextDeckEnp([veteran, newcomer], NOW)?.userId).toBe("newcomer")
	})

	// Two sweeps seconds apart must not flip-flop between equally-idle ENPs.
	it("breaks exact ties deterministically by user id", () => {
		const a = candidate("enp-a", { seenAgoMs: 1_000 })
		const b = candidate("enp-b", { seenAgoMs: 1_000 })

		expect(pickNextDeckEnp([b, a], NOW)?.userId).toBe("enp-a")
		expect(pickNextDeckEnp([a, b], NOW)?.userId).toBe("enp-a")
	})

	it("falls back to offline ENPs when nobody is online", () => {
		const offlineIdle = candidate("offline-idle", { seenAgoMs: 60 * 60_000 })
		const offlineServed = candidate("offline-served", {
			seenAgoMs: 60 * 60_000,
			offeredAgoMs: 5_000,
		})

		expect(pickNextDeckEnp([offlineServed, offlineIdle], NOW)?.userId).toBe("offline-idle")
	})

	it("does not mutate the caller's array", () => {
		const list = [candidate("b"), candidate("a")]
		pickNextDeckEnp(list, NOW)
		expect(list.map(c => c.userId)).toEqual(["b", "a"])
	})
})

describe("isDeckCandidateOnline", () => {
	it("matches the 3-minute presence window boundary", () => {
		expect(
			isDeckCandidateOnline(candidate("edge", { seenAgoMs: DECK_PRESENCE_ONLINE_MS }), NOW)
		).toBe(true)
		expect(
			isDeckCandidateOnline(candidate("late", { seenAgoMs: DECK_PRESENCE_ONLINE_MS + 1 }), NOW)
		).toBe(false)
		expect(isDeckCandidateOnline(candidate("never"), NOW)).toBe(false)
	})
})

describe("computeDeckOfferExpiresAt", () => {
	it("adds the shared window constant", () => {
		expect(computeDeckOfferExpiresAt(NOW).getTime()).toBe(
			NOW.getTime() + DOCUMENT_REVIEW_DECK_OFFER_WINDOW_MS
		)
	})
})
