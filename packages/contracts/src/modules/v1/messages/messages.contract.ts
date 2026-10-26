import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	ConversationIdSchema,
	ConversationSchema,
	DeleteMessageSchema,
	DmPeerIdSchema,
	DmPeerProfileSchema,
	DmPeerSchema,
	GetMessagesInputSchema,
	MessageListResponseSchema,
	MessageSchema,
	OpenDmConversationSchema,
	PublicMessageFilterTermSchema,
	ResolveDmPeerByEmailSchema,
	SearchDmPeersSchema,
	SendMessageSchema,
	SetConversationArchiveSchema,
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
			summary:
				"Get paginated messages for a conversation (newest page first; use before for older)",
			tags: ["Messages"],
		})
		.input(GetMessagesInputSchema)
		.output(MessageListResponseSchema),

	send: oc
		.route({
			method: "POST",
			path: "/messages",
			summary: "Send a message",
			tags: ["Messages"],
		})
		.input(SendMessageSchema)
		.output(MessageSchema),

	getFilterTerms: oc
		.route({
			method: "GET",
			path: "/messages/filter-terms",
			summary: "List active message filter terms for client-side preview",
			tags: ["Messages"],
		})
		.output(z.array(PublicMessageFilterTermSchema)),

	openConversation: oc
		.route({
			method: "POST",
			path: "/messages/conversations/open",
			summary: "Get or create a DM conversation with another user",
			tags: ["Messages"],
		})
		.input(OpenDmConversationSchema)
		.output(ConversationSchema),

	resolvePeerByEmail: oc
		.route({
			method: "POST",
			path: "/messages/peers/resolve",
			summary: "Resolve a DM peer by email",
			tags: ["Messages"],
		})
		.input(ResolveDmPeerByEmailSchema)
		.output(DmPeerSchema.nullable()),

	searchPeers: oc
		.route({
			method: "POST",
			path: "/messages/peers/search",
			summary: "Find a connected DM peer by complete email",
			tags: ["Messages"],
		})
		.input(SearchDmPeersSchema)
		.output(z.array(DmPeerSchema)),

	listSupportPeers: oc
		.route({
			method: "GET",
			path: "/messages/peers/support",
			summary: "List ENA and admin contacts available for direct messaging",
			tags: ["Messages"],
		})
		.output(z.array(DmPeerSchema)),

	getPeerProfile: oc
		.route({
			method: "POST",
			path: "/messages/peers/profile",
			summary: "Get the public profile for a DM peer",
			tags: ["Messages"],
		})
		.input(DmPeerIdSchema)
		.output(DmPeerProfileSchema.nullable()),

	markRead: oc
		.route({
			method: "POST",
			path: "/messages/conversations/{id}/read",
			summary: "Mark a DM conversation as read for the current user",
			tags: ["Messages"],
		})
		.input(ConversationIdSchema)
		.output(z.object({ ok: z.literal(true) })),

	setConversationArchive: oc
		.route({
			method: "POST",
			path: "/messages/conversations/{id}/archive",
			summary: "Archive or restore a QChat conversation (Superadmin only)",
			tags: ["Messages"],
		})
		.input(SetConversationArchiveSchema)
		.output(z.object({ ok: z.literal(true), archived: z.boolean() })),

	deleteConversation: oc
		.route({
			method: "DELETE",
			path: "/messages/conversations/{id}",
			summary: "Delete a QChat conversation (Superadmin only)",
			tags: ["Messages"],
		})
		.input(ConversationIdSchema)
		.output(z.object({ ok: z.literal(true) })),

	deleteMessage: oc
		.route({
			method: "POST",
			path: "/messages/delete",
			summary: "Delete a QChat message for self or everyone (Superadmin only)",
			tags: ["Messages"],
		})
		.input(DeleteMessageSchema)
		.output(z.object({ ok: z.literal(true), scope: z.enum(["me", "everyone"]) })),
}
