/**
 * DocOnChain participant sequences for meeting documents.
 *
 * All Signers (live principals/witnesses + ENP) share sequence **1** so DocOnChain shows
 * "Awaiting Signature" — not "Next Group". Real turn order is enforced by Quanby
 * (`meeting_signature_requests.signingOrder` + Sign Document / assertMeetingSignerCanSignNow).
 *
 * Split sequences (1, 2, 3…) make later signers show as "Next Group" on DocOnChain; that
 * broke the prior working UX where everyone awaited and Quanby gated who could open Sign.
 *
 * Viewers also use sequence 1 (View Only) — they do not take a signing turn.
 */
export function buildDoconchainSignerSequences(args: {
	liveSignerUserIdsInOrder: string[]
	enpUserId: string
}): Map<string, number> {
	const sequences = new Map<string, number>()
	for (const userId of args.liveSignerUserIdsInOrder) {
		if (!userId || userId === args.enpUserId) continue
		if (sequences.has(userId)) continue
		sequences.set(userId, 1)
	}
	sequences.set(args.enpUserId, 1)
	return sequences
}

/** ENP stays in the same DocOnChain group as live Signers (sequence 1). */
export function enpDoconchainSequence(_sequences: Map<string, number>, _enpUserId: string): number {
	return 1
}

/** Pre-signed Viewers stay in sequence 1 as View Only — never a separate "Next Group". */
export function viewerDoconchainSequence(_enpSequence: number): number {
	return 1
}
