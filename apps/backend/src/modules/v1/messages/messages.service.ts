import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, gt, inArray, isNull, ne, or } from "drizzle-orm"

import { dmConversations, dmMessages, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { EventsService } from "../events/events.service"

function sortedUserPair(a: string, b: string): [string, string] {
	return a < b ? [a, b] : [b, a]
}

function convKeyFor(a: string, b: string): string {
	const [l, h] = sortedUserPair(a, b)
	return `${l}:${h}`
}

@Injectable()
export class MessagesService {
	constructor(private readonly events: EventsService) {}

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
					ne(dmMessages.senderUserId, viewerUserId),
					gt(dmMessages.createdAt, since)
				)
			)
		return Number(row?.n ?? 0)
	}

	private async mapConversation(
		conv: typeof dmConversations.$inferSelect,
		viewerUserId: string,
		names: Map<string, string>
	): Promise<{
		id: string
		participantIds: string[]
		participantNames: string[]
		lastMessagePreview: string | null
		lastMessageAt: string | null
		unreadCount: number
		createdAt: string
		updatedAt: string
	}> {
		const peerId = viewerUserId === conv.lowUserId ? conv.highUserId : conv.lowUserId
		const unreadCount = await this.unreadCountFor(conv.id, viewerUserId, conv)
		return {
			id: conv.id,
			participantIds: [conv.lowUserId, conv.highUserId],
			participantNames: [names.get(conv.lowUserId) ?? "User", names.get(conv.highUserId) ?? "User"],
			lastMessagePreview: conv.lastMessagePreview ?? null,
			lastMessageAt: conv.lastMessageAt?.toISOString() ?? null,
			unreadCount,
			createdAt: conv.createdAt.toISOString(),
			updatedAt: conv.updatedAt.toISOString(),
		}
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
		const nameRows =
			userIds.size === 0
				? []
				: await db
						.select({ id: users.id, name: users.name })
						.from(users)
						.where(inArray(users.id, [...userIds]))
		const names = new Map(nameRows.map(u => [u.id, u.name]))

		return Promise.all(rows.map(r => this.mapConversation(r, viewerUserId, names)))
	}

	async getMessages(viewerUserId: string, conversationId: string) {
		const [conv] = await db
			.select()
			.from(dmConversations)
			.where(eq(dmConversations.id, conversationId))
			.limit(1)
		if (!conv) throw new NotFoundException(`Conversation ${conversationId} not found`)
		if (conv.lowUserId !== viewerUserId && conv.highUserId !== viewerUserId) {
			throw new ForbiddenException("You are not a participant in this conversation")
		}

		const msgs = await db
			.select()
			.from(dmMessages)
			.where(eq(dmMessages.conversationId, conversationId))
			.orderBy(dmMessages.createdAt)

		const senderIds = [...new Set(msgs.map(m => m.senderUserId))]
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

		return msgs.map(m => ({
			id: m.id,
			conversationId,
			senderId: m.senderUserId,
			senderName: senderNames.get(m.senderUserId) ?? "User",
			type: m.type,
			content: m.content,
			fileUrl: m.fileUrl ?? null,
			isRead:
				m.senderUserId === viewerUserId
					? m.createdAt <= peerReadThrough
					: m.createdAt <= myReadThrough,
			createdAt: m.createdAt.toISOString(),
			updatedAt: m.createdAt.toISOString(),
		}))
	}

	async openConversation(viewerUserId: string, peerUserId: string) {
		if (viewerUserId === peerUserId) {
			throw new ORPCError("BAD_REQUEST", { message: "Cannot open a conversation with yourself" })
		}
		const [peer] = await db
			.select({ id: users.id })
			.from(users)
			.where(and(eq(users.id, peerUserId), isNull(users.deletedAt)))
			.limit(1)
		if (!peer) throw new NotFoundException("Peer user not found")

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

		const nameRows = await db
			.select({ id: users.id, name: users.name })
			.from(users)
			.where(inArray(users.id, [conv.lowUserId, conv.highUserId]))
		const names = new Map(nameRows.map(u => [u.id, u.name]))
		return this.mapConversation(conv, viewerUserId, names)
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

		const now = new Date()
		const msgType = (data.type ?? "text") as "text" | "file" | "system" | "notification"
		const [inserted] = await db
			.insert(dmMessages)
			.values({
				conversationId: data.conversationId,
				senderUserId,
				type: msgType,
				content: data.content,
				fileUrl: data.fileUrl ?? null,
				createdAt: now,
			})
			.returning()
		const m = inserted!

		const preview = data.content.length > 100 ? `${data.content.slice(0, 100)}…` : data.content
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
