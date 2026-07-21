import { tryConfirmAppointmentAfterOnlineBookingPayment } from "./confirm-booking-quote-payment"

jest.mock("@/config/env.config", () => ({
	env: {
		APPOINTMENT_SESSION_LEAD_MINUTES: 15,
	},
}))

jest.mock("@repo/db/schema", () => ({
	appointments: { id: "id", status: "status" },
}))

const selectLimit = jest.fn()
const updateSet = jest.fn()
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
			set: (...args: unknown[]) => {
				updateSet(...args)
				return { where: updateWhere }
			},
		})),
	},
}))

function createQuoteSentRow(overrides?: Record<string, unknown>) {
	return {
		id: "apt-1",
		status: "quote_sent",
		clientUserId: "client-1",
		enpUserId: "enp-1",
		scheduledAt: new Date("2030-06-25T10:00:00.000Z"),
		durationMinutes: 60,
		...overrides,
	}
}

describe("tryConfirmAppointmentAfterOnlineBookingPayment", () => {
	const emitUpdated = jest.fn()

	beforeEach(() => {
		jest.clearAllMocks()
		updateWhere.mockResolvedValue(undefined)
	})

	it("returns false when appointment is missing", async () => {
		selectLimit.mockResolvedValue([])

		await expect(
			tryConfirmAppointmentAfterOnlineBookingPayment("apt-missing", emitUpdated)
		).resolves.toBe(false)
		expect(updateSet).not.toHaveBeenCalled()
		expect(emitUpdated).not.toHaveBeenCalled()
	})

	it("returns false when status is not quote_sent", async () => {
		selectLimit.mockResolvedValue([createQuoteSentRow({ status: "confirmed" })])

		await expect(
			tryConfirmAppointmentAfterOnlineBookingPayment("apt-1", emitUpdated)
		).resolves.toBe(false)
		expect(updateSet).not.toHaveBeenCalled()
		expect(emitUpdated).not.toHaveBeenCalled()
	})

	it("confirms quote_sent appointments and emits update", async () => {
		selectLimit.mockResolvedValue([createQuoteSentRow()])

		await expect(
			tryConfirmAppointmentAfterOnlineBookingPayment("apt-1", emitUpdated)
		).resolves.toBe(true)

		expect(updateSet).toHaveBeenCalledWith(
			expect.objectContaining({
				status: "confirmed",
				bookingPaymentMethod: "online",
				confirmedAt: expect.any(Date),
				canStart: expect.any(Boolean),
				updatedAt: expect.any(Date),
			})
		)
		expect(updateWhere).toHaveBeenCalled()
		expect(emitUpdated).toHaveBeenCalledWith("client-1", "enp-1")
	})

	it("sets canStart true when now is within the lead window", async () => {
		const now = new Date("2030-06-25T09:50:00.000Z")
		jest.useFakeTimers()
		jest.setSystemTime(now)

		selectLimit.mockResolvedValue([
			createQuoteSentRow({
				scheduledAt: new Date("2030-06-25T10:00:00.000Z"),
				durationMinutes: 60,
			}),
		])

		await tryConfirmAppointmentAfterOnlineBookingPayment("apt-1", emitUpdated)

		expect(updateSet).toHaveBeenCalledWith(expect.objectContaining({ canStart: true }))
		jest.useRealTimers()
	})

	it("sets canStart false when now is before the lead window", async () => {
		const now = new Date("2030-06-25T09:00:00.000Z")
		jest.useFakeTimers()
		jest.setSystemTime(now)

		selectLimit.mockResolvedValue([
			createQuoteSentRow({
				scheduledAt: new Date("2030-06-25T10:00:00.000Z"),
				durationMinutes: 60,
			}),
		])

		await tryConfirmAppointmentAfterOnlineBookingPayment("apt-1", emitUpdated)

		expect(updateSet).toHaveBeenCalledWith(expect.objectContaining({ canStart: false }))
		jest.useRealTimers()
	})

	it("sets canStart false when the session window has already ended", async () => {
		const now = new Date("2030-06-25T11:30:00.000Z")
		jest.useFakeTimers()
		jest.setSystemTime(now)

		selectLimit.mockResolvedValue([
			createQuoteSentRow({
				scheduledAt: new Date("2030-06-25T10:00:00.000Z"),
				durationMinutes: 60,
			}),
		])

		await tryConfirmAppointmentAfterOnlineBookingPayment("apt-1", emitUpdated)

		expect(updateSet).toHaveBeenCalledWith(expect.objectContaining({ canStart: false }))
		jest.useRealTimers()
	})
})
