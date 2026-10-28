import { DOCUMENT_REVIEW_DECK_OFFER_WINDOW_MS } from "@repo/contracts"

/**
 * Decking replaces the open-pool broadcast free-for-all — where every certified
 * ENP was notified at once and the fastest click claimed the upload — with a
 * rotation: one ENP at a time holds an exclusive window to approve or pass.
 * Income stops depending on reflexes, refresh rates, and connection speed.
 */

export interface DeckCandidate {
	userId: string
	/** Last websocket presence anywhere (null = never seen / long offline). */
	lastSeenAt: Date | null
	/** Most recent decking turn across ALL uploads (null = never had a turn). */
	lastOfferedAt: Date | null
}

/** Presence window matching `userWorkspacePresence` semantics ("online = ≤3 min"). */
export const DECK_PRESENCE_ONLINE_MS = 3 * 60_000

export function isDeckCandidateOnline(candidate: DeckCandidate, now: Date): boolean {
	if (!candidate.lastSeenAt) return false
	return now.getTime() - candidate.lastSeenAt.getTime() <= DECK_PRESENCE_ONLINE_MS
}

/**
 * Pick who is up next.
 *
 * Online ENPs come first so an offline ENP cannot burn a window while a client
 * waits; within each group the ENP who has gone longest without a turn anywhere
 * wins (never-offered counts as longest). `localeCompare` on the id is the final
 * tiebreaker so two equally-idle ENPs don't flip-flop between sweeps — the same
 * determinism rule as `orderSignersForQueue` in the session signer queue.
 */
export function pickNextDeckEnp(candidates: DeckCandidate[], now: Date): DeckCandidate | null {
	if (candidates.length === 0) return null

	const ranked = [...candidates].sort((a, b) => {
		const onlineA = isDeckCandidateOnline(a, now)
		const onlineB = isDeckCandidateOnline(b, now)
		if (onlineA !== onlineB) return onlineA ? -1 : 1

		const offeredA = a.lastOfferedAt?.getTime() ?? 0
		const offeredB = b.lastOfferedAt?.getTime() ?? 0
		if (offeredA !== offeredB) return offeredA - offeredB

		return a.userId.localeCompare(b.userId)
	})

	return ranked[0] ?? null
}

/** When the next deck turn lapses if the ENP neither approves nor passes. */
export function computeDeckOfferExpiresAt(now: Date = new Date()): Date {
	return new Date(now.getTime() + DOCUMENT_REVIEW_DECK_OFFER_WINDOW_MS)
}
