import { isTlpePaymentSucceeded, TLPE_STATUS_SUCCEEDED } from "./tlpe-status"
import { parseTlpeSyncResponse, syncTlpePayment } from "./tlpe-sync"

const tlpeRequest = jest.fn()

jest.mock("./tlpe.client", () => ({
	tlpeRequest: (...args: unknown[]) => tlpeRequest(...args),
}))

describe("syncTlpePayment", () => {
	beforeEach(() => {
		tlpeRequest.mockReset()
	})

	it("parses nested data.status_code from POST /sync ([docs](https://developers.tlpe.io/post-sync-payment-status/))", async () => {
		tlpeRequest.mockResolvedValue({
			data: {
				transaction_id: "TRX-100",
				status_code: TLPE_STATUS_SUCCEEDED,
				status_description: "Payment successful",
			},
		})

		const result = await syncTlpePayment("TRX-100")
		expect(tlpeRequest).toHaveBeenCalledWith("/sync", {
			method: "POST",
			body: JSON.stringify({ transaction_id: "TRX-100", notify_user: "false" }),
		})
		expect(result.paid).toBe(true)
		expect(result.statusCode).toBe(TLPE_STATUS_SUCCEEDED)
		expect(result.statusMessage).toBe("Payment successful")
		expect(result.merchantReferenceId).toBeNull()
		expect(result.amountPhp).toBeNull()
	})

	it("parses merchant reference and amount for Flow A ownership (PMT-1)", () => {
		tlpeRequest.mockResolvedValue({
			data: {
				transaction_id: "TRX-100",
				status_code: TLPE_STATUS_SUCCEEDED,
				payment: { merchant_reference_id: "intent-1", amount: "305.50" },
			},
		})

		return syncTlpePayment("TRX-100").then(result => {
			expect(result.paid).toBe(true)
			expect(result.merchantReferenceId).toBe("intent-1")
			expect(result.amountPhp).toBe(305)
		})
	})

	it("parses flat status_code when data wrapper is absent", async () => {
		tlpeRequest.mockResolvedValue({
			transaction_id: "TRX-200",
			status_code: "OK.00.10",
			status_message: "Payment pending",
		})

		const result = await syncTlpePayment("TRX-200", { useReportFallback: false })
		expect(result.paid).toBe(false)
		expect(result.statusCode).toBe("OK.00.10")
	})

	it("falls back to GET /report when sync is unpaid (default)", async () => {
		tlpeRequest
			.mockResolvedValueOnce({
				data: { status_code: "OK.00.10", status_description: "Payment pending" },
			})
			.mockResolvedValueOnce({
				transaction_id: "TRX-300",
				result: { status_code: TLPE_STATUS_SUCCEEDED, message: "Payment successful" },
			})

		const result = await syncTlpePayment("TRX-300")
		expect(tlpeRequest).toHaveBeenNthCalledWith(2, "/report/TRX-300", { method: "GET" })
		expect(result.paid).toBe(true)
		expect(result.statusCode).toBe(TLPE_STATUS_SUCCEEDED)
	})

	it("falls back to GET /report when sync is unpaid and fallback is enabled", async () => {
		tlpeRequest
			.mockResolvedValueOnce({
				data: { status_code: "OK.00.10", status_description: "Payment pending" },
			})
			.mockResolvedValueOnce({
				transaction_id: "TRX-300",
				result: { status_code: TLPE_STATUS_SUCCEEDED, message: "Payment successful" },
			})

		const result = await syncTlpePayment("TRX-300", { useReportFallback: true })
		expect(tlpeRequest).toHaveBeenNthCalledWith(2, "/report/TRX-300", { method: "GET" })
		expect(result.paid).toBe(true)
		expect(result.statusCode).toBe(TLPE_STATUS_SUCCEEDED)
	})
})

describe("parseTlpeSyncResponse", () => {
	it("reads camelCase result.statusCode used by some notify-shaped payloads", () => {
		const parsed = parseTlpeSyncResponse(
			{
				data: {
					transaction_id: "TRX-1",
					result: { statusCode: TLPE_STATUS_SUCCEEDED, message: "Payment successful" },
				},
			},
			"fallback"
		)
		expect(parsed.paid).toBe(true)
		expect(parsed.transactionId).toBe("TRX-1")
		expect(parsed.statusMessage).toBe("Payment successful")
	})

	it("parses stringified data blobs", () => {
		const parsed = parseTlpeSyncResponse(
			{
				data: JSON.stringify({
					transaction_id: "TRX-2",
					status_code: TLPE_STATUS_SUCCEEDED,
					status_description: "Payment successful",
				}),
			},
			"fallback"
		)
		expect(parsed.paid).toBe(true)
		expect(parsed.transactionId).toBe("TRX-2")
	})
})

describe("isTlpePaymentSucceeded", () => {
	it("treats OK.00.00 as paid", () => {
		expect(isTlpePaymentSucceeded(TLPE_STATUS_SUCCEEDED)).toBe(true)
		expect(isTlpePaymentSucceeded("OK.00.10")).toBe(false)
		expect(isTlpePaymentSucceeded(null)).toBe(false)
	})
})
