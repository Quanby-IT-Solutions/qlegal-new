import { Logger } from "@nestjs/common"
import type { WebhookEvent } from "livekit-server-sdk"

import { livekitWebhookEvents } from "@repo/db/schema"

import { LivekitUsageService, webhookRoomName } from "./livekit-usage.service"

const ns = (iso: string) => BigInt(new Date(iso).getTime()) * 1_000_000n

const mockInsert = jest.fn()
const mockSelect = jest.fn()
const mockUpdate = jest.fn()
const mockDelete = jest.fn()
/** Stands in for the livekit_webhook_events table; a rolled-back transaction restores it. */
const mockDedupeStore = new Set<string>()
/** Which connection ran a query: "tx" for the open transaction, "db" for the global client. */
const mockConnectionUsed = jest.fn()
const mockTx = {
	insert: (...args: unknown[]) => (mockConnectionUsed("tx", "insert"), mockInsert(...args)),
	select: (...args: unknown[]) => (mockConnectionUsed("tx", "select"), mockSelect(...args)),
	update: (...args: unknown[]) => (mockConnectionUsed("tx", "update"), mockUpdate(...args)),
	delete: (...args: unknown[]) => (mockConnectionUsed("tx", "delete"), mockDelete(...args)),
}
const mockInTx = { current: false }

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
		recordingEgressId: "session_rooms.recording_egress_id",
		recordingStartedAt: "session_rooms.recording_started_at",
		recordingStoppedAt: "session_rooms.recording_stopped_at",
		recordingPriorEgressMinutes: "session_rooms.recording_prior_egress_minutes",
		endedAt: "session_rooms.ended_at",
	},
	users: { id: "users.id", name: "users.name", email: "users.email" },
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		insert: (...args: unknown[]) => (mockConnectionUsed("db", "insert"), mockInsert(...args)),
		select: (...args: unknown[]) => (mockConnectionUsed("db", "select"), mockSelect(...args)),
		update: (...args: unknown[]) => (mockConnectionUsed("db", "update"), mockUpdate(...args)),
		delete: (...args: unknown[]) => (mockConnectionUsed("db", "delete"), mockDelete(...args)),
		transaction: async (cb: (tx: typeof mockTx) => Promise<unknown>) => {
			const snapshot = [...mockDedupeStore]
			mockInTx.current = true
			try {
				return await cb(mockTx)
			} catch (error) {
				// Rollback: nothing the transaction wrote survives, the dedupe row included.
				mockDedupeStore.clear()
				for (const id of snapshot) mockDedupeStore.add(id)
				throw error
			} finally {
				mockInTx.current = false
			}
		},
	},
}))

const mockReconcile = jest.fn().mockResolvedValue(undefined)
jest.mock("./lib/livekit-usage-reconcile", () => ({
	listSessionRoomIdsNeedingReconcile: jest.fn().mockResolvedValue([]),
	reconcileParticipantSessionsFromRoom: (...args: unknown[]) => mockReconcile(...args),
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

		// Only the dedupe insert ran: the handler wrote nothing for the duplicate.
		expect(mockInsert).toHaveBeenCalledTimes(1)
		expect(mockUpdate).not.toHaveBeenCalled()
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

		expect(finalizeSpy).toHaveBeenCalledWith("room-1", expect.any(Date), {}, expect.anything())
	})
})

describe("LivekitUsageService webhook transaction uses one connection", () => {
	let service: LivekitUsageService

	beforeEach(() => {
		jest.clearAllMocks()
		mockDedupeStore.clear()
		service = new LivekitUsageService()
		mockResolve.mockResolvedValue({
			appointmentId: "apt-1",
			sessionRoomId: "room-1",
			enpUserId: "enp-1",
		})
		mockInsert.mockImplementation((table: unknown) => {
			if (table === livekitWebhookEvents) {
				return {
					values: () => ({
						onConflictDoNothing: () => ({ returning: async () => [{ eventId: "EV_room_tx" }] }),
					}),
				}
			}
			return {
				values: () => ({ onConflictDoUpdate: () => Promise.resolve() }),
			}
		})
		// Selects answer by the table passed to `from`.
		mockSelect.mockImplementation(() => {
			let table: { id?: string } | undefined
			const node: Record<string, unknown> = {}
			const passthrough = () => node
			node.from = (next: { id?: string }) => {
				table = next
				return node
			}
			node.innerJoin = passthrough
			node.where = passthrough
			node.limit = passthrough
			node.then = (resolve: (value: unknown) => unknown, reject: (e: unknown) => unknown) => {
				let rows: unknown[] = []
				if (table?.id === "session_rooms.id") {
					rows = [
						{
							id: "room-1",
							appointmentId: "apt-1",
							enpUserId: "enp-1",
							endedAt: new Date("2026-11-14T03:00:00.000Z"),
							recordingEgressId: null,
							recordingStartedAt: null,
							recordingStoppedAt: null,
							recordingPriorEgressMinutes: 0,
						},
					]
				} else if (table?.id === "livekit_participant_sessions.id") {
					// An open span (and, for the sum query, a total of 0).
					rows = [{ id: "span-1", joinedAt: new Date("2026-11-14T02:00:00.000Z"), total: 0 }]
				}
				return Promise.resolve(rows).then(resolve, reject)
			}
			return node
		})
		mockUpdate.mockReturnValue({ set: () => ({ where: () => Promise.resolve() }) })
	})

	afterEach(() => {
		mockInsert.mockReset()
		mockSelect.mockReset()
		mockUpdate.mockReset()
	})

	it("resolves the room before the transaction opens, not inside it", async () => {
		let openWhenResolved: boolean | null = null
		mockResolve.mockImplementation(async () => {
			openWhenResolved = mockInTx.current
			return { appointmentId: "apt-1", sessionRoomId: "room-1", enpUserId: "enp-1" }
		})

		await service.handleWebhookEvent(baseEvent({ id: "EV_room_tx", event: "room_finished" }))

		expect(mockResolve).toHaveBeenCalledTimes(1)
		expect(openWhenResolved).toBe(false)
	})

	it("room_finished finalizes and reconciles on the transaction, never on the global db", async () => {
		await service.handleWebhookEvent(baseEvent({ id: "EV_room_tx", event: "room_finished" }))

		// The reconcile step received the transaction handle.
		expect(mockReconcile).toHaveBeenCalledTimes(1)
		expect(mockReconcile).toHaveBeenCalledWith("room-1", mockTx)

		// Every query inside the webhook ran on tx; none leaked onto the global db.
		const connections = mockConnectionUsed.mock.calls.map(([connection]) => connection)
		expect(connections.length).toBeGreaterThan(0)
		expect(connections).not.toContain("db")
	})

	it("participant_left also runs entirely on the transaction", async () => {
		await service.handleWebhookEvent(
			baseEvent({ id: "EV_room_tx", event: "participant_left", createdAt: 1_700_000_070n })
		)

		const connections = mockConnectionUsed.mock.calls.map(([connection]) => connection)
		expect(connections.length).toBeGreaterThan(0)
		expect(connections).not.toContain("db")
	})
})

describe("LivekitUsageService webhook retry (dedupe row and handler share one transaction)", () => {
	let service: LivekitUsageService

	/** Dedupe inserts go to the fake table; every other insert is the handler's write. */
	function installInserts(handlerInsert: jest.Mock) {
		mockInsert.mockImplementation((table: unknown) => {
			if (table === livekitWebhookEvents) {
				return {
					values: (row: { eventId: string }) => ({
						onConflictDoNothing: () => ({
							returning: async () => {
								if (mockDedupeStore.has(row.eventId)) return []
								mockDedupeStore.add(row.eventId)
								return [{ eventId: row.eventId }]
							},
						}),
					}),
				}
			}
			return {
				values: (...args: unknown[]) => {
					return handlerInsert(...args, mockInTx.current)
				},
			}
		})
	}

	beforeEach(() => {
		jest.clearAllMocks()
		mockDedupeStore.clear()
		service = new LivekitUsageService()
		mockResolve.mockResolvedValue({
			appointmentId: "apt-1",
			sessionRoomId: "room-1",
			enpUserId: "enp-1",
		})
	})

	afterEach(() => {
		mockInsert.mockReset()
	})

	it("a handler failure rolls the dedupe row back, so LiveKit's retry is handled (no delete needed)", async () => {
		const handlerInsert = jest.fn().mockRejectedValueOnce(new Error("db down"))
		handlerInsert.mockResolvedValue(undefined)
		installInserts(handlerInsert)

		await expect(service.handleWebhookEvent(baseEvent())).rejects.toThrow("db down")
		expect(mockDedupeStore.has("EV_test")).toBe(false)

		// The retry is not dropped as a duplicate: it is handled and succeeds.
		await expect(service.handleWebhookEvent(baseEvent())).resolves.toBeUndefined()
		expect(handlerInsert).toHaveBeenCalledTimes(2)
		expect(mockDedupeStore.has("EV_test")).toBe(true)
		expect(mockDelete).not.toHaveBeenCalled()
	})

	it("a crash while handling cannot leave a recorded event whose effects were lost", async () => {
		// The process dies in the middle of the handler: the promise never settles normally.
		const handlerInsert = jest.fn().mockRejectedValue(new Error("process killed"))
		installInserts(handlerInsert)

		await expect(service.handleWebhookEvent(baseEvent())).rejects.toThrow("process killed")

		expect(mockDedupeStore.size).toBe(0)
	})

	it("writes the dedupe row and the handler's rows inside the same transaction", async () => {
		const handlerInsert = jest.fn().mockResolvedValue(undefined)
		installInserts(handlerInsert)

		await service.handleWebhookEvent(baseEvent())

		// The last argument the fake appends is "was a transaction open?".
		expect(handlerInsert).toHaveBeenCalledTimes(1)
		expect(handlerInsert.mock.calls[0]!.at(-1)).toBe(true)
		expect(mockInTx.current).toBe(false)
	})

	it("keeps the dedupe row when the handler succeeds, so a duplicate delivery is ignored", async () => {
		const handlerInsert = jest.fn().mockResolvedValue(undefined)
		installInserts(handlerInsert)

		await service.handleWebhookEvent(baseEvent())
		await service.handleWebhookEvent(baseEvent())

		expect(handlerInsert).toHaveBeenCalledTimes(1)
	})
})

describe("LivekitUsageService egress minutes across segments and runs", () => {
	const at = (time: string) => new Date(`2026-11-14T${time}.000Z`)
	let service: LivekitUsageService
	let insertedValues: Record<string, unknown> | null
	let conflictSet: Record<string, unknown> | null

	/** Select chain that answers by the table passed to `from`. */
	function installSelect(room: Record<string, unknown> | null) {
		mockSelect.mockImplementation(() => {
			let table: unknown
			const node: Record<string, unknown> = {}
			const passthrough = () => node
			node.from = (next: unknown) => {
				table = next
				return node
			}
			node.innerJoin = passthrough
			node.where = passthrough
			node.limit = passthrough
			node.then = (resolve: (value: unknown) => unknown, reject: (e: unknown) => unknown) => {
				const name = String((table as { id?: string; sessionRoomId?: string }).id ?? "")
				let rows: unknown[] = []
				if (name === "session_rooms.id") rows = room ? [room] : []
				return Promise.resolve(rows).then(resolve, reject)
			}
			return node
		})
		mockInsert.mockImplementation(() => ({
			values: (v: Record<string, unknown>) => {
				insertedValues = v
				return {
					onConflictDoUpdate: ({ set }: { set: Record<string, unknown> }) => {
						conflictSet = set
						return Promise.resolve()
					},
				}
			},
		}))
	}

	const baseRoom = {
		id: "room-1",
		appointmentId: "apt-1",
		enpUserId: "enp-1",
		endedAt: at("03:00:00"),
	}

	beforeEach(() => {
		jest.clearAllMocks()
		insertedValues = null
		conflictSet = null
		service = new LivekitUsageService()
	})

	it("bills the current segment alone when nothing was banked (unchanged for a single recording)", async () => {
		installSelect({
			...baseRoom,
			recordingStartedAt: at("01:00:00"),
			recordingStoppedAt: at("01:10:00"),
			recordingPriorEgressMinutes: 0,
		})
		await service.finalizeRoomUsage("room-1", at("03:00:00"))
		expect(insertedValues).toMatchObject({ egressBillableMinutes: 10 })
	})

	it("sums several segments of one run: banked segments plus the current one", async () => {
		installSelect({
			...baseRoom,
			recordingStartedAt: at("02:00:00"),
			recordingStoppedAt: at("02:15:00"),
			// Two earlier segments of 10 and 6 minutes.
			recordingPriorEgressMinutes: 16,
		})
		await service.finalizeRoomUsage("room-1", at("03:00:00"))
		expect(insertedValues).toMatchObject({ egressBillableMinutes: 31 })
		expect(conflictSet).toMatchObject({ egressBillableMinutes: 31 })
	})

	it("sums across reschedule runs: run 1's minutes survive the reopen and run 2 adds to them", async () => {
		// After run 1 ended and the room was reopened, its 45 minutes sit in the banked column and
		// the recording_* columns are clear. Run 2 then records 20 minutes.
		installSelect({
			...baseRoom,
			recordingStartedAt: at("05:00:00"),
			recordingStoppedAt: at("05:20:00"),
			recordingPriorEgressMinutes: 45,
		})
		await service.finalizeRoomUsage("room-1", at("06:00:00"))
		expect(insertedValues).toMatchObject({ egressBillableMinutes: 65 })
	})

	it("does not double count: finalizing twice gives the same total", async () => {
		installSelect({
			...baseRoom,
			recordingStartedAt: at("02:00:00"),
			recordingStoppedAt: at("02:15:00"),
			recordingPriorEgressMinutes: 16,
		})
		await service.finalizeRoomUsage("room-1", at("03:00:00"))
		const first = insertedValues?.egressBillableMinutes
		await service.finalizeRoomUsage("room-1", at("03:00:00"))
		expect(insertedValues?.egressBillableMinutes).toBe(first)
	})

	it("keeps the banked minutes when the current segment has been cleared (between runs)", async () => {
		installSelect({
			...baseRoom,
			recordingStartedAt: null,
			recordingStoppedAt: null,
			recordingPriorEgressMinutes: 45,
		})
		await service.finalizeRoomUsage("room-1", at("03:00:00"))
		expect(insertedValues).toMatchObject({ egressBillableMinutes: 45 })
	})

	it("adds the banked minutes on egress_ended for a later segment too", async () => {
		mockResolve.mockResolvedValue({
			appointmentId: "apt-1",
			sessionRoomId: "room-1",
			enpUserId: "enp-1",
		})
		installSelect({
			recordingEgressId: "egress-9",
			recordingStartedAt: at("02:00:00"),
			recordingStoppedAt: at("02:15:00"),
			recordingPriorEgressMinutes: 16,
		})
		// First insert is the webhook dedupe row, the second the usage upsert.
		const usageSet = jest.fn()
		mockInsert
			.mockReturnValueOnce({
				values: () => ({
					onConflictDoNothing: () => ({ returning: () => Promise.resolve([{ eventId: "EV_e" }]) }),
				}),
			})
			.mockReturnValueOnce({
				values: (v: Record<string, unknown>) => {
					insertedValues = v
					return {
						onConflictDoUpdate: ({ set }: { set: Record<string, unknown> }) => {
							usageSet(set)
							return Promise.resolve()
						},
					}
				},
			})
		await service.handleWebhookEvent({
			id: "EV_e",
			event: "egress_ended",
			createdAt: 1_700_000_000n,
			room: { name: "qlegal-apt-apt-1", sid: "RM_1" },
			egressInfo: { egressId: "egress-9" },
		} as never)
		expect(insertedValues).toMatchObject({ egressBillableMinutes: 31 })
		expect(usageSet).toHaveBeenCalledWith(expect.objectContaining({ egressBillableMinutes: 31 }))
	})

	async function runEgressEnded(
		room: Record<string, unknown>,
		egressInfo: Record<string, unknown> | undefined = { egressId: "egress-9" }
	) {
		mockResolve.mockResolvedValue({
			appointmentId: "apt-1",
			sessionRoomId: "room-1",
			enpUserId: "enp-1",
		})
		installSelect(room)
		const usageSet = jest.fn()
		// Drop any unused queued results from an earlier test (an ignored event never reaches the upsert).
		mockInsert.mockReset()
		mockInsert
			.mockReturnValueOnce({
				values: () => ({
					onConflictDoNothing: () => ({ returning: () => Promise.resolve([{ eventId: "EV_x" }]) }),
				}),
			})
			.mockReturnValueOnce({
				values: (v: Record<string, unknown>) => {
					insertedValues = v
					return {
						onConflictDoUpdate: ({ set }: { set: Record<string, unknown> }) => {
							usageSet(set)
							return Promise.resolve()
						},
					}
				},
			})
		await service.handleWebhookEvent({
			id: "EV_x",
			event: "egress_ended",
			createdAt: 1_700_000_000n,
			room: { name: "qlegal-apt-apt-1", sid: "RM_1" },
			egressInfo,
		} as never)
		return usageSet
	}

	it("ignores egress_ended for an egress the room no longer holds, even with banked minutes", async () => {
		insertedValues = null
		const usageSet = await runEgressEnded({
			recordingEgressId: null,
			recordingStartedAt: null,
			recordingStoppedAt: null,
			recordingPriorEgressMinutes: 45,
		})
		expect(insertedValues).toBeNull()
		expect(usageSet).not.toHaveBeenCalled()
	})

	it("ignores an egress_ended with no egress id instead of applying it to the current segment", async () => {
		insertedValues = null
		const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		const usageSet = await runEgressEnded(
			{
				recordingEgressId: "egress-9",
				recordingStartedAt: at("02:00:00"),
				recordingStoppedAt: null,
				recordingPriorEgressMinutes: 5,
			},
			{}
		)
		expect(insertedValues).toBeNull()
		expect(usageSet).not.toHaveBeenCalled()
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("no egressId"))
		const noId = await runEgressEnded(
			{
				recordingEgressId: "egress-9",
				recordingStartedAt: at("02:00:00"),
				recordingStoppedAt: null,
				recordingPriorEgressMinutes: 5,
			},
			{ endedAt: ns("2026-11-14T02:20:00.000Z") }
		)
		expect(noId).not.toHaveBeenCalled()
		warn.mockRestore()
	})

	it("writes nothing on egress_ended when the current egress has no start", async () => {
		insertedValues = null
		const usageSet = await runEgressEnded({
			recordingEgressId: "egress-9",
			recordingStartedAt: null,
			recordingStoppedAt: null,
			recordingPriorEgressMinutes: 0,
		})
		expect(insertedValues).toBeNull()
		expect(usageSet).not.toHaveBeenCalled()
	})

	describe("an open segment gets a real end", () => {
		it("bills an open segment up to the room's close, never 0", async () => {
			installSelect({
				...baseRoom,
				recordingEgressId: "egress-1",
				recordingStartedAt: at("01:00:00"),
				recordingStoppedAt: null,
				recordingPriorEgressMinutes: 0,
			})
			await service.finalizeRoomUsage("room-1", at("03:00:00"))
			expect(insertedValues).toMatchObject({ egressBillableMinutes: 120 })
		})

		it("uses the egress end time when it is known", async () => {
			installSelect({
				...baseRoom,
				recordingEgressId: "egress-1",
				recordingStartedAt: at("01:00:00"),
				recordingStoppedAt: null,
				recordingPriorEgressMinutes: 10,
			})
			await service.finalizeRoomUsage("room-1", at("03:00:00"), {
				openSegmentEndedAt: at("01:30:00"),
			})
			expect(insertedValues).toMatchObject({ egressBillableMinutes: 40 })
		})

		it("adds nothing for a claim placeholder that never became an egress", async () => {
			installSelect({
				...baseRoom,
				recordingEgressId: "claiming:abc",
				recordingStartedAt: at("01:00:00"),
				recordingStoppedAt: null,
				recordingPriorEgressMinutes: 7,
			})
			await service.finalizeRoomUsage("room-1", at("03:00:00"))
			expect(insertedValues).toMatchObject({ egressBillableMinutes: 7 })
		})
	})

	describe("egress_ended only touches the current segment", () => {
		async function egressEnded(
			room: Record<string, unknown>,
			egressInfo: Record<string, unknown> | undefined,
			createdAt = 1_700_000_000n
		) {
			mockResolve.mockResolvedValue({
				appointmentId: "apt-1",
				sessionRoomId: "room-1",
				enpUserId: "enp-1",
			})
			installSelect(room)
			const usageValues: Array<Record<string, unknown>> = []
			mockInsert.mockReset()
			mockInsert
				.mockReturnValueOnce({
					values: () => ({
						onConflictDoNothing: () => ({
							returning: () => Promise.resolve([{ eventId: "EV_e2" }]),
						}),
					}),
				})
				.mockReturnValue({
					values: (v: Record<string, unknown>) => {
						usageValues.push(v)
						return { onConflictDoUpdate: () => Promise.resolve() }
					},
				})
			await service.handleWebhookEvent({
				id: "EV_e2",
				event: "egress_ended",
				createdAt,
				room: { name: "qlegal-apt-apt-1", sid: "RM_1" },
				egressInfo,
			} as never)
			return usageValues
		}

		it("ignores an event of an older egress: it cannot set the current segment's end", async () => {
			const writes = await egressEnded(
				{
					recordingEgressId: "egress-2",
					recordingStartedAt: at("05:00:00"),
					recordingStoppedAt: null,
					recordingPriorEgressMinutes: 30,
				},
				{ egressId: "egress-1", endedAt: ns("2026-11-14T01:30:00.000Z") },
				BigInt(at("05:40:00").getTime() / 1000)
			)
			expect(writes).toHaveLength(0)
		})

		it("ignores an event for an egress the room no longer holds (already banked)", async () => {
			const writes = await egressEnded(
				{
					recordingEgressId: null,
					recordingStartedAt: null,
					recordingStoppedAt: null,
					recordingPriorEgressMinutes: 45,
				},
				{ egressId: "egress-1" }
			)
			expect(writes).toHaveLength(0)
		})

		it("the current egress's event ends the segment at the egress end time, not the webhook time", async () => {
			const writes = await egressEnded(
				{
					recordingEgressId: "egress-2",
					recordingStartedAt: at("02:00:00"),
					recordingStoppedAt: null,
					recordingPriorEgressMinutes: 5,
				},
				{ egressId: "egress-2", endedAt: ns("2026-11-14T02:20:00.000Z") },
				// The webhook is delivered an hour later.
				BigInt(at("03:20:00").getTime() / 1000)
			)
			expect(writes).toHaveLength(1)
			expect(writes[0]).toMatchObject({ egressBillableMinutes: 25 })
		})

		it("falls back to the webhook time when the egress carries no end time", async () => {
			const writes = await egressEnded(
				{
					recordingEgressId: "egress-2",
					recordingStartedAt: at("02:00:00"),
					recordingStoppedAt: null,
					recordingPriorEgressMinutes: 0,
				},
				{ egressId: "egress-2" },
				BigInt(at("02:10:00").getTime() / 1000)
			)
			expect(writes[0]).toMatchObject({ egressBillableMinutes: 10 })
		})
	})
})

describe("LivekitUsageService webhook: room lookup only for handled events", () => {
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

	it.each(["room_started", "track_published", "track_unpublished", "ingress_started"] as const)(
		"%s skips the room lookup but is still recorded for dedupe",
		async event => {
			webhookInsertChain([{ eventId: "EV_other" }])

			await service.handleWebhookEvent(baseEvent({ id: "EV_other", event }))

			expect(mockResolve).not.toHaveBeenCalled()
			// The dedupe row is the only write: the handler does nothing for these.
			expect(mockInsert).toHaveBeenCalledTimes(1)
			expect(mockUpdate).not.toHaveBeenCalled()
			expect(mockReconcile).not.toHaveBeenCalled()
		}
	)

	it.each([
		"participant_joined",
		"participant_left",
		"participant_connection_aborted",
		"room_finished",
		"egress_ended",
	] as const)("%s still resolves the room", async event => {
		webhookInsertChain([])

		await service.handleWebhookEvent(baseEvent({ id: "EV_handled", event }))

		expect(mockResolve).toHaveBeenCalledTimes(1)
		expect(mockResolve).toHaveBeenCalledWith("qlegal-apt-apt-1")
	})

	it("an event without an id is skipped before any lookup", async () => {
		await service.handleWebhookEvent(baseEvent({ id: "  " }))

		expect(mockResolve).not.toHaveBeenCalled()
		expect(mockInsert).not.toHaveBeenCalled()
	})
})

describe("webhookRoomName", () => {
	const ev = (overrides: Record<string, unknown>) => baseEvent(overrides as Partial<WebhookEvent>)

	it.each([
		"participant_joined",
		"participant_left",
		"participant_connection_aborted",
		"room_finished",
	] as const)("is the room name for %s", event => {
		expect(webhookRoomName(ev({ event }))).toBe("qlegal-apt-apt-1")
	})

	it("is undefined for handled events that carry no room", () => {
		expect(webhookRoomName(ev({ event: "room_finished", room: undefined }))).toBeUndefined()
	})

	it("egress_ended prefers the room name, then the egress's own room name", () => {
		expect(webhookRoomName(ev({ event: "egress_ended" }))).toBe("qlegal-apt-apt-1")
		expect(
			webhookRoomName(
				ev({ event: "egress_ended", room: undefined, egressInfo: { roomName: "qlegal-apt-apt-2" } })
			)
		).toBe("qlegal-apt-apt-2")
		expect(webhookRoomName(ev({ event: "egress_ended", room: undefined }))).toBeUndefined()
	})

	it.each([
		"room_started",
		"track_published",
		"track_unpublished",
		"egress_started",
		"egress_updated",
		"ingress_started",
		"ingress_ended",
	] as const)("is undefined for %s, even though the event names a room", event => {
		expect(webhookRoomName(ev({ event }))).toBeUndefined()
	})
})
