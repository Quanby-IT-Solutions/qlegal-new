import { restoreAppointmentAfterRefundRejection } from "./restore-appointment-after-refund-rejection"

jest.mock("@/config/env.config", () => ({
	env: {
		APPOINTMENT_SESSION_LEAD_MINUTES: 15,
	},
}))

jest.mock("@repo/db/schema", () => ({
	appointments: { id: "id", status: "status" },
}))

const selectLimit = jest.fn()
const updateWhere = jest.fn()

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => ({
			from: jest.fn(() => ({
				where: jest.fn(() => ({
					limit: selectLimit,
				})),
			})),
		})),
		update: jest.fn(() => ({
			set: jest.fn(() => ({
				where: updateWhere,
			})),
		})),
	},
}))

describe("restoreAppointmentAfterRefundRejection", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		updateWhere.mockResolvedValue(undefined)
	})

	it("restores a cancelled appointment to its previous confirmed status", async () => {
		const scheduledAt = new Date("2030-06-25T10:00:00.000Z")
		selectLimit.mockResolvedValue([
			{
				id: "apt-1",
				status: "cancelled",
				clientUserId: "client-1",
				enpUserId: "enp-1",
				scheduledAt,
				durationMinutes: 60,
			},
		])

		const result = await restoreAppointmentAfterRefundRejection({
			appointmentId: "apt-1",
			previousStatus: "confirmed",
		})

		expect(result).toEqual({
			appointmentId: "apt-1",
			clientUserId: "client-1",
			enpUserId: "enp-1",
			restoredStatus: "confirmed",
		})
		expect(updateWhere).toHaveBeenCalled()
	})

	it("no-ops when the appointment is not cancelled", async () => {
		selectLimit.mockResolvedValue([
			{
				id: "apt-1",
				status: "confirmed",
				clientUserId: "client-1",
				enpUserId: "enp-1",
				scheduledAt: new Date(),
				durationMinutes: 60,
			},
		])

		const result = await restoreAppointmentAfterRefundRejection({
			appointmentId: "apt-1",
			previousStatus: "confirmed",
		})

		expect(result).toBeNull()
		expect(updateWhere).not.toHaveBeenCalled()
	})

	it("defaults to confirmed when previous status was not stored", async () => {
		selectLimit.mockResolvedValue([
			{
				id: "apt-1",
				status: "cancelled",
				clientUserId: "client-1",
				enpUserId: "enp-1",
				scheduledAt: new Date("2030-06-25T10:00:00.000Z"),
				durationMinutes: 60,
			},
		])

		const result = await restoreAppointmentAfterRefundRejection({
			appointmentId: "apt-1",
			previousStatus: null,
		})

		expect(result?.restoredStatus).toBe("confirmed")
	})
})
