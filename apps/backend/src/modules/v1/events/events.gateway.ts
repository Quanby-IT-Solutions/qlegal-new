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
import {
	appointments,
	commissionHearingRoomParticipants,
	commissionHearingRooms,
	dmConversations,
	sessionRoomGuests,
	sessionRooms,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { resolveUserWorkspace } from "@/common/session/resolve-user-workspace"
import { parseCorsOrigins } from "@/config/cors-origins.config"
import { env } from "@/config/env.config"

import { EnpPresenceService } from "./enp-presence.service"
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

type SessionParticipantInfo = {
	role: "enp" | "client" | "guest_signer"
	displayName: string
}

type SessionRecordingNoticePayload = {
	sessionRoomId: string
	status: "started" | "acknowledged" | "stopped"
	senderUserId?: string
	senderRole?: SessionParticipantInfo["role"]
	senderDisplayName?: string
	startedAt?: string
}

export type QlegalSocketData = {
	userId?: string
}

declare module "socket.io" {
	interface SocketData extends QlegalSocketData {}
}

const wsCorsOrigins = parseCorsOrigins(env.CORS_ORIGINS, env.NODE_ENV)

function getSocketUserId(client: Socket): string | undefined {
	return typeof client.data.userId === "string" ? client.data.userId : undefined
}

/**
 * Authenticated Socket.IO gateway (namespace `/events`).
 *
 * Rooms: `user:<userId>` (auto), `session:<roomId>`, `dm:<conversationId>`.
 */
@WebSocketGateway({
	namespace: "/events",
	path: "/socket.io",
	addTrailingSlash: false,
	cors: { origin: wsCorsOrigins, credentials: true },
})
export class EventsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
	@WebSocketServer()
	server!: Server

	private readonly logger = new Logger(EventsGateway.name)
	private readonly activeRecordingNotices = new Map<
		string,
		Omit<SessionRecordingNoticePayload, "status"> & { status: "started" | "acknowledged" }
	>()

	constructor(
		private readonly eventsService: EventsService,
		private readonly metrics: EventsWsMetricsService,
		private readonly enpPresence: EnpPresenceService
	) {}

	afterInit(): void {
		this.eventsService.attachServer(this.server)
		this.logger.log("Events WebSocket gateway initialized (/events)")
	}

	/**
	 * Resolves the connection's user, awaiting the handshake's own resolution if it is
	 * still running (`WN-208`).
	 *
	 * **`handleConnection` is async and Nest does not queue messages behind it.** A client
	 * that emits on `connect` — which is the only sensible moment to emit — arrives while
	 * the session lookup is still in flight, finds `client.data.userId` unset, and is told
	 * `unauthenticated`. The mobile app hit this on every single join, so the realtime
	 * channel never worked and reported an auth failure for a perfectly good token.
	 *
	 * The promise is stored on the socket, so a racing handler awaits the same lookup
	 * rather than starting a second one.
	 */
	private async resolveUserId(client: Socket): Promise<string | undefined> {
		const already = getSocketUserId(client)
		if (already) return already
		const pending = client.data.authPending as Promise<string | undefined> | undefined
		return pending ? await pending : undefined
	}

	async handleConnection(client: Socket): Promise<void> {
		// Resolves the whole session, not just the id: `stampPresenceHeartbeat` needs it, and
		// looking it up twice would double every connection's auth cost.
		const pendingSession = (async () => {
			try {
				return await getAuth().api.getSession({
					headers: fromNodeHeaders(client.handshake.headers),
				})
			} catch (error) {
				this.logger.error("WebSocket session resolution failed", error)
				return null
			}
		})()
		// Published before the first await, so a message that arrives mid-lookup can wait
		// on it instead of reading an unset field.
		client.data.authPending = pendingSession.then(s => s?.user?.id ?? undefined)

		const session = await pendingSession
		const userId = session?.user?.id
		if (!userId) {
			this.metrics.onAuthRejected(client.id, "no_session")
			client.disconnect(true)
			return
		}

		client.data.userId = userId
		await client.join(userRoom(userId))
		this.metrics.onConnect(userId, client.id)
		void this.stampPresenceHeartbeat(userId, session)
	}

	handleDisconnect(client: Socket): void {
		this.metrics.onDisconnect(getSocketUserId(client), client.id, "closed")
	}

	@SubscribeMessage("ping")
	async handlePing(client: Socket): Promise<void> {
		const userId = getSocketUserId(client)
		if (userId) {
			try {
				const session = await getAuth().api.getSession({
					headers: fromNodeHeaders(client.handshake.headers),
				})
				void this.stampPresenceHeartbeat(userId, session)
			} catch {
				void this.stampPresenceHeartbeat(userId, null)
			}
		}
		client.emit("pong", { timestamp: new Date().toISOString() })
	}

	private async stampPresenceHeartbeat(
		userId: string,
		session: Awaited<ReturnType<ReturnType<typeof getAuth>["api"]["getSession"]>> | null
	): Promise<void> {
		const raw = (session as { session?: { activeWorkspace?: string | null } | null } | null)
			?.session?.activeWorkspace
		const sessionActive = raw === "personal" || raw === "firm" ? raw : null
		try {
			const workspace = await resolveUserWorkspace(userId, sessionActive)
			if (workspace.activeSubOrgId) {
				await this.enpPresence.touchHeartbeat(userId, workspace.activeSubOrgId)
			}
		} catch (error) {
			this.logger.warn(
				`Presence heartbeat resolve failed for ${userId}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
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
		const userId = await this.resolveUserId(client)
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
		// Only replay ENP local MediaRecorder notices — not silent LiveKit egress state.
		const activeRecording = this.activeRecordingNotices.get(parsed.data.roomId)
		if (activeRecording) {
			client.emit("session:recording-notice", activeRecording)
		}
		const [pausedRoom] = await db
			.select({
				meetingPausedAt: sessionRooms.meetingPausedAt,
				meetingPausedByUserId: sessionRooms.meetingPausedByUserId,
			})
			.from(sessionRooms)
			.where(eq(sessionRooms.id, parsed.data.roomId))
			.limit(1)
		if (pausedRoom?.meetingPausedAt) {
			client.emit("session:meeting-paused", {
				sessionRoomId: parsed.data.roomId,
				paused: true,
				pausedAt: pausedRoom.meetingPausedAt.toISOString(),
				pausedByUserId: pausedRoom.meetingPausedByUserId,
			})
		}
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
		const userId = await this.resolveUserId(client)
		if (!userId) {
			client.emit("ws:error", { code: "unauthenticated", message: "Missing user" })
			return
		}
		const participantInfo = await getSessionRoomParticipantInfo(userId, parsed.data.roomId)
		if (!participantInfo) {
			client.emit("ws:error", {
				code: "session_forbidden",
				message: "You are not allowed to broadcast to this session room",
			})
			return
		}
		const payload: SessionRecordingNoticePayload = {
			sessionRoomId: parsed.data.roomId,
			status: parsed.data.status,
			startedAt: parsed.data.startedAt,
			senderUserId: userId,
			senderRole: participantInfo.role,
			senderDisplayName: participantInfo.displayName,
		}

		if (payload.status === "stopped") {
			this.activeRecordingNotices.delete(parsed.data.roomId)
		} else {
			this.activeRecordingNotices.set(parsed.data.roomId, {
				...payload,
				status: payload.status,
			})
		}

		this.eventsService.emitToSession(parsed.data.roomId, "session:recording-notice", payload)
		const participantUserIds = await listSessionRoomParticipantUserIds(parsed.data.roomId)
		for (const participantUserId of participantUserIds) {
			this.eventsService.emitToUser(participantUserId, "session:recording-notice", payload)
		}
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
		const userId = await this.resolveUserId(client)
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

		const userId = await this.resolveUserId(client)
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

async function getSessionRoomParticipantInfo(
	userId: string,
	roomId: string
): Promise<SessionParticipantInfo | null> {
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

	if (!row || row.endedAt || row.aptStatus !== "in_session") return null

	const role: "enp" | "client" | "guest_signer" | null =
		userId === row.enpId ? "enp" : userId === row.clientId ? "client" : null

	if (role) {
		const [userRow] = await db
			.select({ name: users.name })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		return userRow ? { role, displayName: userRow.name } : null
	}

	const [guestRow] = await db
		.select({ name: users.name })
		.from(sessionRoomGuests)
		.innerJoin(users, eq(users.id, sessionRoomGuests.userId))
		.where(and(eq(sessionRoomGuests.sessionRoomId, roomId), eq(sessionRoomGuests.userId, userId)))
		.limit(1)

	return guestRow ? { role: "guest_signer", displayName: guestRow.name } : null
}

async function listSessionRoomParticipantUserIds(roomId: string): Promise<string[]> {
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
		return []
	}

	const participantUserIds = new Set([row.clientId, row.enpId])
	const guestRows = await db
		.select({ userId: sessionRoomGuests.userId })
		.from(sessionRoomGuests)
		.where(eq(sessionRoomGuests.sessionRoomId, roomId))

	for (const guestRow of guestRows) {
		participantUserIds.add(guestRow.userId)
	}

	return [...participantUserIds]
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

	if (row && !row.endedAt && row.aptStatus === "in_session") {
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

	const [hearingRow] = await db
		.select({
			enaUserId: commissionHearingRooms.enaUserId,
			applicantUserId: commissionHearingRooms.applicantUserId,
			status: commissionHearingRooms.status,
		})
		.from(commissionHearingRooms)
		.where(eq(commissionHearingRooms.id, roomId))
		.limit(1)

	if (
		hearingRow?.status === "in_session" &&
		(hearingRow.enaUserId === userId || hearingRow.applicantUserId === userId)
	) {
		return true
	}

	const [hearingParticipant] = await db
		.select({ userId: commissionHearingRoomParticipants.userId })
		.from(commissionHearingRoomParticipants)
		.innerJoin(
			commissionHearingRooms,
			eq(commissionHearingRooms.id, commissionHearingRoomParticipants.hearingRoomId)
		)
		.where(
			and(
				eq(commissionHearingRoomParticipants.hearingRoomId, roomId),
				eq(commissionHearingRoomParticipants.userId, userId),
				eq(commissionHearingRooms.status, "in_session")
			)
		)
		.limit(1)

	return !!hearingParticipant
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
