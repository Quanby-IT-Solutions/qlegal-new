import { describe, expect, it, vi } from "vitest"

import { pendingTicketHandoffFromRoute, sendTextWithTicketHandoff } from "./ticket-message-handoff"

describe("ticket message handoff", () => {
	it("attaches the ticket only to the first text message and clears it after success", async () => {
		const send = vi.fn().mockResolvedValue(undefined)
		const pending = pendingTicketHandoffFromRoute({
			ticketIdParam: "41",
			handoffConversationId: "conversation-1",
			selectedConversationId: "conversation-1",
		})

		const afterFirstText = await sendTextWithTicketHandoff({
			send,
			pending,
			message: {
				conversationId: "conversation-1",
				content: "I can help with this.",
				type: "text",
			},
		})
		const afterSecondText = await sendTextWithTicketHandoff({
			send,
			pending: afterFirstText,
			message: {
				conversationId: "conversation-1",
				content: "Here is the next step.",
				type: "text",
			},
		})

		expect(send).toHaveBeenNthCalledWith(1, {
			conversationId: "conversation-1",
			content: "I can help with this.",
			type: "text",
			ticketId: 41,
		})
		expect(send).toHaveBeenNthCalledWith(2, {
			conversationId: "conversation-1",
			content: "Here is the next step.",
			type: "text",
		})
		expect(afterFirstText).toBeNull()
		expect(afterSecondText).toBeNull()
	})

	it("retains the handoff when its first text send fails so it can be retried", async () => {
		const send = vi.fn().mockRejectedValue(new Error("Network unavailable"))
		const pending = pendingTicketHandoffFromRoute({
			ticketIdParam: "41",
			handoffConversationId: "conversation-1",
			selectedConversationId: "conversation-1",
		})

		await expect(
			sendTextWithTicketHandoff({
				send,
				pending,
				message: {
					conversationId: "conversation-1",
					content: "Retry this support reply.",
					type: "text",
				},
			})
		).rejects.toThrow("Network unavailable")

		expect(pending).toEqual({ ticketId: 41, conversationId: "conversation-1" })
		expect(send).toHaveBeenCalledWith({
			conversationId: "conversation-1",
			content: "Retry this support reply.",
			type: "text",
			ticketId: 41,
		})
	})

	it("clears a handoff when the ticket, intended conversation, or selected conversation is invalid", () => {
		expect(
			pendingTicketHandoffFromRoute({
				ticketIdParam: "not-a-ticket",
				handoffConversationId: "conversation-1",
				selectedConversationId: "conversation-1",
			})
		).toBeNull()
		expect(
			pendingTicketHandoffFromRoute({
				ticketIdParam: "41",
				handoffConversationId: "conversation-1",
				selectedConversationId: null,
			})
		).toBeNull()
		expect(
			pendingTicketHandoffFromRoute({
				ticketIdParam: "41",
				handoffConversationId: "conversation-1",
				selectedConversationId: "conversation-2",
			})
		).toBeNull()
	})
})
