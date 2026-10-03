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
}): boolean {
	if (args.isEnp) return true
	if (args.signerAdmissionMode !== "queued_1to1") return true
	return args.queueStatus === "connecting" || args.queueStatus === "in_notarization"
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
