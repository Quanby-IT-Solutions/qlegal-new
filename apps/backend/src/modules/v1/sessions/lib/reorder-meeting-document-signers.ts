/**
 * Mid-session signing-order updates: only unsigned non-notary rows may move.
 * Signed rows keep relative order at the front; notary stays last.
 */

export type ReorderMeetingDocumentSignerRow = {
	id: string
	signerUserId: string
	signerRole: string
	status: string
	signingOrder: number
}

export type ReorderMeetingDocumentSignersResult =
	| { ok: true; updates: { id: string; signingOrder: number }[] }
	| { ok: false; message: string }

function sameUserIdSet(a: string[], b: string[]): boolean {
	if (a.length !== b.length) return false
	const counts = new Map<string, number>()
	for (const id of a) counts.set(id, (counts.get(id) ?? 0) + 1)
	for (const id of b) {
		const next = (counts.get(id) ?? 0) - 1
		if (next < 0) return false
		counts.set(id, next)
	}
	return [...counts.values()].every(n => n === 0)
}

/**
 * Build contiguous signingOrder updates for a pending-only permutation.
 * Does not mutate input rows.
 */
export function computePendingSignerReorder(args: {
	rows: ReorderMeetingDocumentSignerRow[]
	pendingSignerUserIds: string[]
	sessionMode?: string | null
	clientUserId?: string | null
}): ReorderMeetingDocumentSignersResult {
	const sorted = [...args.rows].sort((a, b) => a.signingOrder - b.signingOrder)
	const signedNonNotary = sorted.filter(r => r.status === "signed" && r.signerRole !== "notary")
	const pendingNonNotary = sorted.filter(r => r.status !== "signed" && r.signerRole !== "notary")
	const notaries = sorted.filter(r => r.signerRole === "notary")

	if (pendingNonNotary.length === 0) {
		return { ok: false, message: "There are no pending signers left to reorder" }
	}

	const currentPendingIds = pendingNonNotary.map(r => r.signerUserId)
	if (!sameUserIdSet(currentPendingIds, args.pendingSignerUserIds)) {
		return {
			ok: false,
			message:
				"pendingSignerUserIds must be a permutation of the current unsigned non-notary signers",
		}
	}

	if (new Set(args.pendingSignerUserIds).size !== args.pendingSignerUserIds.length) {
		return { ok: false, message: "pendingSignerUserIds must not contain duplicates" }
	}

	const uploaderId = args.sessionMode === "hybrid" ? (args.clientUserId ?? null) : null
	if (uploaderId && currentPendingIds.includes(uploaderId)) {
		if (args.pendingSignerUserIds[0] !== uploaderId) {
			return {
				ok: false,
				message: "On hybrid sessions the uploader must remain the first pending signer",
			}
		}
	}

	const byUserId = new Map(pendingNonNotary.map(r => [r.signerUserId, r] as const))
	const orderedPending = args.pendingSignerUserIds.map(id => byUserId.get(id)!)
	const ordered = [...signedNonNotary, ...orderedPending, ...notaries]

	const updates: { id: string; signingOrder: number }[] = []
	ordered.forEach((row, index) => {
		const signingOrder = index + 1
		if (row.signingOrder !== signingOrder) {
			updates.push({ id: row.id, signingOrder })
		}
	})

	return { ok: true, updates }
}
