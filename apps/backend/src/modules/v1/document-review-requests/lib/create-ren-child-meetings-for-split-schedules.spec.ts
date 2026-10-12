import { db } from "@/common/database/database.client"

import { createRenChildMeetingsForSplitSchedules } from "./create-ren-child-meetings-for-split-schedules"

jest.mock("@repo/contracts", () => ({
	nonEnpSessionSignerSlots: (slots: { role: string; scheduledAt: string }[]) =>
		slots.filter(slot => slot.role !== "enp"),
	rolesFromSessionSignerSlots: (slots: { role: string }[]) => slots.map(slot => slot.role),
}))

jest.mock("@repo/db/schema", () => ({
	appointments: {
		id: "appointments.id",
		parentAppointmentId: "appointments.parentAppointmentId",
	},
	appointmentDocuments: { appointmentId: "appointmentDocuments.appointmentId" },
	documentReviewRequests: {},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		update: jest.fn(),
		insert: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	env: { APPOINTMENT_SESSION_LEAD_MINUTES: 15 },
}))

jest.mock("@/modules/v1/appointments/lib/compute-can-start", () => ({
	computeCanStart: () => false,
}))

jest.mock("drizzle-orm", () => ({
	eq: (a: unknown, b: unknown) => ({ eq: [a, b] }),
}))

describe("createRenChildMeetingsForSplitSchedules", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns existing child ids without inserting again", async () => {
		const where = jest.fn().mockResolvedValue([{ id: "child-a" }, { id: "child-b" }])
		const from = jest.fn().mockReturnValue({ where })
		;(db.select as jest.Mock).mockReturnValueOnce({ from })

		const ids = await createRenChildMeetingsForSplitSchedules({
			parentAppointmentId: "parent-1",
			row: {
				clientUserId: "client-1",
				enpUserId: "enp-1",
				title: "Affidavit",
				note: null,
				quoteDurationMinutes: 60,
				quoteNotes: null,
				sessionMode: "remote",
				clientAppearanceMode: null,
				appointmentPurpose: "notarization",
				clientRecordingRequested: false,
				enpRecordingRequested: false,
			},
			slots: [
				{ role: "enp", scheduledAt: "2030-09-10T08:00:00.000Z" },
				{ role: "principal", scheduledAt: "2030-09-10T08:00:00.000Z" },
				{ role: "witness", scheduledAt: "2030-09-12T08:00:00.000Z" },
			],
			primaryNotarizationType: "acknowledgment",
		})

		expect(ids).toEqual(["child-a", "child-b"])
		expect(db.insert).not.toHaveBeenCalled()
		expect(db.update).not.toHaveBeenCalled()
	})

	it("creates one child per non-ENP signer and sets parent canStart false", async () => {
		const existingWhere = jest.fn().mockResolvedValue([])
		const docsWhere = jest.fn().mockResolvedValue([])
		;(db.select as jest.Mock)
			.mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: existingWhere }) })
			.mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: docsWhere }) })

		const parentUpdateWhere = jest.fn().mockResolvedValue(undefined)
		;(db.update as jest.Mock).mockReturnValueOnce({
			set: jest.fn().mockReturnValue({ where: parentUpdateWhere }),
		})

		const returning = jest
			.fn()
			.mockResolvedValueOnce([{ id: "child-1" }])
			.mockResolvedValueOnce([{ id: "child-2" }])
		const values = jest.fn().mockReturnValue({ returning })
		;(db.insert as jest.Mock).mockReturnValue({ values })

		const ids = await createRenChildMeetingsForSplitSchedules({
			parentAppointmentId: "parent-1",
			row: {
				clientUserId: "client-1",
				enpUserId: "enp-1",
				title: "Affidavit",
				note: null,
				quoteDurationMinutes: 60,
				quoteNotes: null,
				sessionMode: "remote",
				clientAppearanceMode: null,
				appointmentPurpose: "notarization",
				clientRecordingRequested: false,
				enpRecordingRequested: false,
			},
			slots: [
				{ role: "enp", scheduledAt: "2030-09-10T08:00:00.000Z" },
				{ role: "principal", scheduledAt: "2030-09-10T08:00:00.000Z" },
				{ role: "witness", scheduledAt: "2030-09-12T08:00:00.000Z" },
			],
			primaryNotarizationType: "acknowledgment",
			now: new Date("2030-03-01T12:00:00.000Z"),
		})

		expect(ids).toEqual(["child-1", "child-2"])
		expect(db.update).toHaveBeenCalled()
		expect(values).toHaveBeenCalledTimes(2)
		expect(values.mock.calls[0]![0]).toEqual(
			expect.objectContaining({
				title: "Affidavit · Client",
				parentAppointmentId: "parent-1",
				canStart: false,
			})
		)
		expect(values.mock.calls[1]![0]).toEqual(
			expect.objectContaining({
				title: "Affidavit · Witness",
				parentAppointmentId: "parent-1",
			})
		)
	})
})
