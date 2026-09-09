import { describe, expect, it } from "vitest"

import { sortAppointmentsEarliestFirst } from "./appointment-sorting"

describe("sortAppointmentsEarliestFirst", () => {
	it("orders scheduled appointments from earliest to latest without mutating the input", () => {
		const appointments = [
			{ id: "old", scheduledAt: "2026-09-08T09:00:00.000Z" },
			{ id: "latest", scheduledAt: "2026-09-08T11:00:00.000Z" },
			{ id: "middle", scheduledAt: "2026-09-08T10:00:00.000Z" },
		]

		const sorted = sortAppointmentsEarliestFirst(appointments)

		expect(sorted.map(appointment => appointment.id)).toEqual(["old", "middle", "latest"])
		expect(appointments.map(appointment => appointment.id)).toEqual(["old", "latest", "middle"])
	})
})
