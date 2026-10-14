import { Logger } from "@nestjs/common"

import { AppointmentsAbandonedSessionsCron } from "./appointments-abandoned-sessions.cron"
import type { AbandonedSessionCandidate } from "./lib/abandoned-session"

// The real services pull in env validation and the whole appointments graph; the cron only
// needs their shape, and the constructor-metadata imports must still resolve.
jest.mock("./appointments.service", () => ({ AppointmentsService: class {} }))
jest.mock("@/services/livekit/livekit-token.service", () => ({ LiveKitTokenService: class {} }))
jest.mock("@/common/distributed-lock/distributed-lock.service", () => ({
	DistributedLockService: class {},
}))

const candidate = (
	id: string,
	over: Partial<AbandonedSessionCandidate> = {}
): AbandonedSessionCandidate => ({
	appointmentId: id,
	liveRoomNames: [`room-${id}`],
	openParticipantSessions: 0,
	...over,
})

function build(opts: {
	candidates: AbandonedSessionCandidate[]
	canQuery?: boolean
	counts?: Record<string, number | Error>
	endImpl?: (id: string) => Promise<{ status: "ended" } | { status: "skipped"; reason: string }>
}) {
	const appointments = {
		listAbandonedSessionCandidates: jest
			.fn()
			.mockResolvedValue({ candidates: opts.candidates, next: null }),
		endAbandonedSession: jest.fn(opts.endImpl ?? (async () => ({ status: "ended" as const }))),
	}
	const livekit = {
		canQueryRoomPresence: jest.fn().mockReturnValue(opts.canQuery ?? true),
		countRoomParticipants: jest.fn(async (room: string) => {
			const v = opts.counts?.[room] ?? 0
			if (v instanceof Error) throw v
			return v
		}),
	}
	const locks = {
		held: false,
		withLock: jest.fn(async (_n: string, _ttl: number, fn: () => Promise<unknown>) => {
			if (locks.held) return undefined
			locks.held = true
			try {
				return await fn()
			} finally {
				locks.held = false
			}
		}),
	}
	const cron = new AppointmentsAbandonedSessionsCron(
		locks as never,
		appointments as never,
		livekit as never
	)
	return { cron, appointments, livekit, locks }
}

describe("AppointmentsAbandonedSessionsCron", () => {
	let errorSpy: jest.SpyInstance
	beforeEach(() => {
		errorSpy = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined)
		jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined)
	})
	afterEach(() => jest.restoreAllMocks())

	it("ends an abandoned session when nobody is connected", async () => {
		const { cron, appointments } = build({ candidates: [candidate("a")] })
		await expect(cron.sweep()).resolves.toEqual({ ended: 1, kept: 0, failed: 0 })
		expect(appointments.endAbandonedSession).toHaveBeenCalledWith("a", expect.any(Date))
	})

	it("does nothing when there are no candidates (within the hour is filtered by the query)", async () => {
		const { cron, appointments } = build({ candidates: [] })
		await expect(cron.sweep()).resolves.toEqual({ ended: 0, kept: 0, failed: 0 })
		expect(appointments.endAbandonedSession).not.toHaveBeenCalled()
	})

	it("leaves a session alone when someone is connected in LiveKit", async () => {
		const { cron, appointments } = build({
			candidates: [candidate("a")],
			counts: { "room-a": 1 },
		})
		await expect(cron.sweep()).resolves.toEqual({ ended: 0, kept: 1, failed: 0 })
		expect(appointments.endAbandonedSession).not.toHaveBeenCalled()
	})

	it("trusts LiveKit over stale open participant rows", async () => {
		const { cron, appointments } = build({
			candidates: [candidate("a", { openParticipantSessions: 2 })],
			counts: { "room-a": 0 },
		})
		await cron.sweep()
		expect(appointments.endAbandonedSession).toHaveBeenCalledTimes(1)
	})

	it("fails safe and logs when the presence lookup fails", async () => {
		const { cron, appointments } = build({
			candidates: [candidate("a")],
			counts: { "room-a": new Error("livekit 503") },
		})
		await expect(cron.sweep()).resolves.toEqual({ ended: 0, kept: 0, failed: 1 })
		expect(appointments.endAbandonedSession).not.toHaveBeenCalled()
		expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("a left unchanged: livekit 503"))
	})

	it("falls back to open participant rows only when LiveKit is not configured", async () => {
		const connected = build({
			candidates: [candidate("a", { openParticipantSessions: 1 })],
			canQuery: false,
		})
		await expect(connected.cron.sweep()).resolves.toMatchObject({ ended: 0, kept: 1 })
		expect(connected.livekit.countRoomParticipants).not.toHaveBeenCalled()

		const empty = build({ candidates: [candidate("b")], canQuery: false })
		await expect(empty.cron.sweep()).resolves.toMatchObject({ ended: 1 })
	})

	it("ends a session that has no live room (nothing to be connected to)", async () => {
		const { cron, appointments } = build({ candidates: [candidate("a", { liveRoomNames: [] })] })
		await cron.sweep()
		expect(appointments.endAbandonedSession).toHaveBeenCalledTimes(1)
	})

	it("treats a session as connected if any one of its rooms has a participant", async () => {
		const { cron, appointments } = build({
			candidates: [candidate("a", { liveRoomNames: ["r1", "r2"] })],
			counts: { r2: 1 },
		})
		await expect(cron.sweep()).resolves.toMatchObject({ kept: 1, ended: 0 })
		expect(appointments.endAbandonedSession).not.toHaveBeenCalled()
	})

	it("continues the batch after one failure", async () => {
		const { cron, appointments } = build({
			candidates: [candidate("a"), candidate("b"), candidate("c")],
			endImpl: async id => {
				if (id === "b") throw new Error("db down")
				return { status: "ended" }
			},
		})
		await expect(cron.sweep()).resolves.toEqual({ ended: 2, kept: 0, failed: 1 })
		expect(appointments.endAbandonedSession).toHaveBeenCalledTimes(3)
	})

	it("counts a raced/no-longer-in-session row as kept, not ended", async () => {
		const { cron } = build({
			candidates: [candidate("a")],
			endImpl: async () => ({ status: "skipped", reason: "Appointment is no longer in session." }),
		})
		await expect(cron.sweep()).resolves.toEqual({ ended: 0, kept: 1, failed: 0 })
	})

	it("walks past a page of sessions it keeps to reach newer abandoned ones", async () => {
		const { cron, appointments } = build({ candidates: [], counts: { "room-old": 1 } })
		const cursor = { scheduledAt: new Date("2026-10-01T00:00:00.000Z"), id: "old" }
		appointments.listAbandonedSessionCandidates
			.mockResolvedValueOnce({ candidates: [candidate("old")], next: cursor })
			.mockResolvedValueOnce({ candidates: [candidate("new")], next: null })

		await expect(cron.sweep()).resolves.toEqual({ ended: 1, kept: 1, failed: 0 })
		expect(appointments.listAbandonedSessionCandidates).toHaveBeenNthCalledWith(
			2,
			expect.any(Date),
			50,
			cursor
		)
		expect(appointments.endAbandonedSession).toHaveBeenCalledWith("new", expect.any(Date))
	})

	it("stops after the page limit so one run stays bounded", async () => {
		const { cron, appointments } = build({ candidates: [] })
		const cursor = { scheduledAt: new Date("2026-10-01T00:00:00.000Z"), id: "x" }
		appointments.listAbandonedSessionCandidates.mockResolvedValue({ candidates: [], next: cursor })

		await cron.sweep()
		expect(appointments.listAbandonedSessionCandidates).toHaveBeenCalledTimes(20)
	})

	it("does not run twice concurrently", async () => {
		const { cron, appointments, locks } = build({ candidates: [candidate("a")] })
		let release!: () => void
		appointments.listAbandonedSessionCandidates.mockImplementationOnce(
			() => new Promise(res => (release = () => res({ candidates: [candidate("a")], next: null })))
		)
		const first = cron.endAbandonedSessions()
		await Promise.resolve()
		await cron.endAbandonedSessions() // lock held: skipped
		expect(locks.withLock).toHaveBeenCalledTimes(2)
		expect(appointments.listAbandonedSessionCandidates).toHaveBeenCalledTimes(1)
		release()
		await first
		expect(appointments.endAbandonedSession).toHaveBeenCalledTimes(1)
	})

	it("swallows a failure while listing candidates so the scheduler survives", async () => {
		const { cron, appointments } = build({ candidates: [] })
		appointments.listAbandonedSessionCandidates.mockRejectedValueOnce(new Error("boom"))
		await expect(cron.endAbandonedSessions()).resolves.toBeUndefined()
		expect(errorSpy).toHaveBeenCalled()
	})
})
