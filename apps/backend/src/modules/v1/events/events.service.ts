import { ForbiddenException, Inject, Injectable, Logger, Optional } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import type { Server } from "socket.io"

import {
	PARTNER_WEBHOOK_SINK,
	type PartnerWebhookSink,
} from "@/modules/v1/partner-webhooks/partner-webhook-sink"

import { EventsWsMetricsService } from "./events-ws.metrics"
import {
	customerDmRoom,
	dmAudienceRoom,
	dmAudienceRoomConversationId,
	sessionRoom,
	staffDmRoom,
	userRoom,
} from "./events-ws.rooms"
import { loadDmSocketAccess } from "./lib/dm-membership"

/**
 * Server-side emit helpers for feature modules (sessions, DMs, notifications).
 * Uses the same room naming as {@link EventsGateway}.
 */
@Injectable()
export class EventsService {
	private server: Server | null = null
	private readonly logger = new Logger(EventsService.name)

	constructor(
		private readonly metrics: EventsWsMetricsService,
		@Optional()
		@Inject(PARTNER_WEBHOOK_SINK)
		private readonly partnerWebhooks?: PartnerWebhookSink
	) {}

	/**
	 * Called once from {@link EventsGateway} after the Socket.IO server is ready.
	 */
	attachServer(server: Server): void {
		this.server = server
	}

	emitToSession(roomId: string, event: string, data: unknown): void {
		this.server?.to(sessionRoom(roomId)).emit(event, data)
	}

	/** A frame with nothing audience-specific in it (system messages): both audience rooms. */
	emitToDm(conversationId: string, event: string, data: unknown): void {
		this.server?.to([staffDmRoom(conversationId), customerDmRoom(conversationId)]).emit(event, data)
	}

	/**
	 * One audience's copy of a DM frame (T-009 Fix A, T-008 review M2): only the sockets in that
	 * audience's room, except those of `exceptUserId` (the other participant of the pair). Staff
	 * copies never reach a customer-room socket, so a demoted staff member (moved by
	 * {@link onUserRoleChanged}) stops receiving them at once.
	 */
	emitToDmAudience(
		conversationId: string,
		viewerIsStaff: boolean,
		exceptUserId: string,
		event: string,
		data: unknown
	): void {
		this.server
			?.to(dmAudienceRoom(conversationId, viewerIsStaff))
			.except(userRoom(exceptUserId))
			.emit(event, data)
	}

	/**
	 * Push to every tab where the target user has an authenticated connection.
	 *
	 * SE-5: object payloads are stamped with `eventId` (unique per emit call) and
	 * `emittedAtMs` (a per-resource version) so subscribers can drop duplicate and
	 * out-of-order deliveries. Emits happen after the owning transaction commits.
	 */
	emitToUser(targetUserId: string, event: string, data: unknown): void {
		const payload = stampRealtimeEvent(data)
		this.server?.to(userRoom(targetUserId)).emit(event, payload)
		this.partnerWebhooks?.enqueueUserEvent(targetUserId, event, payload)
	}

	/**
	 * T-008 §4 / review M2: after a role change, tell the user's tabs to refetch bootstrap
	 * (`role:changed` carries the display label only, never the raw role) and re-check every DM
	 * room their sockets are in against the committed DB role: each socket leaves both audience
	 * rooms and rejoins only the one for its new role, and only while it still has access (a
	 * demoted staff member loses a team thread outright).
	 */
	async onUserRoleChanged(userId: string, data: { roleLabel: string }): Promise<void> {
		this.emitToUser(userId, "role:changed", { roleLabel: data.roleLabel })
		if (!this.server) return
		try {
			await this.moveDmSocketsAfterRoleChange(userId)
		} catch (error) {
			// Fail closed: sockets that couldn't be re-checked are dropped, so none keeps a room it may
			// have lost. Rejoining goes through `join-dm`, which re-checks access.
			this.logger.warn(
				`role-change room eviction failed user=${userId}; disconnecting their sockets: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
			this.server.in(userRoom(userId)).disconnectSockets(true)
		}
	}

	private async moveDmSocketsAfterRoleChange(userId: string): Promise<void> {
		if (!this.server) return
		const sockets = await this.server.in(userRoom(userId)).fetchSockets()
		const conversationIds = new Set<string>()
		for (const socket of sockets) {
			for (const room of socket.rooms) {
				const conversationId = dmAudienceRoomConversationId(room)
				if (conversationId) conversationIds.add(conversationId)
			}
		}
		for (const conversationId of conversationIds) {
			const access = await loadDmSocketAccess(userId, conversationId)
			for (const socket of sockets) {
				if (
					!socket.rooms.has(staffDmRoom(conversationId)) &&
					!socket.rooms.has(customerDmRoom(conversationId))
				) {
					continue
				}
				socket.leave(staffDmRoom(conversationId))
				socket.leave(customerDmRoom(conversationId))
				if (access.allowed) socket.join(dmAudienceRoom(conversationId, access.viewerIsStaff))
			}
		}
	}

	/**
	 * Same as {@link emitToUser} but rejects when the acting user is not the recipient.
	 * Use from user-scoped HTTP/oRPC handlers to prevent mis-wired cross-user pushes.
	 */
	emitToUserScoped(actorUserId: string, targetUserId: string, event: string, data: unknown): void {
		if (actorUserId !== targetUserId) {
			this.metrics.onCrossUserReject(actorUserId, targetUserId, event)
			throw new ForbiddenException("Cross-user WebSocket emit rejected")
		}
		this.emitToUser(targetUserId, event, data)
	}
}

/** Adds eventId/emittedAtMs to a plain object payload; leaves everything else untouched. */
function stampRealtimeEvent(data: unknown): unknown {
	if (typeof data !== "object" || data === null || Array.isArray(data)) return data
	if ("eventId" in data) return data
	return { ...data, eventId: randomUUID(), emittedAtMs: Date.now() }
}
