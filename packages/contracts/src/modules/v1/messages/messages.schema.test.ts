import { describe, expect, it } from "vitest"

import { MessageSchema, SendMessageSchema } from "./messages.schema.js"

describe("ticket-linked message schemas", () => {
	it("accepts an optional ticket id when sending a message", () => {
		const result = SendMessageSchema.safeParse({
			conversationId: "conversation-1",
			content: "Support reply",
			ticketId: 41,
		})

		expect(result.success).toBe(true)
		if (result.success) expect(result.data.ticketId).toBe(41)
	})

	it("accepts an optional replyToMessageId when sending a message", () => {
		const result = SendMessageSchema.safeParse({
			conversationId: "conversation-1",
			content: "Following up",
			replyToMessageId: "message-9",
		})

		expect(result.success).toBe(true)
		if (result.success) expect(result.data.replyToMessageId).toBe("message-9")
	})

	it("requires nullable ticket metadata and replyTo in message responses", () => {
		const result = MessageSchema.safeParse({
			id: "message-1",
			conversationId: "conversation-1",
			senderId: "admin-1",
			senderName: "Support",
			type: "text",
			content: "Support reply",
			fileUrl: null,
			isRead: false,
			isDeletedForEveryone: false,
			ticketId: 41,
			ticketCode: "TECH-41-TICKET",
			replyTo: {
				id: "message-0",
				senderId: "client-1",
				senderName: "Ada",
				type: "text",
				content: "Need help",
				fileUrl: null,
				isDeletedForEveryone: false,
				unavailable: false,
			},
			createdAt: new Date("2026-09-14T10:00:00.000Z"),
			updatedAt: new Date("2026-09-14T10:00:00.000Z"),
		})

		expect(result.success).toBe(true)
	})

	it("accepts a null replyTo for ordinary messages", () => {
		const result = MessageSchema.safeParse({
			id: "message-2",
			conversationId: "conversation-1",
			senderId: "admin-1",
			senderName: "Support",
			type: "text",
			content: "Hello",
			fileUrl: null,
			isRead: false,
			isDeletedForEveryone: false,
			ticketId: null,
			ticketCode: null,
			replyTo: null,
			createdAt: new Date("2026-09-14T10:00:00.000Z"),
			updatedAt: new Date("2026-09-14T10:00:00.000Z"),
		})

		expect(result.success).toBe(true)
	})
})
