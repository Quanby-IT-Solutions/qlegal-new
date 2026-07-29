import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, gt, ilike, inArray, isNull, lt, ne, or, sql } from "drizzle-orm"

import { DM_MESSAGES_DEFAULT_PAGE_SIZE } from "@repo/contracts"
import {
	appointments,
	clientProfiles,
	dmConversations,
	dmMessages,
	documentReviewRequests,
	enbAccessRequests,
	enpProfiles,
	secretaryEnpAssignments,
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

const MESSAGE_BLOCKED_ERROR_CODE = "MESSAGE_BLOCKED"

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

	private async userPlatformRole(userId: string) {
		const [user] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		return user?.platformRole ?? "none"
	}

	private async assignedEnpIdsForSecretary(secretaryUserId: string): Promise<string[]> {
		const rows = await db
			.select({ enpUserId: secretaryEnpAssignments.enpUserId })
			.from(secretaryEnpAssignments)
			.where(
				and(
					eq(secretaryEnpAssignments.secretaryUserId, secretaryUserId),
					isNull(secretaryEnpAssignments.deactivatedAt)
				)
			)
		return rows.map(row => row.enpUserId)
	}

	private async connectedClientIdsForSecretary(secretaryUserId: string): Promise<string[]> {
		const enpIds = await this.assignedEnpIdsForSecretary(secretaryUserId)
		if (enpIds.length === 0) return []

		const [appointmentRows, reviewRows, enbRows] = await Promise.all([
			db
				.select({ clientUserId: appointments.clientUserId })
				.from(appointments)
				.where(inArray(appointments.enpUserId, enpIds)),
			db
				.select({ clientUserId: documentReviewRequests.clientUserId })
				.from(documentReviewRequests)
				.where(inArray(documentReviewRequests.enpUserId, enpIds)),
			db
				.select({ clientUserId: enbAccessRequests.requesterUserId })
				.from(enbAccessRequests)
				.where(inArray(enbAccessRequests.enpUserId, enpIds)),
		])

		return [
			...new Set(
				[
					...appointmentRows.map(row => row.clientUserId),
					...reviewRows.map(row => row.clientUserId),
					...enbRows.map(row => row.clientUserId).filter((id): id is string => Boolean(id)),
				].filter(id => id !== secretaryUserId)
			),
		]
	}

	private async assertSecretaryCanMessagePeer(viewerUserId: string, peerUserId: string) {
		if ((await this.userPlatformRole(viewerUserId)) !== "secretary") return
		const connectedClientIds = await this.connectedClientIdsForSecretary(viewerUserId)
		if (!connectedClientIds.includes(peerUserId)) {
			throw new ForbiddenException("Secretaries can only message connected clients")
		}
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
		userB: string
	): Promise<typeof dmConversations.$inferSelect> {
		const key = convKeyFor(userA, userB)
		const [existing] = await db
			.select()
			.from(dmConversations)
			.where(eq(dmConversations.convKey, key))
			.limit(1)
		if (existing) return existing

		const now = new Date()
		const [low, high] = sortedUserPair(userA, userB)
		const [inserted] = await db
			.insert(dmConversations)
			.values({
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

	/** Notify Quanby superadmins that a firm requested platform credit top-up. */
	async notifySuperAdminsFirmCreditTopUpRequested(args: {
		subOrgName: string
		requestedCredits: number
		requesterName: string | null
		requesterEmail: string | null
		adminPath?: string
	}): Promise<number> {
		const superAdmins = await db
			.select({ id: users.id })
			.from(users)
			.where(and(eq(users.platformRole, "super_admin"), isNull(users.deletedAt)))
		if (superAdmins.length === 0) return 0

		const systemUserId = await getOrCreateQuanbyLegalSystemUserId()
		const who =
			args.requesterName?.trim() ||
			args.requesterEmail?.trim() ||
			"A firm admin"
		const path = args.adminPath?.trim() || "/admin/firm-credits"
		const content = [
			"Firm platform credit top-up requested",
			"",
			`${who} requested ${args.requestedCredits.toLocaleString()} credits for ${args.subOrgName}.`,
			"Set the PHP price in Platform credits so the firm can pay.",
			"",
			`Open: ${path}`,
		].join("\n")

		let sent = 0
		for (const admin of superAdmins) {
			if (!admin.id || admin.id === systemUserId) continue
			const ok = await this.postQuanbyLegalSystemDm({
				systemUserId,
				recipientUserId: admin.id,
				content,
			})
			if (ok) sent += 1
		}
		return sent
	}

	/** Notify Quanby superadmins that a firm submitted payment for a priced top-up. */
	async notifySuperAdminsFirmCreditTopUpPaymentSubmitted(args: {
		subOrgName: string
		credits: number
		amountPhp: number
		paymentReference: string
		requesterName: string | null
		requesterEmail: string | null
		adminPath?: string
	}): Promise<number> {
		const superAdmins = await db
			.select({ id: users.id })
			.from(users)
			.where(and(eq(users.platformRole, "super_admin"), isNull(users.deletedAt)))
		if (superAdmins.length === 0) return 0

		const systemUserId = await getOrCreateQuanbyLegalSystemUserId()
		const who =
			args.requesterName?.trim() ||
			args.requesterEmail?.trim() ||
			"A firm admin"
		const path = args.adminPath?.trim() || "/admin/firm-credits"
		const content = [
			"Firm platform credit payment submitted",
			"",
			`${who} reported payment for ${args.credits.toLocaleString()} credits (${args.subOrgName}) — ₱${args.amountPhp.toLocaleString()}.`,
			`Reference: ${args.paymentReference}`,
			"Confirm payment in Platform credits to apply the credits.",
			"",
			`Open: ${path}`,
		].join("\n")

		let sent = 0
		for (const admin of superAdmins) {
			if (!admin.id || admin.id === systemUserId) continue
			const ok = await this.postQuanbyLegalSystemDm({
				systemUserId,
				recipientUserId: admin.id,
				content,
			})
			if (ok) sent += 1
		}
		return sent
	}

	/** Notify the firm requester that Quanby set a top-up price. */
	async notifyFirmCreditTopUpQuoted(args: {
		recipientUserId: string
		subOrgName: string
		credits: number
		amountPhp: number
		adminPath?: string
	}): Promise<boolean> {
		const recipientUserId = args.recipientUserId.trim()
		if (!recipientUserId) return false
		const systemUserId = await getOrCreateQuanbyLegalSystemUserId()
		if (recipientUserId === systemUserId) return false

		const path = args.adminPath?.trim() || "/admin/firm-credits"
		const content = [
			"Firm platform credit top-up priced",
			"",
			`Quanby set the price for ${args.credits.toLocaleString()} credits (${args.subOrgName}): ₱${args.amountPhp.toLocaleString()}.`,
			"Pay from Platform credits to have the credits applied to your wallet.",
			"",
			`Open: ${path}`,
		].join("\n")

		return this.postQuanbyLegalSystemDm({
			systemUserId,
			recipientUserId,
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
	}): Promise<boolean> {
		const senderUserId = args.senderUserId.trim()
		const recipientUserId = args.recipientUserId.trim()
		const content = args.content.trim()
		if (!senderUserId || !recipientUserId || !content) return false
		if (senderUserId === recipientUserId) return false
		if (isQuanbyLegalSystemUserId(senderUserId) || isQuanbyLegalSystemUserId(recipientUserId)) {
			return false
		}

		const [peer] = await db
			.select({ id: users.id })
			.from(users)
			.where(and(eq(users.id, recipientUserId), isNull(users.deletedAt)))
			.limit(1)
		if (!peer) return false

		const conv = await this.ensureConversationForUsers(senderUserId, recipientUserId)
		await this.sendMessage(senderUserId, {
			conversationId: conv.id,
			content,
			type: "text",
		})
		return true
	}

	private async postQuanbyLegalSystemDm(args: {
		systemUserId: string
		recipientUserId: string
		content: string
	}): Promise<boolean> {
		const conv = await this.ensureConversationForUsers(args.systemUserId, args.recipientUserId)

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
		verifiedByUserId: Map<string, boolean>
	): Promise<{
		id: string
		participantIds: string[]
		participantNames: string[]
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

	private async getUsersMeta(userIds: string[]) {
		if (userIds.length === 0) {
			return {
				namesByUserId: new Map<string, string>(),
				verifiedByUserId: new Map<string, boolean>(),
			}
		}

		const rows = await db
			.select({
				id: users.id,
				name: users.name,
				emailVerified: users.emailVerified,
				clientIdentityStatus: clientProfiles.identityStatus,
				enpIdentityStatus: enpProfiles.identityStatus,
				enpCertificateStatus: enpProfiles.certificateStatus,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(inArray(users.id, userIds))

		const namesByUserId = new Map(rows.map(row => [row.id, row.name]))
		const verifiedByUserId = new Map(
			rows.map(row => [
				row.id,
				Boolean(row.clientIdentityStatus === "verified" || row.enpIdentityStatus === "verified"),
			])
		)

		return { namesByUserId, verifiedByUserId }
	}

	async listConversations(viewerUserId: string) {
		const rows = await db
			.select()
			.from(dmConversations)
			.where(
				or(
					eq(dmConversations.lowUserId, viewerUserId),
					eq(dmConversations.highUserId, viewerUserId)
				)
			)
			.orderBy(desc(dmConversations.lastMessageAt), desc(dmConversations.updatedAt))

		const userIds = new Set<string>()
		for (const r of rows) {
			userIds.add(r.lowUserId)
			userIds.add(r.highUserId)
		}
		const { namesByUserId, verifiedByUserId } = await this.getUsersMeta([...userIds])

		return Promise.all(
			rows.map(row => this.mapConversation(row, viewerUserId, namesByUserId, verifiedByUserId))
		)
	}

	async getMessages(
		viewerUserId: string,
		conversationId: string,
		options: { limit?: number; before?: string } = {}
	) {
		const [conv] = await db
			.select()
			.from(dmConversations)
			.where(eq(dmConversations.id, conversationId))
			.limit(1)
		if (!conv) throw new NotFoundException(`Conversation ${conversationId} not found`)
		if (conv.lowUserId !== viewerUserId && conv.highUserId !== viewerUserId) {
			throw new ForbiddenException("You are not a participant in this conversation")
		}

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

		const senderIds = [...new Set(chronological.map(m => m.senderUserId))]
		const senders =
			senderIds.length === 0
				? []
				: await db
						.select({ id: users.id, name: users.name })
						.from(users)
						.where(inArray(users.id, senderIds))
		const senderNames = new Map(senders.map(s => [s.id, s.name]))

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

	async openConversation(viewerUserId: string, peerUserId: string) {
		if (viewerUserId === peerUserId) {
			throw new ORPCError("BAD_REQUEST", { message: "Cannot open a conversation with yourself" })
		}
		if (isQuanbyLegalSystemUserId(peerUserId)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Quanby Legal system messages appear automatically when documents are ready",
			})
		}
		const [peer] = await db
			.select({ id: users.id })
			.from(users)
			.where(and(eq(users.id, peerUserId), isNull(users.deletedAt)))
			.limit(1)
		if (!peer) throw new NotFoundException("Peer user not found")
		await this.assertSecretaryCanMessagePeer(viewerUserId, peerUserId)

		const key = convKeyFor(viewerUserId, peerUserId)
		const [existing] = await db
			.select()
			.from(dmConversations)
			.where(eq(dmConversations.convKey, key))
			.limit(1)
		const now = new Date()
		let conv = existing
		if (!conv) {
			const [low, high] = sortedUserPair(viewerUserId, peerUserId)
			const [inserted] = await db
				.insert(dmConversations)
				.values({
					convKey: key,
					lowUserId: low,
					highUserId: high,
					createdAt: now,
					updatedAt: now,
				})
				.returning()
			conv = inserted!
		}

		const { namesByUserId, verifiedByUserId } = await this.getUsersMeta([
			conv.lowUserId,
			conv.highUserId,
		])
		return this.mapConversation(conv, viewerUserId, namesByUserId, verifiedByUserId)
	}

	async resolvePeerByEmail(viewerUserId: string, email: string) {
		const normalized = email.trim().toLowerCase()
		if (!normalized) return null
		const secretaryConnectedClientIds =
			(await this.userPlatformRole(viewerUserId)) === "secretary"
				? await this.connectedClientIdsForSecretary(viewerUserId)
				: null
		if (secretaryConnectedClientIds?.length === 0) return null

		const [peer] = await db
			.select({
				id: users.id,
				name: users.name,
				email: users.email,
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
					isNull(users.deletedAt),
					ne(users.id, viewerUserId),
					ne(users.id, QUANBY_LEGAL_SYSTEM_USER_ID)
				)
			)
			.limit(1)

		if (!peer) return null
		if (isQuanbyLegalSystemUserId(peer.id)) return null
		if (secretaryConnectedClientIds && !secretaryConnectedClientIds.includes(peer.id)) return null

		const [existingConversation] = await db
			.select({ id: dmConversations.id })
			.from(dmConversations)
			.where(eq(dmConversations.convKey, convKeyFor(viewerUserId, peer.id)))
			.limit(1)

		return {
			id: peer.id,
			name: peer.name,
			email: peer.email,
			isVerified: Boolean(
				peer.clientIdentityStatus === "verified" || peer.enpIdentityStatus === "verified"
			),
			existingConversationId: existingConversation?.id ?? null,
		}
	}

	async searchPeers(viewerUserId: string, query: string) {
		const normalized = query.trim()
		if (!normalized) return []
		const secretaryConnectedClientIds =
			(await this.userPlatformRole(viewerUserId)) === "secretary"
				? await this.connectedClientIdsForSecretary(viewerUserId)
				: null
		if (secretaryConnectedClientIds?.length === 0) return []

		const pattern = `%${normalized}%`
		const emailPattern = `%${normalized.toLowerCase()}%`

		const peers = await db
			.selectDistinct({
				id: users.id,
				name: users.name,
				email: users.email,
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
					ne(users.id, viewerUserId),
					ne(users.id, QUANBY_LEGAL_SYSTEM_USER_ID),
					secretaryConnectedClientIds ? inArray(users.id, secretaryConnectedClientIds) : undefined,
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

		const keys = peers.map(peer => convKeyFor(viewerUserId, peer.id))
		const existingConversations = await db
			.select({ id: dmConversations.id, key: dmConversations.convKey })
			.from(dmConversations)
			.where(inArray(dmConversations.convKey, keys))

		const conversationByKey = new Map(existingConversations.map(row => [row.key, row.id]))

		return peers.map(peer => ({
			id: peer.id,
			name: peer.name,
			email: peer.email,
			isVerified: Boolean(
				peer.clientIdentityStatus === "verified" || peer.enpIdentityStatus === "verified"
			),
			existingConversationId: conversationByKey.get(convKeyFor(viewerUserId, peer.id)) ?? null,
		}))
	}

	async getPeerProfile(viewerUserId: string, peerUserId: string) {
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
			.where(and(eq(users.id, peerUserId), isNull(users.deletedAt)))
			.limit(1)

		if (!peer) return null

		const role: "ENP" | "Client" | "Admin" | "Secretary" | "User" =
			peer.platformRole === "secretary"
				? "Secretary"
				: peer.platformRole === "admin" ||
					  peer.platformRole === "super_admin" ||
					  peer.platformRole === "sub_org_admin"
					? "Admin"
					: peer.hasEnpProfile
						? "ENP"
						: peer.hasClientProfile
							? "Client"
							: "User"

		return {
			id: peer.id,
			name: peer.name,
			email: peer.email,
			image: peer.image ?? null,
			role,
			isVerified: Boolean(
				peer.clientIdentityStatus === "verified" || peer.enpIdentityStatus === "verified"
			),
			bio: null,
			joinedAt: peer.createdAt.toISOString(),
		}
	}

	async sendMessage(
		senderUserId: string,
		data: { conversationId: string; content: string; type?: string; fileUrl?: string }
	) {
		const [conv] = await db
			.select()
			.from(dmConversations)
			.where(eq(dmConversations.id, data.conversationId))
			.limit(1)
		if (!conv) throw new NotFoundException(`Conversation ${data.conversationId} not found`)
		if (conv.lowUserId !== senderUserId && conv.highUserId !== senderUserId) {
			throw new ForbiddenException("You are not a participant in this conversation")
		}
		const peerUserId = conv.lowUserId === senderUserId ? conv.highUserId : conv.lowUserId
		if (isQuanbyLegalSystemUserId(peerUserId)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "You cannot reply to Quanby Legal system messages",
			})
		}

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

	async markRead(viewerUserId: string, conversationId: string) {
		const [conv] = await db
			.select()
			.from(dmConversations)
			.where(eq(dmConversations.id, conversationId))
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
