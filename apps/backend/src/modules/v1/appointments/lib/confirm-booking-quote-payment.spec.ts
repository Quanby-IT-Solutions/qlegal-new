import { createEmailAdapter } from "@/services/email/email-adapter.provider"
import { tryReserveEnbEntriesForPaidQuote } from "@/modules/v1/registry/lib/reserve-enb-on-quote-paid"

import { tryConfirmAppointmentAfterOnlineBookingPayment } from "./confirm-booking-quote-payment"
import { assertEnpSlotsAvailable } from "./enp-slot-guard"

jest.mock("@repo/db/schema", () => ({
	appointments: { id: "id", status: "status" },
	users: { id: "id", name: "name", email: "email" },
}))

jest.mock("@/config/env.config", () => ({
	env: { APPOINTMENT_SESSION_LEAD_MINUTES: 15 },
	publicAppUrl: () => "https://app.test",
}))

jest.mock("@/services/email/email-adapter.provider", () => ({
	createEmailAdapter: jest.fn(),
}))

jest.mock("@/modules/v1/registry/lib/reserve-enb-on-quote-paid", () => ({
	tryReserveEnbEntriesForPaidQuote: jest.fn().mockResolvedValue(undefined),
}))

jest.mock("./enp-slot-guard", () => ({
	assertEnpSlotsAvailable: jest.fn(async () => undefined),
	withEnpSlotOccupancyLock: jest.fn(
		async (_enpUserId: string, run: (tx: unknown) => Promise<unknown>) => {
			const { db } = jest.requireMock("@/common/database/database.client") as { db: unknown }
			return run(db)
		}
	),
}))

const selectLimit = jest.fn()
const updateSet = jest.fn()
const updateWhere = jest.fn()
/** Recipient rows for the confirmation email; the appointment lookup still goes through limit(). */
const recipientRows = jest.fn<Promise<unknown[]>, []>()

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => ({
			from: jest.fn(() => ({
				// `where()` is awaited directly by the recipient lookup and chained with
				// `.limit()` by the appointment lookup, so it has to serve both shapes.
				where: jest.fn(() => {
					const chain: Record<string, unknown> = { limit: selectLimit }
					chain.then = (
						resolve: (value: unknown[]) => unknown,
						reject: (reason: unknown) => unknown
					) => recipientRows().then(resolve, reject)
					return chain
				}),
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
		// appointments.title is notNull in the schema; the .ics builder relies on it.
		title: "Deed of Absolute Sale",
		description: null,
		location: "Makati City",
		meetingUrl: null,
		...overrides,
	}
}

const mockCreateEmailAdapter = createEmailAdapter as jest.MockedFunction<typeof createEmailAdapter>

describe("tryConfirmAppointmentAfterOnlineBookingPayment", () => {
	const emitUpdated = jest.fn()

	beforeEach(() => {
		jest.clearAllMocks()
		updateWhere.mockResolvedValue(undefined)
		// Default: no recipients, so the pre-existing cases send no email.
		recipientRows.mockResolvedValue([])
		mockCreateEmailAdapter.mockReturnValue({ sendTransactional: jest.fn() } as never)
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
	})

	it("confirms without overwriting the quoted schedule to now", async () => {
		const scheduledAt = new Date("2030-06-25T10:00:00.000Z")
		const now = new Date("2030-06-25T09:00:00.000Z")
		jest.useFakeTimers()
		jest.setSystemTime(now)
		selectLimit.mockResolvedValue([createQuoteSentRow({ scheduledAt, durationMinutes: 60 })])

		await expect(
			tryConfirmAppointmentAfterOnlineBookingPayment("apt-1", emitUpdated)
		).resolves.toBe(true)

		expect(updateSet).toHaveBeenCalledWith(
			expect.objectContaining({
				status: "confirmed",
				bookingPaymentMethod: "online",
				confirmedAt: now,
				canStart: false,
				updatedAt: now,
			})
		)
		expect(updateSet.mock.calls[0][0].scheduledAt).toBeUndefined()
		expect(emitUpdated).toHaveBeenCalledWith("client-1", "enp-1")
		jest.useRealTimers()
	})

	it("sets canStart true only inside the lead window", async () => {
		const scheduledAt = new Date("2030-06-25T10:00:00.000Z")
		const now = new Date("2030-06-25T09:50:00.000Z")
		jest.useFakeTimers()
		jest.setSystemTime(now)
		selectLimit.mockResolvedValue([createQuoteSentRow({ scheduledAt, durationMinutes: 60 })])

		await tryConfirmAppointmentAfterOnlineBookingPayment("apt-1", emitUpdated)

		expect(updateSet).toHaveBeenCalledWith(
			expect.objectContaining({
				canStart: true,
			})
		)
		jest.useRealTimers()
	})

	it("notifies payment side effects after confirmation", async () => {
		selectLimit.mockResolvedValue([createQuoteSentRow()])
		const onConfirmed = jest.fn()

		await expect(
			tryConfirmAppointmentAfterOnlineBookingPayment("apt-1", emitUpdated, onConfirmed)
		).resolves.toBe(true)

		expect(onConfirmed).toHaveBeenCalledWith("apt-1")
		expect(tryReserveEnbEntriesForPaidQuote).toHaveBeenCalledWith("apt-1")
	})
	it("emails the client and notary with the calendar file", async () => {
		selectLimit.mockResolvedValue([createQuoteSentRow()])
		recipientRows.mockResolvedValue([
			{ id: "client-1", name: "Test Client", email: "testclient01@yopmail.com" },
			{ id: "enp-1", name: "Atty. M. Reyes", email: "notary@yahoo.com" },
		])
		const sendTransactional = jest.fn()
		mockCreateEmailAdapter.mockReturnValue({ sendTransactional } as never)

		await expect(
			tryConfirmAppointmentAfterOnlineBookingPayment("apt-1", emitUpdated)
		).resolves.toBe(true)

		// Regression: paying online confirmed the appointment and emailed nobody, because the
		// confirmation email lived only in the service method this path never calls.
		expect(sendTransactional).toHaveBeenCalledTimes(2)
		expect(sendTransactional.mock.calls.map(c => c[0])).toEqual([
			"testclient01@yopmail.com",
			"notary@yahoo.com",
		])
		expect(sendTransactional.mock.calls.every(c => c[1] === "appointment_confirmed")).toBe(true)
		const opts = sendTransactional.mock.calls[0][3] as { attachments: Array<{ filename: string }> }
		expect(opts.attachments[0]?.filename).toBe("appointment.ics")
		expect((sendTransactional.mock.calls[0][2] as Record<string, string>).enpName).toBe(
			"Atty. M. Reyes"
		)
	})

	it("still confirms the payment when the email fails", async () => {
		selectLimit.mockResolvedValue([createQuoteSentRow()])
		recipientRows.mockResolvedValue([{ id: "client-1", name: "C", email: "c@yopmail.com" }])
		mockCreateEmailAdapter.mockReturnValue({
			sendTransactional: jest.fn().mockRejectedValue(new Error("Resend error 403")),
		} as never)

		// This runs inside a payment webhook; throwing would make the provider retry a payment
		// that already succeeded.
		await expect(
			tryConfirmAppointmentAfterOnlineBookingPayment("apt-1", emitUpdated)
		).resolves.toBe(true)
		expect(updateSet).toHaveBeenCalled()
	})

	it("re-checks ENP occupancy, excluding this appointment, before confirming", async () => {
		selectLimit.mockResolvedValue([createQuoteSentRow()])

		await tryConfirmAppointmentAfterOnlineBookingPayment("apt-1", emitUpdated)

		expect(assertEnpSlotsAvailable).toHaveBeenCalledWith(
			expect.objectContaining({
				enpUserId: "enp-1",
				excludeAppointmentIds: ["apt-1"],
			})
		)
	})

	it("sends no email when the appointment was already confirmed", async () => {
		selectLimit.mockResolvedValue([createQuoteSentRow({ status: "confirmed" })])
		const sendTransactional = jest.fn()
		mockCreateEmailAdapter.mockReturnValue({ sendTransactional } as never)

		await tryConfirmAppointmentAfterOnlineBookingPayment("apt-1", emitUpdated)

		expect(sendTransactional).not.toHaveBeenCalled()
	})
})
