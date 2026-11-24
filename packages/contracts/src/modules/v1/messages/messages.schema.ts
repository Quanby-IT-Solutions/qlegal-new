import { z } from "zod"

import { MessageTypeEnum } from "../shared/enums.js"
import { TimestampFields } from "../shared/schemas.js"

/** Max characters for a single DM text body (API + DB). */
export const DM_MESSAGE_MAX_LENGTH = 4000

/** Default page size when loading a conversation thread. */
export const DM_MESSAGES_DEFAULT_PAGE_SIZE = 50

export const ConversationSchema = z.object({
	id: z.string(),
	participantIds: z.array(z.string()),
	participantNames: z.array(z.string()),
	/** Issue-type labels for support contacts (Tech issues / Legal / notarial), aligned with participantIds. */
	participantSupportTags: z.array(z.string().nullable()).optional(),
	/** Desk or account kind for each participant, aligned with participantIds. */
	participantKinds: z
		.array(
			z.enum([
				"ena",
				"tech",
				"client",
				"enp",
				"secretary",
				"sales",
				"accounting",
				"warehouse",
				"other",
			])
		)
		.optional(),
	participantVerified: z.array(z.boolean()),
	lastMessagePreview: z.string().nullable(),
	lastMessageAt: z.string().nullable(),
	superAdminArchivedAt: z.string().nullable(),
	superAdminDeletedAt: z.string().nullable(),
	unreadCount: z.number().int(),
	/** T-008 §6.1: `team` = the shared QLegal Tech Team thread (absent on older payloads). */
	kind: z.enum(["direct", "team"]).optional(),
	...TimestampFields,
})

/** Compact quote of the message being replied to (Messenger-style). */
export const MessageReplyToSchema = z.object({
	id: z.string(),
	senderId: z.string(),
	senderName: z.string(),
	type: MessageTypeEnum,
	content: z.string(),
	fileUrl: z.string().nullable(),
	isDeletedForEveryone: z.boolean(),
	/** True when the original row is missing (hard-deleted / broken reference). */
	unavailable: z.boolean(),
})

export const MessageSchema = z.object({
	id: z.string(),
	conversationId: z.string(),
	senderId: z.string(),
	senderName: z.string(),
	type: MessageTypeEnum,
	content: z.string(),
	fileUrl: z.string().nullable(),
	ticketId: z.number().int().nullable(),
	ticketCode: z.string().nullable(),
	isRead: z.boolean(),
	isDeletedForEveryone: z.boolean(),
	replyTo: MessageReplyToSchema.nullable(),
	/**
	 * T-008 §3.6, staff viewers only: who on the team sent it (snapshot at send time) and the
	 * attachment name the client sees. Never present for non-staff viewers.
	 */
	staffSender: z
		.object({ name: z.string(), email: z.string().nullable(), roleLabel: z.string() })
		.nullable()
		.optional(),
	customerFileName: z.string().nullable().optional(),
	...TimestampFields,
})

export const SendMessageSchema = z
	.object({
		conversationId: z.string(),
		/** Caption or filename; empty allowed when `fileUrl` is set. */
		content: z.string().max(DM_MESSAGE_MAX_LENGTH).default(""),
		type: MessageTypeEnum.default("text"),
		fileUrl: z.string().url().optional(),
		ticketId: z.coerce.number().int().positive().optional(),
		/** Optional message in the same conversation to quote as a reply. */
		replyToMessageId: z.string().min(1).optional(),
	})
	.superRefine((value, ctx) => {
		const hasText = value.content.trim().length > 0
		const hasFile = Boolean(value.fileUrl)
		if (!hasText && !hasFile) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				message: "Message content or an attachment is required",
				path: ["content"],
			})
		}
		if (hasFile && value.type === "text") {
			// Clients may omit type; send handler coerces to "file" when fileUrl is present.
		}
	})

export const ConversationIdSchema = z.object({
	id: z.coerce.string(),
})

export const SetConversationArchiveSchema = ConversationIdSchema.extend({
	archived: z.boolean(),
})

export const GetMessagesInputSchema = ConversationIdSchema.extend({
	limit: z.coerce.number().int().min(1).max(100).default(DM_MESSAGES_DEFAULT_PAGE_SIZE),
	/** Message id cursor — returns older messages before this one. */
	before: z.string().min(1).optional(),
})

export const MessageListResponseSchema = z.object({
	items: z.array(MessageSchema),
	hasMore: z.boolean(),
	nextCursor: z.string().nullable(),
})

export const PublicMessageFilterTermSchema = z.object({
	normalized: z.string(),
	action: z.enum(["mask", "block"]),
	category: z.enum(["profanity", "slur", "competitor"]),
})

export const OpenDmConversationSchema = z.object({
	peerUserId: z.string().min(1),
	/** Profile QR: allow a first chat with a listed ENP or lawyer without a prior booking. */
	source: z.enum(["profile_qr"]).optional(),
})

export const SearchDmPeersSchema = z.object({
	query: z.string().min(1).max(80),
})

export const ResolveDmPeerByEmailSchema = z.object({
	email: z.string().email(),
})

export const DmPeerSchema = z.object({
	/** For a non-staff viewer every super admin is the alias id `qlegal-tech-team` (T-009). */
	id: z.string(),
	name: z.string(),
	/** Null when a non-staff viewer looks at a staff member (T-009). */
	email: z.string().email().nullable(),
	isVerified: z.boolean(),
	existingConversationId: z.string().nullable(),
	/** e.g. Tech issues or Legal / notarial issues */
	supportTag: z.string().nullable().optional(),
})

export const DmPeerIdSchema = z.object({
	peerUserId: z.string().min(1),
})

export const DmPeerProfileSchema = z.object({
	id: z.string(),
	name: z.string(),
	/** Null when a non-staff viewer looks at a staff member (T-009). */
	email: z.string().email().nullable(),
	image: z.string().nullable(),
	role: z.enum(["ENP", "Client", "Admin", "Sales", "Accounting", "Warehouse", "User", "System"]),
	/** e.g. Tech issues, Legal / notarial, or Sales & enterprise */
	supportTag: z.string().nullable().optional(),
	isVerified: z.boolean(),
	bio: z.string().nullable(),
	/** Null for the team profile a team-thread customer sees (T-008). */
	joinedAt: z.string().nullable(),
	/** City and province, or a country fallback, for the profile-chat confirm card. */
	location: z.string().nullable().optional(),
	isOnline: z.boolean().optional(),
	legalSpecializations: z.array(z.string()).optional(),
	scAccredited: z.boolean().optional(),
	/** Notarial commission number when the peer is an ENP. */
	commissionNo: z.string().nullable().optional(),
})

export type Conversation = z.infer<typeof ConversationSchema>
export type MessageReplyTo = z.infer<typeof MessageReplyToSchema>
export type Message = z.infer<typeof MessageSchema>
export type MessageListResponse = z.infer<typeof MessageListResponseSchema>
export type PublicMessageFilterTerm = z.infer<typeof PublicMessageFilterTermSchema>
export type GetMessagesInput = z.infer<typeof GetMessagesInputSchema>
export type SendMessage = z.infer<typeof SendMessageSchema>
export type DmPeer = z.infer<typeof DmPeerSchema>
export type DmPeerProfile = z.infer<typeof DmPeerProfileSchema>
export type SearchDmPeersInput = z.infer<typeof SearchDmPeersSchema>
