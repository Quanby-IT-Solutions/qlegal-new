import { orderQueuedSignersBySchedule, type SessionSignerSlot } from "@repo/contracts"

export type SigningOrderOptions = {
	enpUserId?: string
	/** Booking client (uploader) — pinned first on hybrid sessions. */
	uploaderUserId?: string
	sessionMode?: "remote" | "in_person" | "hybrid"
	signerAdmissionMode?: "shared_room" | "queued_1to1"
	/** Quote seats. `ids` is seat order, not the signing sequence. */
	sessionSignerSlots?: SessionSignerSlot[]
	roleByUserId?: Record<string, "principal" | "witness" | "notary">
}

function queuedScheduleOrder(ids: string[], opts: SigningOrderOptions): string[] | null {
	if (opts.signerAdmissionMode !== "queued_1to1" || !opts.sessionSignerSlots?.length) return null
	const enpUserId = opts.enpUserId ?? ""
	const signers = ids
		.filter(id => id !== enpUserId)
		.map(id => ({
			userId: id,
			role: opts.roleByUserId?.[id] === "witness" ? ("witness" as const) : ("principal" as const),
		}))
	const ordered = orderQueuedSignersBySchedule(signers, opts.sessionSignerSlots, enpUserId)
	const enp = enpUserId && ids.includes(enpUserId) ? [enpUserId] : []
	return [...ordered.map(signer => signer.userId), ...enp]
}

/** Hybrid only: the uploader always signs first when they are one of the signers. */
export function pinnedFirstSignerId(ids: string[], opts: SigningOrderOptions): string | undefined {
	const { enpUserId, uploaderUserId, sessionMode } = opts
	if (sessionMode !== "hybrid" || !uploaderUserId || uploaderUserId === enpUserId) return undefined
	return ids.includes(uploaderUserId) ? uploaderUserId : undefined
}

/** Non-ENP signers first (selection order), then notary last. Hybrid: uploader pinned first. Queued: schedule order. */
export function buildSigningOrder(ids: string[], opts: SigningOrderOptions): string[] {
	const queued = queuedScheduleOrder(ids, opts)
	if (queued) return queued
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
	opts: SigningOrderOptions & { lockedUserIds?: ReadonlySet<string> | readonly string[] }
): string[] {
	const target = index + direction
	if (opts.signerAdmissionMode === "queued_1to1") return order
	if (target < 0 || target >= order.length) return order
	const locked = new Set(
		[opts.enpUserId, pinnedFirstSignerId(order, opts)].filter((id): id is string => Boolean(id))
	)
	if (opts.lockedUserIds) {
		for (const id of opts.lockedUserIds) locked.add(id)
	}
	if (locked.has(order[index]!) || locked.has(order[target]!)) return order
	const next = [...order]
	next[index] = order[target]!
	next[target] = order[index]!
	return buildSigningOrder(next, opts)
}

/** Pending non-notary user ids from a full order (signed prefix + notary excluded). */
export function pendingSignerUserIdsFromOrder(
	order: string[],
	args: { signedUserIds: ReadonlySet<string> | readonly string[]; enpUserId?: string }
): string[] {
	const signed = args.signedUserIds instanceof Set ? args.signedUserIds : new Set(args.signedUserIds)
	return order.filter(id => id !== args.enpUserId && !signed.has(id))
}
