import {
	DOCUMENT_REVIEW_DECK_OFFER_WINDOW_MS,
	DOCUMENT_REVIEW_DECK_REVIEW_PAUSE_MAX_MS,
	DOCUMENT_REVIEW_DECK_REVIEW_PAUSE_STALE_MS,
} from "@repo/contracts"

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
 * Only an ENP who is online can hold the upload. An offline ENP is not a
 * candidate: the document stays unassigned until someone is present, instead of
 * sitting in a deck nobody is watching. Among online ENPs, the one who has gone
 * longest without a turn anywhere wins (never-offered counts as longest).
 * `localeCompare` on the id is the final tiebreaker so two equally-idle ENPs
 * don't flip-flop between sweeps — the same determinism rule as
 * `orderSignersForQueue` in the session signer queue.
 */
export function pickNextDeckEnp(candidates: DeckCandidate[], now: Date): DeckCandidate | null {
	const online = candidates.filter(candidate => isDeckCandidateOnline(candidate, now))
	if (online.length === 0) return null

	const ranked = [...online].sort((a, b) => {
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

export interface DeckReviewPause {
	deckOfferPausedAt: Date | null
	deckOfferPauseHeartbeatAt: Date | null
	deckOfferPausedRemainingMs: number | null
}

/** True while an open document is still holding this turn, and the hold has not gone stale. */
export function deckReviewPauseIsLive(pause: DeckReviewPause, now: Date): boolean {
	if (!pause.deckOfferPausedAt || pause.deckOfferPausedRemainingMs == null) return false
	const heartbeat = pause.deckOfferPauseHeartbeatAt ?? pause.deckOfferPausedAt
	if (now.getTime() - heartbeat.getTime() > DOCUMENT_REVIEW_DECK_REVIEW_PAUSE_STALE_MS) return false
	if (
		now.getTime() - pause.deckOfferPausedAt.getTime() >
		DOCUMENT_REVIEW_DECK_REVIEW_PAUSE_MAX_MS
	) {
		return false
	}
	return true
}
