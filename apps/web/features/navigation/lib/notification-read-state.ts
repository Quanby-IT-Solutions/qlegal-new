import type { NotificationReadState } from "@repo/contracts"

/**
 * Which bell items this person has already seen.
 *
 * The bell is built from live data — an open upload stays "to claim" until someone claims it
 * — so "read" can't come from the items themselves. It is the viewer's own mark instead:
 * everything up to `readAllAt`, plus any item opened one by one since. The server keeps it
 * (`notification_read_states`); these helpers apply the same marks locally so the badge
 * updates before the request returns.
 */
export type { NotificationReadState }

export const EMPTY_READ_STATE: NotificationReadState = { readAllAt: 0, readIds: [] }

type ReadableItem = { id: string; sortAt: number }

export function isNotificationUnread(item: ReadableItem, state: NotificationReadState): boolean {
	return item.sortAt > state.readAllAt && !state.readIds.includes(item.id)
}

export function markAllNotificationsRead(now: number = Date.now()): NotificationReadState {
	return { readAllAt: now, readIds: [] }
}

/** Mark one item read, forgetting ids no longer in the bell so the list can't grow forever. */
export function markNotificationRead(
	state: NotificationReadState,
	id: string,
	currentIds: string[]
): NotificationReadState {
	const live = new Set(currentIds)
	const readIds = [...new Set([...state.readIds, id])].filter(readId => live.has(readId))
	return { readAllAt: state.readAllAt, readIds }
}
