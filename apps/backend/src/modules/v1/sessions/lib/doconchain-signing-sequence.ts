/**
 * DocOnChain turn order for meeting documents (including mixed pre-signed):
 * live principals/witnesses first in assign order, ENP notary last.
 * Pre-signed Viewers are omitted from this map — use {@link viewerDoconchainSequence}
 * so they never share a signing group with live Signers (DC "Next Group" trap).
 */
export function buildDoconchainSignerSequences(args: {
	liveSignerUserIdsInOrder: string[]
	enpUserId: string
}): Map<string, number> {
	const sequences = new Map<string, number>()
	let next = 1
	for (const userId of args.liveSignerUserIdsInOrder) {
		if (!userId || userId === args.enpUserId) continue
		if (sequences.has(userId)) continue
		sequences.set(userId, next)
		next += 1
	}
	sequences.set(args.enpUserId, next)
	return sequences
}

/** Sequence assigned to the ENP (always the highest live turn). */
export function enpDoconchainSequence(sequences: Map<string, number>, enpUserId: string): number {
	return sequences.get(enpUserId) ?? Math.max(0, ...sequences.values()) + 1
}

/**
 * Pre-signed Viewers must sit after the ENP's sequence group.
 * Putting them at sequence 1 with the first live Signer makes DocOnChain show the ENP as
 * "Next Group" after that signer finishes instead of "Awaiting Signature".
 */
export function viewerDoconchainSequence(enpSequence: number): number {
	return Math.max(1, enpSequence) + 1
}
