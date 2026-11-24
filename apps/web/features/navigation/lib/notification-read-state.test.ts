import { describe, expect, it } from "vitest"

import {
	EMPTY_READ_STATE,
	isNotificationUnread,
	markAllNotificationsRead,
	markNotificationRead,
} from "./notification-read-state"

describe("notification read state", () => {
	it("treats everything as unread until marked", () => {
		expect(isNotificationUnread({ id: "a", sortAt: 100 }, EMPTY_READ_STATE)).toBe(true)
	})

	it("Mark all as read covers what is there now, not what arrives later", () => {
		const state = markAllNotificationsRead(1_000)
		expect(isNotificationUnread({ id: "old", sortAt: 900 }, state)).toBe(false)
		expect(isNotificationUnread({ id: "new", sortAt: 1_100 }, state)).toBe(true)
	})

	it("marks one item read and forgets ids that left the bell", () => {
		const state = markNotificationRead({ readAllAt: 0, readIds: ["gone"] }, "a", ["a", "b"])
		expect(state.readIds).toEqual(["a"])
		expect(isNotificationUnread({ id: "a", sortAt: 5 }, state)).toBe(false)
		expect(isNotificationUnread({ id: "b", sortAt: 5 }, state)).toBe(true)
	})
})
