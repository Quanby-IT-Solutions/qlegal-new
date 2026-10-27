import type { SessionSignerQueueStatus } from "@repo/contracts"

const ACTIVE_STATUSES: SessionSignerQueueStatus[] = ["connecting", "in_notarization"]

/** Statuses that still need admission / room time. */
export const PENDING_QUEUE_STATUSES: SessionSignerQueueStatus[] = [
	"waiting",
	"next",
	"connecting",
	"in_notarization",
]

export function isActiveQueueStatus(status: SessionSignerQueueStatus): boolean {
	return ACTIVE_STATUSES.includes(status)
}

export function canReceiveLiveKitToken(args: {
	signerAdmissionMode: "shared_room" | "queued_1to1"
	isEnp: boolean
	queueStatus: SessionSignerQueueStatus | null
	/**
	 * When the signer's schedule window is open, waiting/next may join even if
	 * another signer is already connecting or in_notarization.
	 */
	scheduleWindowOpen?: boolean
}): boolean {
	if (args.isEnp) return true
	if (args.signerAdmissionMode !== "queued_1to1") return true
	if (args.queueStatus === "connecting" || args.queueStatus === "in_notarization") return true
	if (args.queueStatus === "waiting" || args.queueStatus === "next") {
		return args.scheduleWindowOpen === true
	}
	return false
}

export function orderSignersForQueue(args: {
	signerUserIds: string[]
	/** Lowest signing_order wins when present. */
	minSigningOrderByUserId: Map<string, number>
}): string[] {
	return [...new Set(args.signerUserIds)].toSorted((a, b) => {
		const orderA = args.minSigningOrderByUserId.get(a) ?? Number.MAX_SAFE_INTEGER
		const orderB = args.minSigningOrderByUserId.get(b) ?? Number.MAX_SAFE_INTEGER
		if (orderA !== orderB) return orderA - orderB
		return a.localeCompare(b)
	})
}

export function pickNextWaitingOrNext(
	entries: { id: string; status: SessionSignerQueueStatus; queueNumber: number }[]
) {
	const eligible = entries
		.filter(e => e.status === "next" || e.status === "waiting")
		.toSorted((a, b) => {
			if (a.status === "next" && b.status !== "next") return -1
			if (b.status === "next" && a.status !== "next") return 1
			return a.queueNumber - b.queueNumber
		})
	return eligible[0] ?? null
}

const MOVABLE_QUEUE_STATUSES = new Set<SessionSignerQueueStatus>(["waiting", "next"])

/**
 * Renumber signers who have not entered the room so queue order matches signing order.
 * Connecting, in-session, completed, skipped, and no-show rows keep their number and status.
 * The earliest remaining waiting signer becomes `next`.
 */
export function renumberWaitingQueueBySigningOrder<
	T extends {
		id: string
		signerUserId: string
		status: SessionSignerQueueStatus
		queueNumber: number
	},
>(rows: T[], minSigningOrderByUserId: Map<string, number>): T[] {
	const locked = rows.filter(row => !MOVABLE_QUEUE_STATUSES.has(row.status))
	const movable = rows.filter(row => MOVABLE_QUEUE_STATUSES.has(row.status))
	const sorted = [...movable].toSorted((a, b) => {
		const orderA = minSigningOrderByUserId.get(a.signerUserId) ?? Number.MAX_SAFE_INTEGER
		const orderB = minSigningOrderByUserId.get(b.signerUserId) ?? Number.MAX_SAFE_INTEGER
		if (orderA !== orderB) return orderA - orderB
		if (a.queueNumber !== b.queueNumber) return a.queueNumber - b.queueNumber
		return a.id.localeCompare(b.id)
	})
	const numbers = movable.map(row => row.queueNumber).toSorted((a, b) => a - b)
	const renumbered = sorted.map((row, index) => ({
		...row,
		queueNumber: numbers[index] ?? row.queueNumber,
		status: (index === 0 ? "next" : "waiting") as T["status"],
	}))
	return [...locked, ...renumbered]
}

export function pickFollowingForNext(
	entries: { id: string; status: SessionSignerQueueStatus; queueNumber: number }[],
	excludeId: string
) {
	return (
		entries
			.filter(e => e.id !== excludeId && e.status === "waiting")
			.toSorted((a, b) => a.queueNumber - b.queueNumber)[0] ?? null
	)
}
