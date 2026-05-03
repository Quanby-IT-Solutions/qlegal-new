import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	ConversationIdSchema,
	ConversationSchema,
	MessageSchema,
	OpenDmConversationSchema,
	SendMessageSchema,
} from "./messages.schema.js"

export const messagesContract = {
	listConversations: oc
		.route({
			method: "GET",
			path: "/messages/conversations",
			summary: "List conversations",
			tags: ["Messages"],
		})
		.output(z.array(ConversationSchema)),

	getMessages: oc
		.route({
			method: "GET",
			path: "/messages/conversations/{id}",
			summary: "Get messages for a conversation",
			tags: ["Messages"],
		})
		.input(ConversationIdSchema)
		.output(z.array(MessageSchema)),

	send: oc
		.route({
			method: "POST",
			path: "/messages",
			summary: "Send a message",
			tags: ["Messages"],
		})
		.input(SendMessageSchema)
		.output(MessageSchema),

	openConversation: oc
		.route({
			method: "POST",
			path: "/messages/conversations/open",
			summary: "Get or create a DM conversation with another user",
			tags: ["Messages"],
		})
		.input(OpenDmConversationSchema)
		.output(ConversationSchema),

	markRead: oc
		.route({
			method: "POST",
			path: "/messages/conversations/{id}/read",
			summary: "Mark a DM conversation as read for the current user",
			tags: ["Messages"],
		})
		.input(ConversationIdSchema)
		.output(z.object({ ok: z.literal(true) })),
}
