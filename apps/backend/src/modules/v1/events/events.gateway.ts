import { Logger } from "@nestjs/common"
import {
	OnGatewayConnection,
	OnGatewayDisconnect,
	OnGatewayInit,
	SubscribeMessage,
	WebSocketGateway,
	WebSocketServer,
} from "@nestjs/websockets"
import { Server, Socket } from "socket.io"

/**
 * WebSocket gateway stub for real-time events.
 * Emits scripted events for:
 *  - bulk SC sync progress
 *  - exam timer warnings
 *  - appointment inbox updates
 */
@WebSocketGateway({
	namespace: "/events",
	cors: { origin: "*" },
})
export class EventsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
	@WebSocketServer()
	server!: Server

	private readonly logger = new Logger(EventsGateway.name)

	afterInit() {
		this.logger.log("Events WebSocket gateway initialized")
	}

	handleConnection(client: Socket) {
		this.logger.log(`Client connected: ${client.id}`)
	}

	handleDisconnect(client: Socket) {
		this.logger.log(`Client disconnected: ${client.id}`)
	}

	@SubscribeMessage("ping")
	handlePing(client: Socket) {
		client.emit("pong", { timestamp: new Date().toISOString() })
	}

	/**
	 * Trigger scripted SC sync progress updates.
	 * Client sends: { actIds: string[] }
	 * Server emits: "sc-sync-progress" events with progress updates.
	 */
	@SubscribeMessage("trigger-sc-sync")
	async handleScSync(client: Socket, payload: { actIds: string[] }) {
		const total = payload.actIds.length
		for (let i = 0; i < total; i++) {
			await this.delay(500)
			client.emit("sc-sync-progress", {
				actId: payload.actIds[i],
				current: i + 1,
				total,
				status: i === total - 1 ? "complete" : "syncing",
				message: `Syncing act ${i + 1} of ${total}...`,
			})
		}
		client.emit("sc-sync-complete", {
			total,
			succeeded: total,
			failed: 0,
		})
	}

	/**
	 * Trigger exam timer warning.
	 * Client sends: { attemptId: string, minutesRemaining: number }
	 * Server emits: "exam-timer-warning" events.
	 */
	@SubscribeMessage("trigger-exam-timer")
	async handleExamTimer(client: Socket, payload: { attemptId: string; minutesRemaining: number }) {
		const warnings = [10, 5, 1]
		for (const minutes of warnings) {
			if (payload.minutesRemaining >= minutes) {
				await this.delay(1000)
				client.emit("exam-timer-warning", {
					attemptId: payload.attemptId,
					minutesRemaining: minutes,
					severity: minutes <= 1 ? "critical" : minutes <= 5 ? "warning" : "info",
				})
			}
		}
	}

	/**
	 * Trigger appointment inbox update.
	 * Client sends: (empty or {})
	 * Server emits: "appointment-update" with a mock new appointment notification.
	 */
	@SubscribeMessage("trigger-appointment-update")
	async handleAppointmentUpdate(client: Socket) {
		await this.delay(300)
		client.emit("appointment-update", {
			type: "new_request",
			appointmentId: `apt_ws_${Date.now()}`,
			clientName: "New Client via WS",
			title: "Urgent Notarization Request",
			scheduledAt: new Date(Date.now() + 3600000).toISOString(),
			timestamp: new Date().toISOString(),
		})
	}

	private delay(ms: number): Promise<void> {
		return new Promise(resolve => setTimeout(resolve, ms))
	}
}
