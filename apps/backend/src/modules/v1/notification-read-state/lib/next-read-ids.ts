import { NOTIFICATION_READ_IDS_MAX } from "@repo/contracts"

/**
 * The ids to keep after reading `id`: those still in the bell, newest read last, capped.
 *
 * Reads for items that have left the bell are dropped so the row cannot
 * grow without bound.
 */
export function nextReadIds(previous: string[], id: string, currentIds: string[]): string[] {
	const live = new Set([...currentIds, id])
	const kept = previous.filter(readId => readId !== id && live.has(readId))
	return [...kept, id].slice(-NOTIFICATION_READ_IDS_MAX)
}
