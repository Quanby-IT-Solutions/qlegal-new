import { tryConfirmAppointmentAfterOnlineBookingPayment } from "./confirm-booking-quote-payment"

jest.mock("@repo/db/schema", () => ({
	appointments: { id: "id", status: "status" },
	documentReviewRequests: { quoteAppointmentId: "quoteAppointmentId" },
}))

const selectLimit = jest.fn()
const updateSet = jest.fn()
const updateWhere = jest.fn()
let updateCall = 0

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
				updateCall += 1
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
		updateCall = 0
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

	it("confirms quote_sent appointments instantly and emits update", async () => {
		selectLimit.mockResolvedValue([createQuoteSentRow()])

		await expect(
			tryConfirmAppointmentAfterOnlineBookingPayment("apt-1", emitUpdated)
		).resolves.toBe(true)

		expect(updateSet).toHaveBeenCalledWith(
			expect.objectContaining({
				status: "confirmed",
				bookingPaymentMethod: "online",
				confirmedAt: expect.any(Date),
				scheduledAt: expect.any(Date),
				canStart: true,
				updatedAt: expect.any(Date),
			})
		)
		expect(updateWhere).toHaveBeenCalled()
		expect(emitUpdated).toHaveBeenCalledWith("client-1", "enp-1")
	})

	it("always sets canStart true for instant booking", async () => {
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

		expect(updateSet).toHaveBeenCalledWith(
			expect.objectContaining({
				canStart: true,
				scheduledAt: now,
			})
		)
		jest.useRealTimers()
	})
})
