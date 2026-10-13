import { PgDialect } from "drizzle-orm/pg-core"

import { AppointmentsService } from "./appointments.service"

// PAL-127: DB-level behaviour of ending an abandoned session. The service is built without its
// constructor (its dependency graph is the whole backend); only the collaborators this path
// touches are supplied.
jest.mock("@/config/env.config", () => ({
	env: new Proxy({}, { get: () => undefined }),
}))

const updateReturning = jest.fn()
const insertValues = jest.fn()
const selectQueue: unknown[][] = []
const whereArgs: unknown[] = []

jest.mock("@/common/database/database.client", () => {
	const selectChain = () => {
		const chain: Record<string, unknown> = {}
		for (const m of ["from", "orderBy", "innerJoin", "leftJoin"]) {
			chain[m] = () => chain
		}
		chain.where = (w: unknown) => {
			whereArgs.push(w)
			return chain
		}
		chain.limit = () => Promise.resolve(selectQueue.shift() ?? [])
		// Awaiting the chain directly (no .limit) resolves too.
		chain.then = (res: (v: unknown) => unknown) =>
			Promise.resolve(selectQueue.shift() ?? []).then(res)
		return chain
	}
	return {
		db: {
			select: () => selectChain(),
			update: () => ({ set: () => ({ where: () => ({ returning: updateReturning }) }) }),
			insert: () => ({ values: insertValues }),
		},
	}
})

type Service = AppointmentsService & Record<string, unknown>

function build() {
	const events = { emitToUser: jest.fn() }
	const sessions = { endRoomForAppointment: jest.fn().mockResolvedValue(undefined) }
	const svc = Object.create(AppointmentsService.prototype) as Service
	Object.assign(svc, {
		events,
		sessions,
		log: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
		notifySecretaryUsersForEnp: jest.fn(),
	})
	return { svc, events, sessions }
}

const row = {
	id: "apt-1",
	clientUserId: "client-1",
	enpUserId: "enp-1",
	scheduledAt: new Date("2026-10-09T04:00:00.000Z"),
	durationMinutes: 60,
}

describe("AppointmentsService.endAbandonedSession", () => {
	beforeEach(() => {
		updateReturning.mockReset()
		insertValues.mockReset().mockResolvedValue(undefined)
		selectQueue.length = 0
	})

	it("ends the session, closes the room, records the reason and emits to both parties", async () => {
		updateReturning.mockResolvedValue([row])
		const { svc, events, sessions } = build()

		await expect(svc.endAbandonedSession("apt-1")).resolves.toEqual({ status: "ended" })

		expect(sessions.endRoomForAppointment).toHaveBeenCalledWith("apt-1")
		expect(insertValues).toHaveBeenCalledWith(
			expect.objectContaining({
				actorUserId: null,
				eventType: "appointment.session_auto_ended",
				targetId: "apt-1",
				payload: expect.objectContaining({ reason: "auto-ended: abandoned" }),
			})
		)
		expect(events.emitToUser).toHaveBeenCalledWith("client-1", "appointments:updated", {
			appointmentId: "apt-1",
			status: "ended",
		})
		expect(events.emitToUser).toHaveBeenCalledWith("enp-1", "appointments:updated", {
			appointmentId: "apt-1",
			status: "ended",
		})
	})

	it("is a no-op when the appointment is no longer in_session (idempotent / raced manual End)", async () => {
		updateReturning.mockResolvedValue([])
		const { svc, events, sessions } = build()

		await expect(svc.endAbandonedSession("apt-1")).resolves.toMatchObject({ status: "skipped" })
		expect(sessions.endRoomForAppointment).not.toHaveBeenCalled()
		expect(insertValues).not.toHaveBeenCalled()
		expect(events.emitToUser).not.toHaveBeenCalled()
	})

	it("still reports ended and emits when the audit write fails", async () => {
		updateReturning.mockResolvedValue([row])
		insertValues.mockRejectedValue(new Error("audit down"))
		const { svc, events } = build()

		await expect(svc.endAbandonedSession("apt-1")).resolves.toEqual({ status: "ended" })
		expect(events.emitToUser).toHaveBeenCalled()
	})
})

describe("AppointmentsService.listAbandonedSessionCandidates", () => {
	beforeEach(() => {
		selectQueue.length = 0
	})

	it("returns only sessions past end + 1h, with their live rooms and open participant rows", async () => {
		const now = new Date("2026-10-09T06:30:00.000Z")
		selectQueue.push(
			[
				{ id: "old", scheduledAt: new Date("2026-10-09T04:00:00.000Z"), durationMinutes: 60 }, // ended 05:00
				{ id: "recent", scheduledAt: new Date("2026-10-09T05:30:00.000Z"), durationMinutes: 60 }, // ends 06:30
			],
			[{ appointmentId: "old", livekitRoomName: "room-old" }],
			[{ appointmentId: "old" }, { appointmentId: "old" }]
		)
		const { svc } = build()

		await expect(svc.listAbandonedSessionCandidates(now)).resolves.toEqual({
			candidates: [
				{ appointmentId: "old", liveRoomNames: ["room-old"], openParticipantSessions: 2 },
			],
			next: null,
		})
	})

	it("returns nothing, and runs no presence queries, when nothing is past the limit", async () => {
		selectQueue.push([
			{ id: "recent", scheduledAt: new Date("2026-10-09T05:30:00.000Z"), durationMinutes: 60 },
		])
		const { svc } = build()
		await expect(
			svc.listAbandonedSessionCandidates(new Date("2026-10-09T06:30:00.000Z"))
		).resolves.toEqual({ candidates: [], next: null })
	})

	it("applies the fallback duration to a row without one", async () => {
		selectQueue.push(
			[{ id: "nodur", scheduledAt: new Date("2026-10-09T04:00:00.000Z"), durationMinutes: 0 }],
			[],
			[]
		)
		const { svc } = build()
		// fallback 60 min => ends 05:00, limit 06:00; at 06:30 it is past
		await expect(
			svc.listAbandonedSessionCandidates(new Date("2026-10-09T06:30:00.000Z"))
		).resolves.toEqual({
			candidates: [{ appointmentId: "nodur", liveRoomNames: [], openParticipantSessions: 0 }],
			next: null,
		})
	})

	it("never selects in-person sessions (no video room; the notarial-book publish ends them)", async () => {
		whereArgs.length = 0
		selectQueue.push([])
		const { svc } = build()
		await svc.listAbandonedSessionCandidates(new Date("2026-10-09T06:30:00.000Z"))

		const { sql: compiled, params } = new PgDialect().sqlToQuery(whereArgs[0] as never)
		expect(compiled).toMatch(/"session_mode" <> \$\d+/)
		expect(params).toContain("in_person")
	})

	it("returns a cursor after the last row of a full page, even when no row on it is due", async () => {
		const lastAt = new Date("2026-10-09T05:45:00.000Z")
		selectQueue.push([
			{ id: "r1", scheduledAt: new Date("2026-10-09T05:30:00.000Z"), durationMinutes: 60 },
			{ id: "r2", scheduledAt: lastAt, durationMinutes: 60 },
		])
		const { svc } = build()
		await expect(
			svc.listAbandonedSessionCandidates(new Date("2026-10-09T06:30:00.000Z"), 2)
		).resolves.toEqual({ candidates: [], next: { scheduledAt: lastAt, id: "r2" } })
	})
})
