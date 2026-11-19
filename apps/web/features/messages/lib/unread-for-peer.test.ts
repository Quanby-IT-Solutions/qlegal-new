import { describe, expect, it } from "vitest"

import type { Conversation } from "@repo/contracts"

import { formatUnreadBadgeCount, unreadCountForPeer } from "./unread-for-peer"

function conversation(id: string, participantIds: string[], unreadCount: number): Conversation {
	return { id, participantIds, unreadCount } as unknown as Conversation
}

describe("unreadCountForPeer", () => {
	const conversations = [
		conversation("c1", ["me", "enp_1"], 3),
		conversation("c2", ["me", "client_1"], 2),
		conversation("c3", ["me", "enp_2"], 0),
	]

	it("counts only the thread whose participants include the peer", () => {
		expect(unreadCountForPeer(conversations, "enp_1")).toBe(3)
		expect(unreadCountForPeer(conversations, "client_1")).toBe(2)
	})

	it("sums every thread with the peer", () => {
		const withDuplicate = [...conversations, conversation("c4", ["enp_1", "me"], 4)]
		expect(unreadCountForPeer(withDuplicate, "enp_1")).toBe(7)
	})

	it("is 0 when there is no conversation with the peer yet", () => {
		expect(unreadCountForPeer(conversations, "someone_else")).toBe(0)
		expect(unreadCountForPeer(conversations, "enp_2")).toBe(0)
	})

	it("is 0 without a peer or without loaded conversations", () => {
		expect(unreadCountForPeer(conversations, null)).toBe(0)
		expect(unreadCountForPeer(conversations, undefined)).toBe(0)
		expect(unreadCountForPeer(conversations, "")).toBe(0)
		expect(unreadCountForPeer(undefined, "enp_1")).toBe(0)
		expect(unreadCountForPeer(null, "enp_1")).toBe(0)
	})

	it("ignores missing or negative counts", () => {
		const odd = [
			conversation("c1", ["me", "enp_1"], Number.NaN),
			conversation("c2", ["me", "enp_1"], -2),
			conversation("c3", ["me", "enp_1"], 1),
		]
		expect(unreadCountForPeer(odd, "enp_1")).toBe(1)
	})
})

describe("formatUnreadBadgeCount", () => {
	it("caps the label at 9+ like the sidebar badge", () => {
		expect(formatUnreadBadgeCount(1)).toBe("1")
		expect(formatUnreadBadgeCount(9)).toBe("9")
		expect(formatUnreadBadgeCount(10)).toBe("9+")
		expect(formatUnreadBadgeCount(42)).toBe("9+")
	})

	// T-009 L3: desks reach clients under one alias id. The server returns one conversation per
	// desk with the group's unread total; if an older payload still has two threads with the
	// same alias, the badge counts both (it never drops one).
	it("counts a desk alias thread, and sums duplicate threads with the same alias", () => {
		const team = [conversation("t1", ["me", "qlegal-tech-team"], 2)]
		expect(unreadCountForPeer(team, "qlegal-tech-team")).toBe(2)
		const duplicated = [...team, conversation("t2", ["qlegal-tech-team", "me"], 1)]
		expect(unreadCountForPeer(duplicated, "qlegal-tech-team")).toBe(3)
		expect(unreadCountForPeer(duplicated, "qlegal-sales-desk")).toBe(0)
	})
})
