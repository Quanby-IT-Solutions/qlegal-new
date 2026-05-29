import { Logger } from "@nestjs/common"
import {
	OnGatewayConnection,
	OnGatewayDisconnect,
	OnGatewayInit,
	SubscribeMessage,
	WebSocketGateway,
	WebSocketServer,
} from "@nestjs/websockets"
import { fromNodeHeaders } from "better-auth/node"
import { and, eq } from "drizzle-orm"
import { Server, Socket } from "socket.io"
import { z } from "zod"

import { getAuth } from "@repo/auth"
import { appointments, dmConversations, sessionRoomGuests, sessionRooms } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"

import { EventsWsMetricsService } from "./events-ws.metrics"
import { dmRoom, sessionRoom, userRoom } from "./events-ws.rooms"
import { EventsService } from "./events.service"

const joinRoomSchema = z.object({
	roomId: z.string().uuid(),
})

const joinDmSchema = z.object({
	conversationId: z.string().min(1),
})

const dmTypingSchema = z.object({
	conversationId: z.string().min(1),
	isTyping: z.boolean(),
})

const sessionRecordingNoticeSchema = z.object({
	roomId: z.string().uuid(),
	status: z.enum(["started", "acknowledged", "stopped"]),
	startedAt: z.string().datetime().optional(),
})

export type QlegalSocketData = {
	userId?: string
}

declare module "socket.io" {
	interface SocketData extends QlegalSocketData {}
}

const wsCorsOrigins = env.CORS_ORIGINS.split(",").map(origin => origin.trim())

/**
 * Authenticated Socket.IO gateway (namespace `/events`).
 *
 * Rooms: `user:<userId>` (auto), `session:<roomId>`, `dm:<conversationId>`.
 */
@WebSocketGateway({
	namespace: "/events",
	cors: { origin: wsCorsOrigins, credentials: true },
})
export class EventsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
	@WebSocketServer()
	server!: Server

	private readonly logger = new Logger(EventsGateway.name)

	constructor(
		private readonly eventsService: EventsService,
		private readonly metrics: EventsWsMetricsService
	) {}

	afterInit(): void {
		this.eventsService.attachServer(this.server)
		this.logger.log("Events WebSocket gateway initialized (/events)")
	}

	async handleConnection(client: Socket): Promise<void> {
		let session: { user?: { id?: string | null } | null } | null = null
		try {
			session = await getAuth().api.getSession({
				headers: fromNodeHeaders(client.handshake.headers),
			})
		} catch (error) {
			this.logger.error("WebSocket session resolution failed", error)
		}

		const userId = session?.user?.id
		if (!userId) {
			this.metrics.onAuthRejected(client.id, "no_session")
			client.disconnect(true)
			return
		}

		client.data.userId = userId
		await client.join(userRoom(userId))
		this.metrics.onConnect(userId, client.id)
	}

	handleDisconnect(client: Socket): void {
		this.metrics.onDisconnect(client.data.userId, client.id, "closed")
	}

	@SubscribeMessage("ping")
	handlePing(client: Socket): void {
		client.emit("pong", { timestamp: new Date().toISOString() })
	}

	@SubscribeMessage("join-session")
	async handleJoinSession(client: Socket, raw: unknown): Promise<void> {
		const parsed = joinRoomSchema.safeParse(raw)
		if (!parsed.success) {
			client.emit("ws:error", {
				code: "invalid_payload",
				message: "join-session expects { roomId: uuid }",
			})
			return
		}
		const userId = client.data.userId
		if (!userId) {
			client.emit("ws:error", { code: "unauthenticated", message: "Missing user" })
			return
		}
		const allowed = await verifySessionRoomMembership(userId, parsed.data.roomId)
		if (!allowed) {
			client.emit("ws:error", {
				code: "session_forbidden",
				message: "You are not allowed to join this session room",
			})
			return
		}
		await client.join(sessionRoom(parsed.data.roomId))
		client.emit("ws:joined", { kind: "session", roomId: parsed.data.roomId })
	}

	@SubscribeMessage("leave-session")
	async handleLeaveSession(client: Socket, raw: unknown): Promise<void> {
		const parsed = joinRoomSchema.safeParse(raw)
		if (!parsed.success) {
			return
		}
		await client.leave(sessionRoom(parsed.data.roomId))
	}

	@SubscribeMessage("session:recording-notice")
	async handleSessionRecordingNotice(client: Socket, raw: unknown): Promise<void> {
		const parsed = sessionRecordingNoticeSchema.safeParse(raw)
		if (!parsed.success) {
			client.emit("ws:error", {
				code: "invalid_payload",
				message:
					"session:recording-notice expects { roomId: uuid, status: 'started' | 'acknowledged' | 'stopped' }",
			})
			return
		}
		const userId = client.data.userId
		if (!userId) {
			client.emit("ws:error", { code: "unauthenticated", message: "Missing user" })
			return
		}
		const isEnp = await verifySessionRoomEnp(userId, parsed.data.roomId)
		if (!isEnp) {
			client.emit("ws:error", {
				code: "session_forbidden",
				message: "Only the ENP may start or stop session recording notices",
			})
			return
		}
		const allowed = await verifySessionRoomMembership(userId, parsed.data.roomId)
		if (!allowed) {
			client.emit("ws:error", {
				code: "session_forbidden",
				message: "You are not allowed to broadcast to this session room",
			})
			return
		}
		this.eventsService.emitToSession(parsed.data.roomId, "session:recording-notice", {
			sessionRoomId: parsed.data.roomId,
			status: parsed.data.status,
			startedAt: parsed.data.startedAt,
		})
	}

	@SubscribeMessage("join-dm")
	async handleJoinDm(client: Socket, raw: unknown): Promise<void> {
		const parsed = joinDmSchema.safeParse(raw)
		if (!parsed.success) {
			client.emit("ws:error", {
				code: "invalid_payload",
				message: "join-dm expects { conversationId: string }",
			})
			return
		}
		const userId = client.data.userId
		if (!userId) {
			client.emit("ws:error", { code: "unauthenticated", message: "Missing user" })
			return
		}
		const allowed = await verifyDmMembership(userId, parsed.data.conversationId)
		if (!allowed) {
			client.emit("ws:error", {
				code: "dm_forbidden",
				message: "You are not allowed to join this DM room",
			})
			return
		}
		await client.join(dmRoom(parsed.data.conversationId))
		client.emit("ws:joined", { kind: "dm", conversationId: parsed.data.conversationId })
	}

	@SubscribeMessage("leave-dm")
	async handleLeaveDm(client: Socket, raw: unknown): Promise<void> {
		const parsed = joinDmSchema.safeParse(raw)
		if (!parsed.success) {
			return
		}
		await client.leave(dmRoom(parsed.data.conversationId))
	}

	@SubscribeMessage("dm:typing")
	async handleDmTyping(client: Socket, raw: unknown): Promise<void> {
		const parsed = dmTypingSchema.safeParse(raw)
		if (!parsed.success) {
			client.emit("ws:error", {
				code: "invalid_payload",
				message: "dm:typing expects { conversationId: string, isTyping: boolean }",
			})
			return
		}

		const userId = client.data.userId
		if (!userId) {
			client.emit("ws:error", { code: "unauthenticated", message: "Missing user" })
			return
		}

		const allowed = await verifyDmMembership(userId, parsed.data.conversationId)
		if (!allowed) {
			client.emit("ws:error", {
				code: "dm_forbidden",
				message: "You are not allowed to type in this DM room",
			})
			return
		}

		this.eventsService.emitToDm(parsed.data.conversationId, "dm:typing", {
			conversationId: parsed.data.conversationId,
			senderUserId: userId,
			isTyping: parsed.data.isTyping,
		})
	}
}

async function verifySessionRoomMembership(userId: string, roomId: string): Promise<boolean> {
	const [row] = await db
		.select({
			clientId: appointments.clientUserId,
			enpId: appointments.enpUserId,
			endedAt: sessionRooms.endedAt,
			aptStatus: appointments.status,
		})
		.from(sessionRooms)
		.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
		.where(eq(sessionRooms.id, roomId))
		.limit(1)

	if (!row || row.endedAt || row.aptStatus !== "in_session") {
		return false
	}
	if (row.clientId === userId || row.enpId === userId) {
		return true
	}

	const [guest] = await db
		.select({ userId: sessionRoomGuests.userId })
		.from(sessionRoomGuests)
		.where(and(eq(sessionRoomGuests.sessionRoomId, roomId), eq(sessionRoomGuests.userId, userId)))
		.limit(1)

	return !!guest
}

async function verifySessionRoomEnp(userId: string, roomId: string): Promise<boolean> {
	const [row] = await db
		.select({ enpId: appointments.enpUserId })
		.from(sessionRooms)
		.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
		.where(eq(sessionRooms.id, roomId))
		.limit(1)
	return !!row && row.enpId === userId
}

async function verifyDmMembership(userId: string, conversationId: string): Promise<boolean> {
	const [row] = await db
		.select({ low: dmConversations.lowUserId, high: dmConversations.highUserId })
		.from(dmConversations)
		.where(eq(dmConversations.id, conversationId))
		.limit(1)
	if (!row) return false
	return row.low === userId || row.high === userId
}
