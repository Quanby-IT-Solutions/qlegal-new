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
import { parseCorsOrigins } from "@/config/cors-origins.config"
import { env } from "@/config/env.config"

import { loadDmAudiences, loadPlatformRole } from "../messages/lib/dm-pair-projection"
import { projectDmUserId } from "../messages/lib/staff-projection"
import { canAccessConversation } from "../messages/lib/team-thread"
import { EnpPresenceService } from "./enp-presence.service"
import { EventsWsMetricsService } from "./events-ws.metrics"
import { dmRoom, sessionRoom, userRoom } from "./events-ws.rooms"
import { EventsService } from "./events.service"
import { ENP_PRESENCE_KEEPALIVE_MS } from "./lib/enp-presence"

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
	/** Workspace context captured at connect and refreshed on presence pings. */
	presenceSessionActive?: "personal" | "firm" | null
}

declare module "socket.io" {
	interface SocketData extends QlegalSocketData {}
}

const wsCorsOrigins = parseCorsOrigins(env.CORS_ORIGINS, env.NODE_ENV)

function getSocketUserId(client: Socket): string | undefined {
	return typeof client.data.userId === "string" ? client.data.userId : undefined
}

/**
 * The socket's user, once the connection's session lookup has finished.
 *
 * Socket.IO reports "connected" to the browser before `handleConnection` resolves the
 * session, so a page that joins a room right on connect could otherwise be read as
 * anonymous ("Missing user").
 */
async function resolveSocketUserId(client: Socket): Promise<string | undefined> {
	const authReady = client.data.authReady as Promise<void> | undefined
	if (authReady) await authReady
	return getSocketUserId(client)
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
	/** Re-stamps presence while the socket is open. Keyed by socket id. */
	private readonly presenceKeepAlive = new Map<string, ReturnType<typeof setInterval>>()

	constructor(
		private readonly eventsService: EventsService,
		private readonly metrics: EventsWsMetricsService,
		private readonly enpPresence: EnpPresenceService
	) {}

	afterInit(): void {
		this.eventsService.attachServer(this.server)
		this.logger.log("Events WebSocket gateway initialized (/events)")
	}

	async handleConnection(client: Socket): Promise<void> {
		let markAuthReady: () => void = () => undefined
		client.data.authReady = new Promise<void>(resolve => {
			markAuthReady = resolve
		})
		try {
			await this.authenticateConnection(client)
		} finally {
			markAuthReady()
		}
	}

	private async authenticateConnection(client: Socket): Promise<void> {
		let session: Awaited<ReturnType<ReturnType<typeof getAuth>["api"]["getSession"]>> | null = null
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
		await this.refreshPresence(client, session)
		this.startPresenceKeepAlive(client)
	}

	handleDisconnect(client: Socket): void {
		const timer = this.presenceKeepAlive.get(client.id)
		if (timer) {
			clearInterval(timer)
			this.presenceKeepAlive.delete(client.id)
		}
		this.metrics.onDisconnect(getSocketUserId(client), client.id, "closed")
	}

	@SubscribeMessage("ping")
	async handlePing(client: Socket): Promise<void> {
		await this.refreshPresenceFromHandshake(client)
		client.emit("pong", { timestamp: new Date().toISOString() })
	}

	@SubscribeMessage("presence")
	async handlePresence(client: Socket): Promise<void> {
		await this.refreshPresenceFromHandshake(client)
	}

	private async refreshPresenceFromHandshake(client: Socket): Promise<void> {
		const userId = await resolveSocketUserId(client)
		if (!userId) return
		try {
			const session = await getAuth().api.getSession({
				headers: fromNodeHeaders(client.handshake.headers),
			})
			await this.refreshPresence(client, session)
		} catch {
			await this.refreshPresence(client, null)
		}
	}

	private startPresenceKeepAlive(client: Socket): void {
		const existing = this.presenceKeepAlive.get(client.id)
		if (existing) clearInterval(existing)
		const timer = setInterval(() => {
			void this.refreshPresence(client)
		}, ENP_PRESENCE_KEEPALIVE_MS)
		timer.unref?.()
		this.presenceKeepAlive.set(client.id, timer)
	}

	/**
	 * Keep the connected user online in the workspace directory reads.
	 * Passing `session` updates the stored workspace context (connect and ping).
	 * The keepalive calls this without a session so a background tab still counts.
	 */
	private async refreshPresence(
		client: Socket,
		session?: Awaited<ReturnType<ReturnType<typeof getAuth>["api"]["getSession"]>> | null
	): Promise<void> {
		const userId = getSocketUserId(client)
		if (!userId) return
		if (session !== undefined) {
			const raw = (session as { session?: { activeWorkspace?: string | null } | null } | null)
				?.session?.activeWorkspace
			client.data.presenceSessionActive = raw === "personal" || raw === "firm" ? raw : null
		}
		try {
			await this.enpPresence.touchFromSession(userId, client.data.presenceSessionActive ?? null)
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
		const userId = await resolveSocketUserId(client)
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
				meetingEndsAt: sessionRooms.meetingEndsAt,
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
				meetingEndsAt: pausedRoom.meetingEndsAt?.toISOString() ?? null,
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
		const userId = await resolveSocketUserId(client)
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
		const userId = await resolveSocketUserId(client)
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

		const userId = await resolveSocketUserId(client)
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

		// T-009 Fix A: each participant gets their own copy; a client sees the team id, not
		// which staff member is typing.
		const [conv] = await db
			.select({ lowUserId: dmConversations.lowUserId, highUserId: dmConversations.highUserId })
			.from(dmConversations)
			.where(eq(dmConversations.id, parsed.data.conversationId))
			.limit(1)
		if (!conv) return
		// T-008 §6.2: the typist may be team staff outside the pair; alias them for the customer.
		for (const audience of await loadDmAudiences(conv, [userId])) {
			this.eventsService.emitToDmExcept(
				parsed.data.conversationId,
				audience.otherUserId,
				"dm:typing",
				{
					conversationId: parsed.data.conversationId,
					senderUserId: projectDmUserId(userId, audience.projection),
					isTyping: parsed.data.isTyping,
				}
			)
		}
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

	// The room exists from confirmation on, and the meeting page opens it before the session
	// is started (lobby, waiting for the other party): its parties may listen from then.
	if (row && !row.endedAt && (row.aptStatus === "in_session" || row.aptStatus === "confirmed")) {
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

/** T-008 §6.1: same rule as HTTP (team threads: the customer or current team staff). */
async function verifyDmMembership(userId: string, conversationId: string): Promise<boolean> {
	const [row] = await db
		.select({
			kind: dmConversations.kind,
			lowUserId: dmConversations.lowUserId,
			highUserId: dmConversations.highUserId,
			customerUserId: dmConversations.customerUserId,
			mergedIntoConversationId: dmConversations.mergedIntoConversationId,
		})
		.from(dmConversations)
		.where(eq(dmConversations.id, conversationId))
		.limit(1)
	if (!row) return false
	const platformRole = row.kind === "team" ? await loadPlatformRole(userId) : null
	return canAccessConversation({ userId, platformRole }, row)
}
