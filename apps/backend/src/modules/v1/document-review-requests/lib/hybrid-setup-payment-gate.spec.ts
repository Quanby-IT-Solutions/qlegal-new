import {
	assertQuoteAppointmentHybridSetupConfirmed,
	assertQuoteAppointmentPaymentNotInFlight,
	quoteAppointmentAwaitingHybridConfirmation,
	quoteAppointmentPaymentInFlight,
} from "./hybrid-setup-payment-gate"

const mockRows: { value: unknown[] } = { value: [] }

jest.mock("@/common/database/database.client", () => {
	const node: Record<string, unknown> = {}
	for (const key of ["from", "where"]) node[key] = jest.fn(() => node)
	node.limit = jest.fn(async () => mockRows.value)
	return { db: { select: jest.fn(() => node) } }
})

jest.mock("@/config/env.config", () => ({ env: { PAYMENT_INTENT_PENDING_MAX_AGE_MINUTES: 60 } }))

const unconfirmed = {
	sessionMode: "hybrid",
	hybridParticipants: [{ email: "w@example.com" }],
	hybridSetupConfirmedAt: null,
	hybridSetupLockedAt: null,
}

describe("hybrid setup payment gate", () => {
	it("blocks a quote appointment whose hybrid review is not confirmed", async () => {
		mockRows.value = [unconfirmed]
		await expect(quoteAppointmentAwaitingHybridConfirmation("appt-1")).resolves.toBe(true)
		await expect(assertQuoteAppointmentHybridSetupConfirmed("appt-1")).rejects.toThrow(
			/confirm your signing setup/i
		)
	})

	it("allows confirmed hybrid reviews", async () => {
		mockRows.value = [{ ...unconfirmed, hybridSetupConfirmedAt: new Date() }]
		await expect(quoteAppointmentAwaitingHybridConfirmation("appt-1")).resolves.toBe(false)
		await expect(assertQuoteAppointmentHybridSetupConfirmed("appt-1")).resolves.toBeUndefined()
	})

	it("allows appointments that are not a review quote shell", async () => {
		mockRows.value = []
		await expect(quoteAppointmentAwaitingHybridConfirmation("appt-1")).resolves.toBe(false)
		await expect(assertQuoteAppointmentHybridSetupConfirmed("appt-1")).resolves.toBeUndefined()
	})

	it("reports a checkout in progress on the quote shell", async () => {
		mockRows.value = [{ id: "pi-1" }]
		await expect(quoteAppointmentPaymentInFlight("appt-1")).resolves.toBe(true)
		await expect(assertQuoteAppointmentPaymentNotInFlight("appt-1")).rejects.toThrow(/in progress/)
		mockRows.value = []
		await expect(quoteAppointmentPaymentInFlight("appt-1")).resolves.toBe(false)
		await expect(assertQuoteAppointmentPaymentNotInFlight("appt-1")).resolves.toBeUndefined()
		await expect(assertQuoteAppointmentPaymentNotInFlight(null)).resolves.toBeUndefined()
	})
})
