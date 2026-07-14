import type { WebhookEvent } from "livekit-server-sdk"

import { LivekitUsageService } from "./livekit-usage.service"

const mockInsert = jest.fn()
const mockSelect = jest.fn()
const mockUpdate = jest.fn()

jest.mock("./lib/livekit-cost", () => ({
	billableMinutesFromDateRange: jest.fn(() => 2),
	billableMinutesFromSeconds: jest.fn((s: number) => Math.ceil(s / 60)),
	computeLiveKitRoomCost: jest.fn(() => ({
		estimatedCostPhp: 21.11,
		estimatedBandwidthGb: 3,
		rates: {},
	})),
	liveKitCostRatesFromEnv: jest.fn(() => ({})),
}))

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(_code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
		}
	},
}))

jest.mock("@repo/db/schema", () => ({
	appointments: {
		id: "appointments.id",
		enpUserId: "appointments.enp_user_id",
		title: "appointments.title",
		scheduledAt: "appointments.scheduled_at",
	},
	livekitParticipantSessions: {
		id: "livekit_participant_sessions.id",
		sessionRoomId: "livekit_participant_sessions.session_room_id",
		appointmentId: "livekit_participant_sessions.appointment_id",
		enpUserId: "livekit_participant_sessions.enp_user_id",
		participantUserId: "livekit_participant_sessions.participant_user_id",
		participantRole: "livekit_participant_sessions.participant_role",
		joinedAt: "livekit_participant_sessions.joined_at",
		leftAt: "livekit_participant_sessions.left_at",
		billableMinutes: "livekit_participant_sessions.billable_minutes",
		open: "livekit_participant_sessions.open",
		livekitParticipantSid: "livekit_participant_sessions.livekit_participant_sid",
	},
	livekitRoomUsage: {
		sessionRoomId: "livekit_room_usage.session_room_id",
		appointmentId: "livekit_room_usage.appointment_id",
		enpUserId: "livekit_room_usage.enp_user_id",
		webrtcBillableMinutes: "livekit_room_usage.webrtc_billable_minutes",
		egressBillableMinutes: "livekit_room_usage.egress_billable_minutes",
		estimatedBandwidthGb: "livekit_room_usage.estimated_bandwidth_gb",
		estimatedCostUsd: "livekit_room_usage.estimated_cost_usd",
		estimatedCostPhp: "livekit_room_usage.estimated_cost_php",
		finalizedAt: "livekit_room_usage.finalized_at",
	},
	livekitWebhookEvents: {
		eventId: "livekit_webhook_events.event_id",
		eventType: "livekit_webhook_events.event_type",
	},
	sessionRooms: {
		id: "session_rooms.id",
		appointmentId: "session_rooms.appointment_id",
		recordingStartedAt: "session_rooms.recording_started_at",
		recordingStoppedAt: "session_rooms.recording_stopped_at",
		endedAt: "session_rooms.ended_at",
	},
	users: { id: "users.id", name: "users.name", email: "users.email" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		insert: (...args: unknown[]) => mockInsert(...args),
		select: (...args: unknown[]) => mockSelect(...args),
		update: (...args: unknown[]) => mockUpdate(...args),
	},
}))

const mockResolve = jest.fn()
jest.mock("./lib/livekit-room-resolve", () => ({
	resolveAppointmentRoom: (...args: unknown[]) => mockResolve(...args),
}))

function webhookInsertChain(returningRows: unknown[]) {
	const returning = jest.fn().mockResolvedValue(returningRows)
	const onConflictDoNothing = jest.fn().mockReturnValue({ returning })
	const values = jest.fn().mockReturnValue({ onConflictDoNothing })
	mockInsert.mockReturnValue({ values })
}

function baseEvent(overrides: Partial<WebhookEvent> = {}): WebhookEvent {
	return {
		id: "EV_test",
		event: "participant_joined",
		createdAt: 1_700_000_000n,
		room: { name: "qlegal-apt-apt-1", sid: "RM_1" },
		participant: {
			sid: "PA_1",
			identity: "user-client",
			metadata: JSON.stringify({ role: "client" }),
			joinedAt: 1_700_000_000n,
		},
		...overrides,
	} as WebhookEvent
}

describe("LivekitUsageService webhook flow", () => {
	let service: LivekitUsageService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new LivekitUsageService()
		mockResolve.mockResolvedValue({
			appointmentId: "apt-1",
			sessionRoomId: "room-1",
			enpUserId: "enp-1",
		})
	})

	it("ignores duplicate webhook events", async () => {
		webhookInsertChain([])

		await service.handleWebhookEvent(baseEvent())

		expect(mockInsert).toHaveBeenCalledTimes(1)
		expect(mockResolve).not.toHaveBeenCalled()
	})

	it("opens a participant session on participant_joined", async () => {
		const participantValues = jest.fn().mockResolvedValue(undefined)
		mockInsert
			.mockReturnValueOnce({
				values: jest.fn().mockReturnValue({
					onConflictDoNothing: jest.fn().mockReturnValue({
						returning: jest.fn().mockResolvedValue([{ eventId: "EV_test" }]),
					}),
				}),
			})
			.mockReturnValueOnce({ values: participantValues })

		await service.handleWebhookEvent(baseEvent())

		expect(mockResolve).toHaveBeenCalledWith("qlegal-apt-apt-1")
		expect(participantValues).toHaveBeenCalledWith(
			expect.objectContaining({
				sessionRoomId: "room-1",
				participantUserId: "user-client",
				participantRole: "client",
				open: true,
			})
		)
	})

	it("closes an open span on participant_left", async () => {
		webhookInsertChain([{ eventId: "EV_leave" }])

		const limit = jest.fn().mockResolvedValue([
			{
				id: "span-1",
				joinedAt: new Date(1_700_000_000 * 1000),
			},
		])
		const where = jest.fn().mockReturnValue({ limit })
		const from = jest.fn().mockReturnValue({ where })
		mockSelect.mockReturnValue({ from })

		const whereUpdate = jest.fn().mockResolvedValue(undefined)
		const set = jest.fn().mockReturnValue({ where: whereUpdate })
		mockUpdate.mockReturnValue({ set })

		await service.handleWebhookEvent(
			baseEvent({
				id: "EV_leave",
				event: "participant_left",
				createdAt: 1_700_000_070n,
			})
		)

		expect(set).toHaveBeenCalledWith(
			expect.objectContaining({
				open: false,
				billableMinutes: 2,
				durationSeconds: 70,
			})
		)
	})

	it("finalizes room usage on room_finished", async () => {
		webhookInsertChain([{ eventId: "EV_room_done" }])
		const finalizeSpy = jest.spyOn(service, "finalizeRoomUsage").mockResolvedValue(undefined)

		await service.handleWebhookEvent(
			baseEvent({
				id: "EV_room_done",
				event: "room_finished",
			})
		)

		expect(finalizeSpy).toHaveBeenCalledWith("room-1", expect.any(Date))
	})
})
