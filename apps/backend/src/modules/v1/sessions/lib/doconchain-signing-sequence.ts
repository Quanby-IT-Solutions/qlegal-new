/**
 * DocOnChain turn order for meeting documents (including mixed pre-signed):
 * live principals/witnesses first in assign order, ENP notary last.
 * Pre-signed Viewers are omitted — they do not take a signing turn.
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

/** Sequence assigned to the ENP (always the highest / last turn). */
export function enpDoconchainSequence(sequences: Map<string, number>, enpUserId: string): number {
	return sequences.get(enpUserId) ?? Math.max(0, ...sequences.values()) + 1
}
