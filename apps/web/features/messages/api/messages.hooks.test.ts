import { describe, expect, it } from "vitest"

import type { Message, MessageListResponse } from "@repo/contracts"

import { flattenMessagePages } from "./messages.hooks"

function message(id: string): Message {
	return {
		id,
		conversationId: "c1",
		senderId: "u1",
		senderName: "Ada",
		type: "text",
		content: id,
		fileUrl: null,
		ticketId: null,
		ticketCode: null,
		isRead: true,
		isDeletedForEveryone: false,
		replyTo: null,
		createdAt: new Date("2026-08-19T00:00:00.000Z"),
		updatedAt: new Date("2026-08-19T00:00:00.000Z"),
	}
}

function page(ids: string[], hasMore = false): MessageListResponse {
	return {
		items: ids.map(message),
		hasMore,
		nextCursor: hasMore ? (ids[0] ?? null) : null,
	}
}

describe("flattenMessagePages", () => {
	it("returns an empty list when infinite-query data is missing", () => {
		expect(flattenMessagePages(undefined)).toEqual([])
		expect(flattenMessagePages({ pages: [], pageParams: [] })).toEqual([])
	})

	it("does not throw when query data is not paginated", () => {
		expect(flattenMessagePages({} as never)).toEqual([])
		expect(flattenMessagePages({ pages: [{ items: null }] } as never)).toEqual([])
	})

	it("flattens older pages before newer ones", () => {
		const thread = flattenMessagePages({
			pages: [page(["m3", "m4"]), page(["m1", "m2"], true)],
			pageParams: [null, "m3"],
		})
		expect(thread.map(item => item.id)).toEqual(["m1", "m2", "m3", "m4"])
	})
})
