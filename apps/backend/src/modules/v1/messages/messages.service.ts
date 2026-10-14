import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import {
	and,
	count,
	desc,
	eq,
	gt,
	ilike,
	inArray,
	isNull,
	lt,
	ne,
	or,
	sql,
	type SQL,
} from "drizzle-orm"

import { DM_MESSAGES_DEFAULT_PAGE_SIZE, formatTicketCode } from "@repo/contracts"
import {
	appointments,
	clientProfiles,
	dmConversations,
	dmMessages,
	documentReviewRequests,
	enpProfiles,
	tickets,
	users,
} from "@repo/db/schema"

import { ContentFilterService } from "@/common/content-filter/content-filter.service"
import { db } from "@/common/database/database.client"
import {
	buildDocumentPasswordDmBody,
	QUANBY_LEGAL_SYSTEM_SENDER,
	type NotarizationModeLabel,
} from "@/utils/quanby-legal-document-password-message"
import {
	getOrCreateQuanbyLegalSystemUserId,
	isQuanbyLegalSystemUserId,
	QUANBY_LEGAL_SYSTEM_USER_ID,
} from "@/utils/quanby-legal-system-user"

import { EventsService } from "../events/events.service"
import {
	assertClientEnaDmAllowed,
	isClientEnaDmPair,
	resolveDmParticipantKind,
} from "./lib/assert-client-ena-dm-allowed"
import { resolveSupportPeerDisplayName, resolveSupportPeerTag } from "./lib/support-peer-display"

const MESSAGE_BLOCKED_ERROR_CODE = "MESSAGE_BLOCKED"
const DEFAULT_PLATFORM_ID = "qlegal"

/** Support roles a client may always find (they can message these without a prior relationship). */
const CLIENT_SEARCHABLE_SUPPORT_ROLES = ["super_admin", "sales", "accounting", "warehouse"] as const

function sortedUserPair(a: string, b: string): [string, string] {
	return a < b ? [a, b] : [b, a]
}

function convKeyFor(a: string, b: string): string {
	const [l, h] = sortedUserPair(a, b)
	return `${l}:${h}`
}

@Injectable()
export class MessagesService {
	constructor(
		private readonly events: EventsService,
		private readonly contentFilter: ContentFilterService
	) {}

	getFilterTerms() {
		return this.contentFilter.getActiveTerms()
	}

	private async unreadCountFor(
		conversationId: string,
		viewerUserId: string,
		conv: typeof dmConversations.$inferSelect
	): Promise<number> {
		const lastReadAt =
			viewerUserId === conv.lowUserId ? conv.lowUserLastReadAt : conv.highUserLastReadAt
		const since = lastReadAt ?? new Date(0)
		const [row] = await db
			.select({ n: count() })
			.from(dmMessages)
			.where(
				and(
					eq(dmMessages.conversationId, conversationId),
					or(
						ne(dmMessages.senderUserId, viewerUserId),
						eq(dmMessages.type, "system"),
						eq(dmMessages.type, "notification")
					),
					gt(dmMessages.createdAt, since)
				)
			)
		return Number(row?.n ?? 0)
	}

	private systemMessageSenderName(type: (typeof dmMessages.$inferSelect)["type"]): string | null {
		return type === "system" || type === "notification" ? QUANBY_LEGAL_SYSTEM_SENDER : null
	}

	private async ensureConversationForUsers(
		userA: string,
		userB: string,
		platformId = DEFAULT_PLATFORM_ID
	): Promise<typeof dmConversations.$inferSelect> {
		const key = convKeyFor(userA, userB)
		const [existing] = await db
			.select()
			.from(dmConversations)
			.where(and(eq(dmConversations.convKey, key), eq(dmConversations.platformId, platformId)))
			.limit(1)
		if (existing) return existing

		const now = new Date()
		const [low, high] = sortedUserPair(userA, userB)
		const [inserted] = await db
			.insert(dmConversations)
			.values({
				platformId,
				convKey: key,
				lowUserId: low,
				highUserId: high,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!inserted) throw new Error("Failed to create DM conversation")
		return inserted
	}

	async postDocumentPasswordSystemMessage(args: {
		enpUserId: string
		principalUserId: string | null
		documentTitle: string
		documentPassword: string
		notarizationMode?: NotarizationModeLabel | null
		isPreSigned?: boolean | null
	}): Promise<boolean> {
		const enpUserId = args.enpUserId.trim()
		const principalUserId = args.principalUserId?.trim() || ""
		const documentPassword = args.documentPassword.trim()
		if (!documentPassword) return false

		const systemUserId = await getOrCreateQuanbyLegalSystemUserId()
		const content = buildDocumentPasswordDmBody(args.documentTitle, documentPassword, {
			notarizationMode: args.notarizationMode,
			isPreSigned: args.isPreSigned,
		})

		const recipients = new Set<string>()
		if (enpUserId) recipients.add(enpUserId)
		if (principalUserId) recipients.add(principalUserId)

		let posted = false
		for (const recipientUserId of recipients) {
			if (!recipientUserId || recipientUserId === systemUserId) continue
			const delivered = await this.postQuanbyLegalSystemDm({
				systemUserId,
				recipientUserId,
				content,
			})
			posted = posted || delivered
		}

		return posted
	}

	/** System DM with the commission hearing lobby link (Quanby Legal chat parity). */
	async postCommissionHearingInviteSystemMessage(args: {
		applicantUserId: string
		enaName: string
		lobbyUrl: string
		scheduledAtLabel?: string | null
		/** `scheduled` = ENA just booked the hearing; `join` = session open / invite to enter. */
		kind?: "scheduled" | "join"
	}): Promise<boolean> {
		const recipientUserId = args.applicantUserId.trim()
		const lobbyUrl = args.lobbyUrl.trim()
		if (!recipientUserId || !lobbyUrl) return false

		const systemUserId = await getOrCreateQuanbyLegalSystemUserId()
		if (recipientUserId === systemUserId) return false

		const when = args.scheduledAtLabel?.trim()
		const kind = args.kind ?? "join"
		const title =
			kind === "scheduled"
				? "Commission summary hearing scheduled"
				: "Commission summary hearing invite"
		const lead =
			kind === "scheduled"
				? `${args.enaName.trim() || "Your Electronic Notary Administrator"} scheduled your virtual summary hearing.`
				: `${args.enaName.trim() || "Your Electronic Notary Administrator"} invited you to join your virtual summary hearing.`
		const content = [
			title,
			"",
			lead,
			when ? `Scheduled for: ${when}` : "The hearing session is open — join when you are ready.",
			"",
			"Open the lobby, complete identity and location checks, then enter the hearing:",
			lobbyUrl,
		].join("\n")

		return this.postQuanbyLegalSystemDm({
			systemUserId,
			recipientUserId,
			content,
		})
	}

	/**
	 * One-time welcome notification DM (Quanby Legal system chat).
	 * Called after MFA success or MFA-free login; content dedupe keeps it one-shot.
	 * Returns true only when a new DM was inserted (caller may then send welcome email).
	 */
	async postWelcomeSystemMessage(recipientUserId: string): Promise<boolean> {
		const userId = recipientUserId.trim()
		if (!userId) return false

		const systemUserId = await getOrCreateQuanbyLegalSystemUserId()
		if (userId === systemUserId) return false

		// Fixed body so content-based dedupe keeps this one-shot across retries.
		const content = [
			"Welcome to Quanby Legal",
			"",
			"Thank you for signing up. Your account is ready — you can book notarization sessions, manage documents, and more from your dashboard.",
		].join("\n")

		return this.postQuanbyLegalSystemDm({
			systemUserId,
			recipientUserId: userId,
			content,
		})
	}

	/**
	 * Sends a normal (non-system) DM from one user to another, creating the
	 * conversation if needed. Used when an ENP should message a principal from
	 * their own chat account (e.g. IEN signing links).
	 */
	async sendDirectTextMessage(args: {
		senderUserId: string
		recipientUserId: string
		content: string
		platformId?: string
	}): Promise<boolean> {
		const senderUserId = args.senderUserId.trim()
		const recipientUserId = args.recipientUserId.trim()
		const content = args.content.trim()
		if (!senderUserId || !recipientUserId || !content) return false
		if (senderUserId === recipientUserId) return false
		if (isQuanbyLegalSystemUserId(senderUserId) || isQuanbyLegalSystemUserId(recipientUserId)) {
			return false
		}

		const recipientPlatformId = await this.platformOfUser(recipientUserId)
		if (recipientPlatformId === null) return false
		// Callers name two users, not a platform: the conversation is on the recipient's.
		const platformId = args.platformId ?? recipientPlatformId
		if (platformId !== recipientPlatformId) return false

		const conv = await this.ensureConversationForUsers(senderUserId, recipientUserId, platformId)
		await this.sendMessage(
			senderUserId,
			{
				conversationId: conv.id,
				content,
				type: "text",
			},
			platformId
		)
		return true
	}

	/** A user's platform, or null when the user does not exist or is deleted. */
	private async platformOfUser(userId: string): Promise<string | null> {
		const [row] = await db
			.select({ platformId: users.platformId })
			.from(users)
			.where(and(eq(users.id, userId), isNull(users.deletedAt)))
			.limit(1)
		return row?.platformId ?? null
	}

	private async postQuanbyLegalSystemDm(args: {
		systemUserId: string
		recipientUserId: string
		content: string
	}): Promise<boolean> {
		// The recipient lists conversations on their own platform, so the notice must live there.
		const platformId = (await this.platformOfUser(args.recipientUserId)) ?? DEFAULT_PLATFORM_ID
		const conv = await this.ensureConversationForUsers(
			args.systemUserId,
			args.recipientUserId,
			platformId
		)

		const [existing] = await db
			.select({ id: dmMessages.id })
			.from(dmMessages)
			.where(
				and(
					eq(dmMessages.conversationId, conv.id),
					eq(dmMessages.senderUserId, args.systemUserId),
					eq(dmMessages.type, "notification"),
					eq(dmMessages.content, args.content)
				)
			)
			.limit(1)
		if (existing) return false

		const now = new Date()
		const [inserted] = await db
			.insert(dmMessages)
			.values({
				conversationId: conv.id,
				senderUserId: args.systemUserId,
				type: "notification",
				content: args.content,
				fileUrl: null,
				createdAt: now,
			})
			.returning()
		if (!inserted) return false

		const preview = args.content.length > 100 ? `${args.content.slice(0, 100)}…` : args.content
		await db
			.update(dmConversations)
			.set({
				lastMessagePreview: preview,
				lastMessageAt: now,
				updatedAt: now,
			})
			.where(eq(dmConversations.id, conv.id))

		const dto = {
			id: inserted.id,
			conversationId: conv.id,
			senderId: args.systemUserId,
			senderName: QUANBY_LEGAL_SYSTEM_SENDER,
			type: inserted.type,
			content: inserted.content,
			fileUrl: null,
			ticketId: null,
			ticketCode: null,
			isRead: false,
			createdAt: inserted.createdAt.toISOString(),
			updatedAt: inserted.createdAt.toISOString(),
		}

		this.events.emitToDm(conv.id, "dm:message", dto)
		for (const participantId of [conv.lowUserId, conv.highUserId]) {
			this.events.emitToUser(participantId, "dm:conversation-updated", {
				conversationId: conv.id,
				lastMessagePreview: preview,
				lastMessageAt: now.toISOString(),
			})
		}

		return true
	}

	private async mapConversation(
		conv: typeof dmConversations.$inferSelect,
		viewerUserId: string,
		names: Map<string, string>,
		verifiedByUserId: Map<string, boolean>,
		supportTagsByUserId: Map<string, string | null>
	): Promise<{
		id: string
		participantIds: string[]
		participantNames: string[]
		participantSupportTags: (string | null)[]
		participantVerified: boolean[]
		lastMessagePreview: string | null
		lastMessageAt: string | null
		unreadCount: number
		createdAt: string
		updatedAt: string
	}> {
		const unreadCount = await this.unreadCountFor(conv.id, viewerUserId, conv)
		return {
			id: conv.id,
			participantIds: [conv.lowUserId, conv.highUserId],
			participantNames: [names.get(conv.lowUserId) ?? "User", names.get(conv.highUserId) ?? "User"],
			participantSupportTags: [
				supportTagsByUserId.get(conv.lowUserId) ?? null,
				supportTagsByUserId.get(conv.highUserId) ?? null,
			],
			participantVerified: [
				verifiedByUserId.get(conv.lowUserId) ?? false,
				verifiedByUserId.get(conv.highUserId) ?? false,
			],
			lastMessagePreview: conv.lastMessagePreview ?? null,
			lastMessageAt: conv.lastMessageAt?.toISOString() ?? null,
			unreadCount,
			createdAt: conv.createdAt.toISOString(),
			updatedAt: conv.updatedAt.toISOString(),
		}
	}

	private mapDmPeer(
		peer: {
			id: string
			name: string
			email: string
			platformRole: (typeof users.$inferSelect)["platformRole"] | null
			clientIdentityStatus: string | null
			enpIdentityStatus: string | null
		},
		existingConversationId: string | null,
		options: { includeEmail?: boolean; platformId?: string } = {}
	) {
		const { includeEmail = true, platformId = DEFAULT_PLATFORM_ID } = options
		return {
			id: peer.id,
			name: resolveSupportPeerDisplayName(peer.platformRole, peer.name, platformId),
			// Absent (not blank) when withheld, so a client never receives another user's address.
			...(includeEmail ? { email: peer.email } : {}),
			isVerified: Boolean(
				peer.clientIdentityStatus === "verified" || peer.enpIdentityStatus === "verified"
			),
			existingConversationId,
			supportTag: resolveSupportPeerTag(peer.platformRole),
		}
	}

	private async getUsersMeta(userIds: string[], platformId = DEFAULT_PLATFORM_ID) {
		if (userIds.length === 0) {
			return {
				namesByUserId: new Map<string, string>(),
				verifiedByUserId: new Map<string, boolean>(),
				supportTagsByUserId: new Map<string, string | null>(),
			}
		}

		const rows = await db
			.select({
				id: users.id,
				name: users.name,
				platformRole: users.platformRole,
				emailVerified: users.emailVerified,
				clientIdentityStatus: clientProfiles.identityStatus,
				enpIdentityStatus: enpProfiles.identityStatus,
				enpCertificateStatus: enpProfiles.certificateStatus,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(inArray(users.id, userIds))

		const namesByUserId = new Map(
			rows.map(row => [
				row.id,
				isQuanbyLegalSystemUserId(row.id)
					? QUANBY_LEGAL_SYSTEM_SENDER
					: resolveSupportPeerDisplayName(row.platformRole, row.name, platformId),
			])
		)
		const supportTagsByUserId = new Map(
			rows.map(row => [row.id, resolveSupportPeerTag(row.platformRole)])
		)
		const verifiedByUserId = new Map(
			rows.map(row => [
				row.id,
				Boolean(row.clientIdentityStatus === "verified" || row.enpIdentityStatus === "verified"),
			])
		)

		return { namesByUserId, verifiedByUserId, supportTagsByUserId }
	}

	async listConversations(viewerUserId: string, platformId = DEFAULT_PLATFORM_ID) {
		const rows = await db
			.select()
			.from(dmConversations)
			.where(
				and(
					eq(dmConversations.platformId, platformId),
					or(
						eq(dmConversations.lowUserId, viewerUserId),
						eq(dmConversations.highUserId, viewerUserId)
					)
				)
			)
			.orderBy(desc(dmConversations.lastMessageAt), desc(dmConversations.updatedAt))

		const viewerKind = await resolveDmParticipantKind(viewerUserId)
		const peerIds = [
			...new Set(
				rows.map(row => (row.lowUserId === viewerUserId ? row.highUserId : row.lowUserId))
			),
		]
		const peerKinds = await Promise.all(
			peerIds.map(async id => [id, await resolveDmParticipantKind(id)] as const)
		)
		const peerKindById = new Map(peerKinds)
		const visibleRows = rows.filter(row => {
			const peerId = row.lowUserId === viewerUserId ? row.highUserId : row.lowUserId
			const peerKind = peerKindById.get(peerId) ?? "other"
			return !isClientEnaDmPair(viewerKind, peerKind)
		})
		const allowedRows: typeof rows = []
		for (const row of visibleRows) {
			const peerId = row.lowUserId === viewerUserId ? row.highUserId : row.lowUserId
			try {
				await assertClientEnaDmAllowed(viewerUserId, peerId)
				allowedRows.push(row)
			} catch {
				// Existing conversations remain in the database, but hidden once access is revoked.
			}
		}

		const userIds = new Set<string>()
		for (const r of allowedRows) {
			userIds.add(r.lowUserId)
			userIds.add(r.highUserId)
		}
		if ([...userIds].some(id => isQuanbyLegalSystemUserId(id))) {
			await getOrCreateQuanbyLegalSystemUserId()
		}
		const { namesByUserId, verifiedByUserId, supportTagsByUserId } = await this.getUsersMeta(
			[...userIds],
			platformId
		)

		return Promise.all(
			allowedRows.map(row =>
				this.mapConversation(
					row,
					viewerUserId,
					namesByUserId,
					verifiedByUserId,
					supportTagsByUserId
				)
			)
		)
	}

	async getMessages(
		viewerUserId: string,
		conversationId: string,
		options: { limit?: number; before?: string } = {},
		platformId = DEFAULT_PLATFORM_ID
	) {
		const [conv] = await db
			.select()
			.from(dmConversations)
			.where(
				and(eq(dmConversations.id, conversationId), eq(dmConversations.platformId, platformId))
			)
			.limit(1)
		if (!conv) throw new NotFoundException(`Conversation ${conversationId} not found`)
		if (conv.lowUserId !== viewerUserId && conv.highUserId !== viewerUserId) {
			throw new ForbiddenException("You are not a participant in this conversation")
		}
		const peerUserId = conv.lowUserId === viewerUserId ? conv.highUserId : conv.lowUserId
		await assertClientEnaDmAllowed(viewerUserId, peerUserId)

		const limit = Math.min(options.limit ?? DM_MESSAGES_DEFAULT_PAGE_SIZE, 100)
		let beforeCreatedAt: Date | null = null
		let beforeId: string | null = null

		if (options.before) {
			const [cursor] = await db
				.select({ createdAt: dmMessages.createdAt, id: dmMessages.id })
				.from(dmMessages)
				.where(
					and(eq(dmMessages.id, options.before), eq(dmMessages.conversationId, conversationId))
				)
				.limit(1)
			if (cursor) {
				beforeCreatedAt = cursor.createdAt
				beforeId = cursor.id
			}
		}

		const whereParts = [eq(dmMessages.conversationId, conversationId)]
		if (beforeCreatedAt && beforeId) {
			whereParts.push(
				or(
					lt(dmMessages.createdAt, beforeCreatedAt),
					and(eq(dmMessages.createdAt, beforeCreatedAt), lt(dmMessages.id, beforeId))
				)!
			)
		}

		const rows = await db
			.select()
			.from(dmMessages)
			.where(and(...whereParts))
			.orderBy(desc(dmMessages.createdAt), desc(dmMessages.id))
			.limit(limit + 1)

		const hasMore = rows.length > limit
		const pageRows = hasMore ? rows.slice(0, limit) : rows
		const chronological = [...pageRows].reverse()
		const ticketIds = [
			...new Set(
				chronological.flatMap(message => (message.ticketId === null ? [] : [message.ticketId]))
			),
		]
		const linkedTickets =
			ticketIds.length === 0
				? []
				: await db
						.select({ id: tickets.id, category: tickets.category })
						.from(tickets)
						.where(inArray(tickets.id, ticketIds))
		const ticketCodeById = new Map(
			linkedTickets.map(ticket => [ticket.id, formatTicketCode(ticket.category, ticket.id)])
		)

		const senderIds = [...new Set(chronological.map(m => m.senderUserId))]
		const senders =
			senderIds.length === 0
				? []
				: await db
						.select({ id: users.id, name: users.name, platformRole: users.platformRole })
						.from(users)
						.where(inArray(users.id, senderIds))
		const senderNames = new Map(
			senders.map(s => [
				s.id,
				isQuanbyLegalSystemUserId(s.id)
					? QUANBY_LEGAL_SYSTEM_SENDER
					: resolveSupportPeerDisplayName(s.platformRole, s.name, platformId),
			])
		)

		const myReadThrough =
			(viewerUserId === conv.lowUserId ? conv.lowUserLastReadAt : conv.highUserLastReadAt) ??
			new Date(0)
		const peerReadThrough =
			(viewerUserId === conv.lowUserId ? conv.highUserLastReadAt : conv.lowUserLastReadAt) ??
			new Date(0)

		const items = chronological.map(m => ({
			id: m.id,
			conversationId,
			senderId: m.senderUserId,
			senderName: this.systemMessageSenderName(m.type) ?? senderNames.get(m.senderUserId) ?? "User",
			type: m.type,
			content: m.content,
			fileUrl: m.fileUrl ?? null,
			ticketId: m.ticketId ?? null,
			ticketCode: m.ticketId === null ? null : (ticketCodeById.get(m.ticketId) ?? null),
			isRead:
				m.type === "system" || m.type === "notification"
					? m.createdAt <= myReadThrough
					: m.senderUserId === viewerUserId
						? m.createdAt <= peerReadThrough
						: m.createdAt <= myReadThrough,
			createdAt: m.createdAt.toISOString(),
			updatedAt: m.createdAt.toISOString(),
		}))

		return {
			items,
			hasMore,
			nextCursor: hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null,
		}
	}

	async openConversation(
		viewerUserId: string,
		peerUserId: string,
		platformId = DEFAULT_PLATFORM_ID
	) {
		if (viewerUserId === peerUserId) {
			throw new ORPCError("BAD_REQUEST", { message: "Cannot open a conversation with yourself" })
		}
		if (isQuanbyLegalSystemUserId(peerUserId)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Quanby Legal system messages appear automatically when documents are ready",
			})
		}
		await assertClientEnaDmAllowed(viewerUserId, peerUserId)
		const [peer] = await db
			.select({ id: users.id })
			.from(users)
			.where(
				and(eq(users.id, peerUserId), eq(users.platformId, platformId), isNull(users.deletedAt))
			)
			.limit(1)
		if (!peer) throw new NotFoundException("Peer user not found")

		const key = convKeyFor(viewerUserId, peerUserId)
		const [existing] = await db
			.select()
			.from(dmConversations)
			.where(and(eq(dmConversations.convKey, key), eq(dmConversations.platformId, platformId)))
			.limit(1)
		const now = new Date()
		let conv = existing
		if (!conv) {
			const [low, high] = sortedUserPair(viewerUserId, peerUserId)
			const [inserted] = await db
				.insert(dmConversations)
				.values({
					platformId,
					convKey: key,
					lowUserId: low,
					highUserId: high,
					createdAt: now,
					updatedAt: now,
				})
				.returning()
			conv = inserted!
		}

		const { namesByUserId, verifiedByUserId, supportTagsByUserId } = await this.getUsersMeta(
			[conv.lowUserId, conv.highUserId],
			platformId
		)
		return this.mapConversation(
			conv,
			viewerUserId,
			namesByUserId,
			verifiedByUserId,
			supportTagsByUserId
		)
	}

	async resolvePeerByEmail(viewerUserId: string, email: string, platformId = DEFAULT_PLATFORM_ID) {
		const normalized = email.trim().toLowerCase()
		if (!normalized) return null

		const [peer] = await db
			.select({
				id: users.id,
				name: users.name,
				email: users.email,
				platformRole: users.platformRole,
				emailVerified: users.emailVerified,
				clientIdentityStatus: clientProfiles.identityStatus,
				enpIdentityStatus: enpProfiles.identityStatus,
				enpCertificateStatus: enpProfiles.certificateStatus,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(
				and(
					sql`lower(${users.email}) = ${normalized}`,
					eq(users.platformId, platformId),
					isNull(users.deletedAt),
					ne(users.id, viewerUserId),
					ne(users.id, QUANBY_LEGAL_SYSTEM_USER_ID)
				)
			)
			.limit(1)

		if (!peer) return null
		if (isQuanbyLegalSystemUserId(peer.id)) return null

		try {
			await assertClientEnaDmAllowed(viewerUserId, peer.id)
		} catch {
			return null
		}

		const [existingConversation] = await db
			.select({ id: dmConversations.id })
			.from(dmConversations)
			.where(
				and(
					eq(dmConversations.convKey, convKeyFor(viewerUserId, peer.id)),
					eq(dmConversations.platformId, platformId)
				)
			)
			.limit(1)

		return this.mapDmPeer(peer, existingConversation?.id ?? null, { platformId })
	}

	/**
	 * Users a client already has a working relationship with: an existing DM, or an
	 * appointment / document review request that names them as the ENP. Used to scope
	 * a client's peer search so it cannot walk the user table.
	 */
	private async listRelatedPeerIds(viewerUserId: string, platformId: string): Promise<string[]> {
		const [conversationRows, appointmentRows, reviewRows] = await Promise.all([
			db
				.select({ low: dmConversations.lowUserId, high: dmConversations.highUserId })
				.from(dmConversations)
				.where(
					and(
						eq(dmConversations.platformId, platformId),
						or(
							eq(dmConversations.lowUserId, viewerUserId),
							eq(dmConversations.highUserId, viewerUserId)
						)
					)
				),
			db
				.selectDistinct({ enpUserId: appointments.enpUserId })
				.from(appointments)
				.where(eq(appointments.clientUserId, viewerUserId)),
			db
				.selectDistinct({ enpUserId: documentReviewRequests.enpUserId })
				.from(documentReviewRequests)
				.where(eq(documentReviewRequests.clientUserId, viewerUserId)),
		])

		const ids = new Set<string>()
		for (const row of conversationRows) {
			ids.add(row.low === viewerUserId ? row.high : row.low)
		}
		for (const row of appointmentRows) ids.add(row.enpUserId)
		for (const row of reviewRows) {
			if (row.enpUserId) ids.add(row.enpUserId)
		}
		ids.delete(viewerUserId)
		return [...ids]
	}

	async searchPeers(viewerUserId: string, query: string, platformId = DEFAULT_PLATFORM_ID) {
		const normalized = query.trim()
		if (!normalized) return []

		// A client may only find people they already have a relationship with (existing
		// DM, appointment or review request) plus the support roles; and never sees emails.
		const isClientViewer = (await resolveDmParticipantKind(viewerUserId)) === "client"
		let clientScope: SQL | undefined
		if (isClientViewer) {
			const relatedIds = await this.listRelatedPeerIds(viewerUserId, platformId)
			clientScope = or(
				inArray(users.platformRole, CLIENT_SEARCHABLE_SUPPORT_ROLES),
				relatedIds.length > 0 ? inArray(users.id, relatedIds) : undefined
			)
		}

		const pattern = `%${normalized}%`
		const emailPattern = `%${normalized.toLowerCase()}%`

		const peers = await db
			.selectDistinct({
				id: users.id,
				name: users.name,
				email: users.email,
				platformRole: users.platformRole,
				emailVerified: users.emailVerified,
				clientIdentityStatus: clientProfiles.identityStatus,
				enpIdentityStatus: enpProfiles.identityStatus,
				enpCertificateStatus: enpProfiles.certificateStatus,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(
				and(
					isNull(users.deletedAt),
					eq(users.platformId, platformId),
					ne(users.id, viewerUserId),
					ne(users.id, QUANBY_LEGAL_SYSTEM_USER_ID),
					clientScope,
					or(
						ilike(users.name, pattern),
						ilike(users.email, emailPattern),
						ilike(clientProfiles.firstName, pattern),
						ilike(clientProfiles.lastName, pattern),
						ilike(enpProfiles.firstName, pattern),
						ilike(enpProfiles.lastName, pattern),
						sql`concat(${clientProfiles.firstName}, ' ', ${clientProfiles.lastName}) ilike ${pattern}`,
						sql`concat(${enpProfiles.firstName}, ' ', ${enpProfiles.lastName}) ilike ${pattern}`
					)
				)
			)
			.orderBy(users.name)
			.limit(8)

		if (peers.length === 0) return []

		const allowedPeers: typeof peers = []
		for (const peer of peers) {
			try {
				await assertClientEnaDmAllowed(viewerUserId, peer.id)
				allowedPeers.push(peer)
			} catch {
				// Search only returns peers the viewer may start or continue messaging.
			}
		}
		if (allowedPeers.length === 0) return []

		const keys = allowedPeers.map(peer => convKeyFor(viewerUserId, peer.id))
		const existingConversations = await db
			.select({ id: dmConversations.id, key: dmConversations.convKey })
			.from(dmConversations)
			.where(
				and(inArray(dmConversations.convKey, keys), eq(dmConversations.platformId, platformId))
			)

		const conversationByKey = new Map(existingConversations.map(row => [row.key, row.id]))

		return allowedPeers.map(peer =>
			this.mapDmPeer(peer, conversationByKey.get(convKeyFor(viewerUserId, peer.id)) ?? null, {
				includeEmail: !isClientViewer,
				platformId,
			})
		)
	}

	async listSupportPeers(viewerUserId: string, platformId = DEFAULT_PLATFORM_ID) {
		const viewerKind = await resolveDmParticipantKind(viewerUserId)
		// Clients: tech + sales + accounting + warehouse. ENPs/operators also get ENA/admin.
		// Ordered: tech support, legal/ENA, sales, accounting, warehouse.
		const allowedRoles =
			viewerKind === "client"
				? (["super_admin", "sales", "accounting", "warehouse"] as const)
				: (["super_admin", "admin", "sales", "accounting", "warehouse"] as const)

		// Capped per role so a long list of one role cannot hide the others.
		const peersByRole = await Promise.all(
			allowedRoles.map(role =>
				db
					.select({
						id: users.id,
						name: users.name,
						email: users.email,
						platformRole: users.platformRole,
						clientIdentityStatus: clientProfiles.identityStatus,
						enpIdentityStatus: enpProfiles.identityStatus,
					})
					.from(users)
					.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
					.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
					.where(
						and(
							isNull(users.deletedAt),
							eq(users.platformId, platformId),
							ne(users.id, viewerUserId),
							ne(users.id, QUANBY_LEGAL_SYSTEM_USER_ID),
							eq(users.platformRole, role)
						)
					)
					.orderBy(users.name)
					.limit(10)
			)
		)
		const ordered = peersByRole.flat()

		if (ordered.length === 0) return []

		const keys = ordered.map(peer => convKeyFor(viewerUserId, peer.id))
		const existingConversations = await db
			.select({ id: dmConversations.id, key: dmConversations.convKey })
			.from(dmConversations)
			.where(
				and(inArray(dmConversations.convKey, keys), eq(dmConversations.platformId, platformId))
			)

		const conversationByKey = new Map(existingConversations.map(row => [row.key, row.id]))

		return ordered.map(peer =>
			this.mapDmPeer(peer, conversationByKey.get(convKeyFor(viewerUserId, peer.id)) ?? null, {
				platformId,
			})
		)
	}

	async getPeerProfile(viewerUserId: string, peerUserId: string, platformId = DEFAULT_PLATFORM_ID) {
		if (peerUserId === viewerUserId) return null

		if (isQuanbyLegalSystemUserId(peerUserId)) {
			return {
				id: peerUserId,
				name: QUANBY_LEGAL_SYSTEM_SENDER,
				email: "notices@quanby.legal",
				image: null,
				role: "System" as const,
				isVerified: true,
				bio: "Automated document passwords and platform notices from Quanby Legal.",
				joinedAt: new Date(0).toISOString(),
			}
		}

		const [peer] = await db
			.select({
				id: users.id,
				name: users.name,
				email: users.email,
				image: users.image,
				platformRole: users.platformRole,
				emailVerified: users.emailVerified,
				createdAt: users.createdAt,
				hasClientProfile: clientProfiles.userId,
				hasEnpProfile: enpProfiles.userId,
				clientIdentityStatus: clientProfiles.identityStatus,
				enpIdentityStatus: enpProfiles.identityStatus,
				enpCertificateStatus: enpProfiles.certificateStatus,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(
				and(eq(users.id, peerUserId), eq(users.platformId, platformId), isNull(users.deletedAt))
			)
			.limit(1)

		if (!peer) return null
		try {
			await assertClientEnaDmAllowed(viewerUserId, peerUserId)
		} catch {
			return null
		}

		const role: "ENP" | "Client" | "Admin" | "Sales" | "Accounting" | "Warehouse" | "User" =
			peer.platformRole === "admin" ||
			peer.platformRole === "super_admin" ||
			peer.platformRole === "sub_org_admin"
				? "Admin"
				: peer.platformRole === "sales"
					? "Sales"
					: peer.platformRole === "accounting"
						? "Accounting"
						: peer.platformRole === "warehouse"
							? "Warehouse"
							: peer.hasEnpProfile
								? "ENP"
								: peer.hasClientProfile
									? "Client"
									: "User"

		const supportPresentation =
			peer.platformRole === "admin" ||
			peer.platformRole === "super_admin" ||
			peer.platformRole === "sales" ||
			peer.platformRole === "accounting" ||
			peer.platformRole === "warehouse"
				? {
						name: resolveSupportPeerDisplayName(peer.platformRole, peer.name, platformId),
						supportTag: resolveSupportPeerTag(peer.platformRole),
					}
				: null

		return {
			id: peer.id,
			name: supportPresentation?.name ?? peer.name,
			email: peer.email,
			image: peer.image ?? null,
			role,
			supportTag: supportPresentation?.supportTag ?? null,
			isVerified: Boolean(
				peer.clientIdentityStatus === "verified" || peer.enpIdentityStatus === "verified"
			),
			bio:
				peer.platformRole === "super_admin"
					? "Chat here for platform and technical issues (login, bugs, app access)."
					: peer.platformRole === "admin"
						? "Chat here for notarial and legal matters with the Electronic Notarial Admin."
						: peer.platformRole === "sales"
							? "Chat here for enterprise plans, demos, and sales questions."
							: peer.platformRole === "accounting"
								? "Chat here for billing, payments, refunds, and token purchases."
								: peer.platformRole === "warehouse"
									? "Chat here for token supply, stock, and token request questions."
									: null,
			joinedAt: peer.createdAt.toISOString(),
		}
	}

	async sendMessage(
		senderUserId: string,
		data: {
			conversationId: string
			content: string
			type?: string
			fileUrl?: string
			ticketId?: number
		},
		platformId = DEFAULT_PLATFORM_ID
	) {
		const [conv] = await db
			.select()
			.from(dmConversations)
			.where(
				and(eq(dmConversations.id, data.conversationId), eq(dmConversations.platformId, platformId))
			)
			.limit(1)
		if (!conv) throw new NotFoundException(`Conversation ${data.conversationId} not found`)
		if (conv.lowUserId !== senderUserId && conv.highUserId !== senderUserId) {
			throw new ForbiddenException("You are not a participant in this conversation")
		}
		const peerUserId = conv.lowUserId === senderUserId ? conv.highUserId : conv.lowUserId
		await assertClientEnaDmAllowed(senderUserId, peerUserId)
		if (isQuanbyLegalSystemUserId(peerUserId)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "You cannot reply to Quanby Legal system messages",
			})
		}
		const ticketLink = await this.resolveTicketLink(senderUserId, peerUserId, data.ticketId)

		const verdict = this.contentFilter.scan(data.content)
		if (verdict.blocked.length > 0) {
			throw new ORPCError("FORBIDDEN", {
				message: "Your message contains terms that are not allowed.",
				data: {
					code: MESSAGE_BLOCKED_ERROR_CODE,
					blocked: verdict.blocked.map(item => item.term),
				},
			})
		}
		const safeContent =
			verdict.maskedText.trim().length > 0
				? verdict.maskedText
				: data.fileUrl
					? "Shared a file"
					: verdict.maskedText
		if (!safeContent.trim() && !data.fileUrl) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Message content or an attachment is required",
			})
		}

		const now = new Date()
		const msgType = (data.fileUrl ? "file" : (data.type ?? "text")) as
			| "text"
			| "file"
			| "system"
			| "notification"
		const [inserted] = await db
			.insert(dmMessages)
			.values({
				conversationId: data.conversationId,
				senderUserId,
				type: msgType,
				content: safeContent,
				fileUrl: data.fileUrl ?? null,
				ticketId: ticketLink?.id ?? null,
				createdAt: now,
			})
			.returning()
		const m = inserted!

		const preview = safeContent.length > 100 ? `${safeContent.slice(0, 100)}…` : safeContent
		await db
			.update(dmConversations)
			.set({
				lastMessagePreview: preview,
				lastMessageAt: now,
				updatedAt: now,
			})
			.where(eq(dmConversations.id, data.conversationId))

		const [sender] = await db
			.select({ name: users.name })
			.from(users)
			.where(eq(users.id, senderUserId))
			.limit(1)
		const dto = {
			id: m.id,
			conversationId: data.conversationId,
			senderId: senderUserId,
			senderName: sender?.name ?? "User",
			type: m.type,
			content: m.content,
			fileUrl: m.fileUrl ?? null,
			ticketId: m.ticketId ?? ticketLink?.id ?? null,
			ticketCode: ticketLink?.ticketCode ?? null,
			isRead: false,
			createdAt: m.createdAt.toISOString(),
			updatedAt: m.createdAt.toISOString(),
		}

		this.events.emitToDm(data.conversationId, "dm:message", dto)
		const peerId = senderUserId === conv.lowUserId ? conv.highUserId : conv.lowUserId
		this.events.emitToUser(peerId, "dm:conversation-updated", {
			conversationId: data.conversationId,
			lastMessagePreview: preview,
			lastMessageAt: now.toISOString(),
		})
		this.events.emitToUser(senderUserId, "dm:conversation-updated", {
			conversationId: data.conversationId,
			lastMessagePreview: preview,
			lastMessageAt: now.toISOString(),
		})

		return dto
	}

	private async resolveTicketLink(senderUserId: string, peerUserId: string, ticketId?: number) {
		if (ticketId === undefined) return null

		const [sender] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, senderUserId))
			.limit(1)
		if (sender?.platformRole !== "super_admin") {
			throw new ORPCError("FORBIDDEN", {
				message: "Only superadmins can associate messages with support tickets",
			})
		}

		const [ticket] = await db
			.select({ id: tickets.id, authorId: tickets.authorId, category: tickets.category })
			.from(tickets)
			.where(eq(tickets.id, ticketId))
			.limit(1)
		if (!ticket) {
			throw new ORPCError("BAD_REQUEST", { message: "Ticket not found" })
		}
		if (ticket.authorId !== peerUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "The ticket author must be the other participant in this conversation",
			})
		}

		return { ...ticket, ticketCode: formatTicketCode(ticket.category, ticket.id) }
	}

	async markRead(viewerUserId: string, conversationId: string, platformId = DEFAULT_PLATFORM_ID) {
		const [conv] = await db
			.select()
			.from(dmConversations)
			.where(
				and(eq(dmConversations.id, conversationId), eq(dmConversations.platformId, platformId))
			)
			.limit(1)
		if (!conv) throw new NotFoundException(`Conversation ${conversationId} not found`)
		if (conv.lowUserId !== viewerUserId && conv.highUserId !== viewerUserId) {
			throw new ForbiddenException("You are not a participant in this conversation")
		}
		const now = new Date()
		const patch =
			viewerUserId === conv.lowUserId
				? { lowUserLastReadAt: now, updatedAt: now }
				: { highUserLastReadAt: now, updatedAt: now }
		await db.update(dmConversations).set(patch).where(eq(dmConversations.id, conversationId))

		this.events.emitToDm(conversationId, "dm:read", {
			conversationId,
			readerUserId: viewerUserId,
			readAt: now.toISOString(),
		})
		const peerId = viewerUserId === conv.lowUserId ? conv.highUserId : conv.lowUserId
		this.events.emitToUser(peerId, "dm:read", {
			conversationId,
			readerUserId: viewerUserId,
			readAt: now.toISOString(),
		})

		return { ok: true as const }
	}
}
