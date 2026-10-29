import { ForbiddenException, Inject, Injectable, Optional } from "@nestjs/common"
import type { Server } from "socket.io"

import {
	PARTNER_WEBHOOK_SINK,
	type PartnerWebhookSink,
} from "@/modules/v1/partner-webhooks/partner-webhook-sink"

import { EventsWsMetricsService } from "./events-ws.metrics"
import { dmRoom, sessionRoom, userRoom } from "./events-ws.rooms"

type SocketServer = Server & {
	in?: (room: string) => { fetchSockets?: () => Promise<unknown[]> }
}

/**
 * Server-side emit helpers for feature modules (sessions, DMs, notifications).
 * Uses the same room naming as {@link EventsGateway}.
 */
@Injectable()
export class EventsService {
	private server: Server | null = null
	/** Deck (and similar) runs this when an authenticated socket joins `user:<id>`. */
	private userSocketConnectedHandler: ((userId: string) => void) | null = null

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

	onUserSocketConnected(handler: (userId: string) => void): void {
		this.userSocketConnectedHandler = handler
	}

	notifyUserSocketConnected(userId: string): void {
		const id = userId.trim()
		if (!id) return
		this.userSocketConnectedHandler?.(id)
	}

	/**
	 * User ids in `userIds` that currently have an authenticated `/events` socket.
	 * Room lookup goes through the Socket.IO adapter, so a connection on another
	 * instance still counts when the Redis adapter is enabled.
	 */
	async connectedUserIds(userIds: string[]): Promise<Set<string>> {
		const ids = [...new Set(userIds.map(id => id.trim()).filter(Boolean))]
		const connected = new Set<string>()
		const lookup = (this.server as SocketServer | null)?.in
		if (!lookup || ids.length === 0) return connected

		await Promise.all(
			ids.map(async userId => {
				try {
					const sockets = await lookup(userRoom(userId)).fetchSockets?.()
					if (sockets && sockets.length > 0) connected.add(userId)
				} catch {
					// A missing adapter must not make every notary look offline.
				}
			})
		)
		return connected
	}

	emitToSession(roomId: string, event: string, data: unknown): void {
		this.server?.to(sessionRoom(roomId)).emit(event, data)
	}

	emitToDm(conversationId: string, event: string, data: unknown): void {
		this.server?.to(dmRoom(conversationId)).emit(event, data)
	}

	/**
	 * Push to every tab where the target user has an authenticated connection.
	 */
	emitToUser(targetUserId: string, event: string, data: unknown): void {
		this.server?.to(userRoom(targetUserId)).emit(event, data)
		this.partnerWebhooks?.enqueueUserEvent(targetUserId, event, data)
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
