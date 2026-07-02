jest.mock("./tlpe.client", () => ({
	tlpeRequest: jest.fn(),
}))

import { tlpeRequest } from "./tlpe.client"
import { refundTlpePayment, reverseTlpePayment } from "./tlpe-refund"

const mockTlpeRequest = tlpeRequest as jest.Mock

describe("tlpe-refund", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("posts full reversal with transaction id and reason", async () => {
		mockTlpeRequest.mockResolvedValue({
			data: {
				transaction_id: "tlpe-123",
				status_code: "OK.06.00",
				status_description: "Reversal successful",
			},
		})

		const result = await reverseTlpePayment({
			transactionId: "tlpe-123",
			reason: "Cancelled transaction",
		})

		expect(mockTlpeRequest).toHaveBeenCalledWith(
			"/reversal",
			expect.objectContaining({
				method: "POST",
				body: JSON.stringify({
					transaction_id: "tlpe-123",
					notify_user: "false",
					reason: "Cancelled transaction",
				}),
			})
		)
		expect(result.succeeded).toBe(true)
		expect(result.kind).toBe("reversal")
	})

	it("posts full refund and detects pending status", async () => {
		mockTlpeRequest.mockResolvedValue({
			data: {
				transaction_id: "tlpe-456",
				status_code: "OK.02.10",
				status_description: "Full refund pending",
			},
		})

		const result = await refundTlpePayment({
			transactionId: "tlpe-456",
			reason: "Admin refund",
		})

		expect(mockTlpeRequest).toHaveBeenCalledWith("/refund", expect.any(Object))
		expect(result.pending).toBe(true)
		expect(result.succeeded).toBe(false)
		expect(result.kind).toBe("refund")
	})

	it("treats already-refunded TLPE response as succeeded", async () => {
		mockTlpeRequest.mockResolvedValue({
			data: {
				transaction_id: "tlpe-456",
				status_code: "ER.20.20",
				status_description: "Transaction is already refunded",
			},
		})

		const result = await refundTlpePayment({
			transactionId: "tlpe-456",
			reason: "Reconcile external refund",
		})

		expect(result.succeeded).toBe(true)
		expect(result.kind).toBe("refund")
	})

	it("treats already-reversed TLPE response as succeeded", async () => {
		mockTlpeRequest.mockResolvedValue({
			data: {
				status_code: "ER.30.20",
				status_description: "Transaction is already reversed",
			},
		})

		const result = await reverseTlpePayment({
			transactionId: "tlpe-789",
			reason: "Reconcile external reversal",
		})

		expect(result.succeeded).toBe(true)
		expect(result.kind).toBe("reversal")
	})
})
