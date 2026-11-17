import { ForbiddenException, Inject, Injectable, Optional } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import type { Server } from "socket.io"

import {
	PARTNER_WEBHOOK_SINK,
	type PartnerWebhookSink,
} from "@/modules/v1/partner-webhooks/partner-webhook-sink"

import { EventsWsMetricsService } from "./events-ws.metrics"
import { dmRoom, isStaffDmRoom, sessionRoom, userRoom } from "./events-ws.rooms"

/**
 * Server-side emit helpers for feature modules (sessions, DMs, notifications).
 * Uses the same room naming as {@link EventsGateway}.
 */
@Injectable()
export class EventsService {
	private server: Server | null = null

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

	emitToDm(conversationId: string, event: string, data: unknown): void {
		this.server?.to(dmRoom(conversationId)).emit(event, data)
	}

	/**
	 * Emit to the sockets in a DM room except those of `exceptUserId`. A DM room only ever holds
	 * its two participants, so this reaches exactly the other participant's open chats; used to
	 * send each participant their own projection of a frame (T-009 Fix A).
	 */
	emitToDmExcept(conversationId: string, exceptUserId: string, event: string, data: unknown): void {
		this.server?.to(dmRoom(conversationId)).except(userRoom(exceptUserId)).emit(event, data)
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
	 * T-008 §4: after a role change, tell the user's tabs to refetch bootstrap (`role:changed`
	 * carries the display label only, never the raw role) and drop their sockets from every
	 * staff-only DM room. Re-joining goes through the membership check again.
	 */
	async onUserRoleChanged(userId: string, data: { roleLabel: string }): Promise<void> {
		this.emitToUser(userId, "role:changed", { roleLabel: data.roleLabel })
		if (!this.server) return
		const sockets = await this.server.in(userRoom(userId)).fetchSockets()
		for (const socket of sockets) {
			for (const room of socket.rooms) {
				if (isStaffDmRoom(room)) socket.leave(room)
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
