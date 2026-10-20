export type SigningOrderOptions = {
	enpUserId?: string
	/** Booking client (uploader) — pinned first on hybrid sessions. */
	uploaderUserId?: string
	sessionMode?: "remote" | "in_person" | "hybrid"
}

/** Hybrid only: the uploader always signs first when they are one of the signers. */
export function pinnedFirstSignerId(ids: string[], opts: SigningOrderOptions): string | undefined {
	const { enpUserId, uploaderUserId, sessionMode } = opts
	if (sessionMode !== "hybrid" || !uploaderUserId || uploaderUserId === enpUserId) return undefined
	return ids.includes(uploaderUserId) ? uploaderUserId : undefined
}

/** Non-ENP signers first (selection order), then notary last. Hybrid: uploader pinned first. */
export function buildSigningOrder(ids: string[], opts: SigningOrderOptions): string[] {
	const { enpUserId } = opts
	const pinned = pinnedFirstSignerId(ids, opts)
	const rest = ids.filter(id => id !== enpUserId && id !== pinned)
	return [...(pinned ? [pinned] : []), ...rest, ...(enpUserId ? [enpUserId] : [])]
}

/** Swap a signer with its neighbour, never touching the pinned first or the notary's last slot. */
export function moveSigningOrder(
	order: string[],
	index: number,
	direction: -1 | 1,
	opts: SigningOrderOptions
): string[] {
	const target = index + direction
	if (target < 0 || target >= order.length) return order
	const locked = new Set(
		[opts.enpUserId, pinnedFirstSignerId(order, opts)].filter((id): id is string => Boolean(id))
	)
	if (locked.has(order[index]!) || locked.has(order[target]!)) return order
	const next = [...order]
	next[index] = order[target]!
	next[target] = order[index]!
	return buildSigningOrder(next, opts)
}
