import {
	extractTlpeTransactionIdFromCheckoutUrl,
	resolveTlpeCheckoutExternalId,
	resolveTlpeSyncTransactionIds,
	resolveTlpeUndoTransactionId,
} from "./tlpe-sync-transaction-ids"

describe("resolveTlpeCheckoutExternalId", () => {
	it("returns TLPE transaction id when present", () => {
		expect(resolveTlpeCheckoutExternalId("260618025336MPV1496", "intent-1")).toBe(
			"260618025336MPV1496"
		)
	})

	it("returns null when TLPE id is missing or same as merchant reference", () => {
		expect(resolveTlpeCheckoutExternalId(null, "intent-1")).toBeNull()
		expect(resolveTlpeCheckoutExternalId("intent-1", "intent-1")).toBeNull()
	})
})

describe("extractTlpeTransactionIdFromCheckoutUrl", () => {
	it("reads id query param from hosted checkout URL", () => {
		expect(
			extractTlpeTransactionIdFromCheckoutUrl(
				"https://test-pwp.tlpe.io/web/checkout?id=TRX-CHECKOUT-1"
			)
		).toBe("TRX-CHECKOUT-1")
	})

	it("reads transaction id from hosted status URL", () => {
		expect(
			extractTlpeTransactionIdFromCheckoutUrl(
				"https://test-webapi.tlpe.io/transaction/260709024859EER3846/status"
			)
		).toBe("260709024859EER3846")
	})

	it("returns null for invalid URLs", () => {
		expect(extractTlpeTransactionIdFromCheckoutUrl("not-a-url")).toBeNull()
		expect(extractTlpeTransactionIdFromCheckoutUrl(null)).toBeNull()
	})
})

describe("resolveTlpeSyncTransactionIds", () => {
	it("uses only TLPE external id after checkout", () => {
		expect(
			resolveTlpeSyncTransactionIds({
				externalId: "260618025336MPV1496",
				intentId: "f461ebc6-a0dd-4bc1-b00b-0853b1ab1a4e",
				metadata: { merchantReferenceId: "f461ebc6-a0dd-4bc1-b00b-0853b1ab1a4e" },
			})
		).toEqual(["260618025336MPV1496"])
	})

	it("skips sync when external id is the internal intent uuid", () => {
		expect(
			resolveTlpeSyncTransactionIds({
				externalId: "91a52046-658d-4156-86a1-e73c59c30763",
				intentId: "91a52046-658d-4156-86a1-e73c59c30763",
			})
		).toEqual([])
	})

	it("skips sync before TLPE assigns a gateway transaction id", () => {
		expect(
			resolveTlpeSyncTransactionIds({
				externalId: null,
				intentId: "intent-1",
				metadata: { merchantReferenceId: "intent-1" },
			})
		).toEqual([])
	})

	it("uses tlpeTransactionId from metadata for undo when external id is missing", () => {
		expect(
			resolveTlpeUndoTransactionId({
				externalId: null,
				intentId: "intent-1",
				metadata: { tlpeTransactionId: "260618025336MPV1496" },
			})
		).toBe("260618025336MPV1496")
	})

	it("uses checkoutUrl metadata when external id is missing", () => {
		expect(
			resolveTlpeSyncTransactionIds({
				externalId: null,
				intentId: "intent-1",
				metadata: {
					merchantReferenceId: "intent-1",
					checkoutUrl: "https://test-pwp.tlpe.io/web/checkout?id=260709024859EER3846",
				},
			})
		).toEqual(["260709024859EER3846"])
	})

	it("uses hint only when no stored gateway id exists", () => {
		expect(
			resolveTlpeSyncTransactionIds({
				externalId: null,
				intentId: "intent-1",
				transactionIdHint: "260709024859EER3846",
			})
		).toEqual(["260709024859EER3846"])
	})

	it("ignores hint that differs from stored gateway id (PMT-1)", () => {
		expect(
			resolveTlpeSyncTransactionIds({
				externalId: "260618025336MPV1496",
				intentId: "intent-1",
				transactionIdHint: "DIFFERENT-TRX",
			})
		).toEqual(["260618025336MPV1496"])
	})

	it("keeps stored id when hint confirms the same gateway id", () => {
		expect(
			resolveTlpeSyncTransactionIds({
				externalId: "260618025336MPV1496",
				intentId: "intent-1",
				transactionIdHint: "260618025336MPV1496",
			})
		).toEqual(["260618025336MPV1496"])
	})
})
