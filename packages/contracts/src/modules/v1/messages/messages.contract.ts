import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	ConversationIdSchema,
	ConversationSchema,
	MessageSchema,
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
}
