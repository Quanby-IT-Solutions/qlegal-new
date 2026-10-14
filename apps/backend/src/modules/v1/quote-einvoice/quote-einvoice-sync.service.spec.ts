import {
	ESNAPPED_MAX_ISSUE_ATTEMPTS,
	QuoteEinvoiceSyncService,
} from "./quote-einvoice-sync.service"

let intentRows: Record<string, unknown>[] = []

jest.mock("@/config/env.config", () => ({ env: { ESNAPPED_ENABLED: "true" } }))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => ({
			from: jest.fn(() => ({
				where: jest.fn(() => ({
					limit: jest.fn(async () => intentRows),
				})),
			})),
		})),
	},
}))

jest.mock("@/modules/v1/appointments/appointments.service", () => ({
	AppointmentsService: class {},
}))
jest.mock("@/modules/v1/signed/ctc-payment.service", () => ({ CtcPaymentService: class {} }))
jest.mock("@/modules/v1/wallet/wallet.service", () => ({ WalletService: class {} }))

function makeIntent(overrides: Record<string, unknown> = {}) {
	return {
		id: "intent-1",
		provider: "esnapped",
		purpose: "meeting_booking",
		status: "processing",
		amount: 1500,
		externalId: "inv-1",
		metadata: {
			merchantReference: "QL-ABC123",
			esnappedReferenceNo: "ES-0001",
			billerooCompanyCode: "A1B",
			sentAt: "2026-09-01T00:00:00.000Z",
		},
		...overrides,
	}
}

describe("QuoteEinvoiceSyncService", () => {
	const quoteEinvoice = {
		isEnabled: jest.fn(() => true),
		markSupersededPaidHandled: jest.fn(),
		listIntentsForSync: jest.fn(),
		attemptIssue: jest.fn(),
		pollIntent: jest.fn(),
	}
	const appointments = { confirmEsnappedMeetingPayment: jest.fn(async () => true) }
	const ctcPayments = { confirmEsnappedPayment: jest.fn(async () => true) }
	const wallet = {
		creditFromSupersededEsnappedInvoice: jest.fn(async () => ({ creditedPhp: 1500 })),
	}

	let service: QuoteEinvoiceSyncService

	beforeEach(() => {
		jest.clearAllMocks()
		intentRows = [makeIntent()]
		service = new QuoteEinvoiceSyncService(
			quoteEinvoice as never,
			appointments as never,
			ctcPayments as never,
			wallet as never
		)
	})

	describe("confirmPaidIntent", () => {
		it("confirms a paid booking intent", async () => {
			await expect(service.confirmPaidIntent("intent-1", "esnapped_poll")).resolves.toBe(
				"confirmed"
			)
			expect(appointments.confirmEsnappedMeetingPayment).toHaveBeenCalledWith("intent-1")
		})

		it("routes CTC intents to the CTC payment service", async () => {
			intentRows = [makeIntent({ purpose: "ctc_request" })]

			await service.confirmPaidIntent("intent-1", "esnapped_poll")

			expect(ctcPayments.confirmEsnappedPayment).toHaveBeenCalledWith("intent-1")
			expect(appointments.confirmEsnappedMeetingPayment).not.toHaveBeenCalled()
		})

		it("credits the wallet once when a superseded invoice gets paid", async () => {
			const superseded = makeIntent({
				status: "cancelled",
				metadata: {
					...makeIntent().metadata,
					supersededAt: "2026-09-02T00:00:00.000Z",
					supersededReason: "Quote revised",
				},
			})
			intentRows = [superseded]

			await expect(service.confirmPaidIntent("intent-1", "esnapped_poll")).resolves.toBe("refunded")
			expect(wallet.creditFromSupersededEsnappedInvoice).toHaveBeenCalledTimes(1)
			expect(quoteEinvoice.markSupersededPaidHandled).toHaveBeenCalledWith("intent-1")
			expect(appointments.confirmEsnappedMeetingPayment).not.toHaveBeenCalled()

			intentRows = [
				{
					...superseded,
					metadata: { ...superseded.metadata, supersededPaidHandledAt: "2026-09-03T00:00:00.000Z" },
				},
			]
			await expect(service.confirmPaidIntent("intent-1", "esnapped_poll")).resolves.toBe("ignored")
			expect(wallet.creditFromSupersededEsnappedInvoice).toHaveBeenCalledTimes(1)
		})

		it("ignores non-e-Snapped intents", async () => {
			intentRows = [makeIntent({ provider: "tlpe" })]

			await expect(service.confirmPaidIntent("intent-1", "test")).resolves.toBe("ignored")
		})

		it("ignores failed intents", async () => {
			intentRows = [makeIntent({ status: "failed" })]

			await expect(service.confirmPaidIntent("intent-1", "test")).resolves.toBe("ignored")
			expect(appointments.confirmEsnappedMeetingPayment).not.toHaveBeenCalled()
		})
	})

	describe("syncOpenIntents", () => {
		it("does nothing when e-Snapped is disabled", async () => {
			quoteEinvoice.isEnabled.mockReturnValueOnce(false)

			await expect(service.syncOpenIntents()).resolves.toEqual({
				issued: 0,
				confirmed: 0,
				refunded: 0,
			})
			expect(quoteEinvoice.listIntentsForSync).not.toHaveBeenCalled()
		})

		it("retries unsent invoices, skips exhausted ones, and confirms paid polls", async () => {
			const unsent = makeIntent({ id: "unsent", metadata: { issueAttempts: 1 } })
			const exhausted = makeIntent({
				id: "exhausted",
				metadata: { issueAttempts: ESNAPPED_MAX_ISSUE_ATTEMPTS },
			})
			const sent = makeIntent({ id: "intent-1" })
			quoteEinvoice.listIntentsForSync.mockResolvedValue([unsent, exhausted, sent])
			quoteEinvoice.attemptIssue.mockResolvedValue({
				...unsent,
				metadata: { sentAt: "2026-09-01T00:00:00.000Z" },
			})
			quoteEinvoice.pollIntent.mockResolvedValue({ status: "paid", paid: true, intent: sent })

			const result = await service.syncOpenIntents()

			expect(quoteEinvoice.attemptIssue).toHaveBeenCalledTimes(1)
			expect(quoteEinvoice.attemptIssue).toHaveBeenCalledWith("unsent")
			expect(quoteEinvoice.pollIntent).toHaveBeenCalledWith(sent, { force: true })
			expect(result).toEqual({ issued: 1, confirmed: 1, refunded: 0 })
		})

		it("keeps going when one intent fails", async () => {
			const a = makeIntent({ id: "a" })
			const b = makeIntent({ id: "intent-1" })
			quoteEinvoice.listIntentsForSync.mockResolvedValue([a, b])
			quoteEinvoice.pollIntent
				.mockRejectedValueOnce(new Error("network"))
				.mockResolvedValueOnce({ status: "paid", paid: true, intent: b })

			const result = await service.syncOpenIntents()

			expect(result.confirmed).toBe(1)
		})
	})
})
