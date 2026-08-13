import {
	assertGatewayOwnsIntent,
	trustedBoundGatewayIdsFromIntent,
} from "./assert-gateway-owns-intent"

describe("assertGatewayOwnsIntent (PMT-1 Flow A)", () => {
	const intent = { id: "intent-expensive", amount: 49_980 }

	it("accepts matching merchant reference and amount", () => {
		expect(
			assertGatewayOwnsIntent(intent, {
				transactionId: "TRX-1",
				merchantReferenceId: "intent-expensive",
				amountPhp: 49_980,
			})
		).toEqual({ ok: true })
	})

	it("rejects PAY-01 exploit: cheap paid txn vs expensive intent", () => {
		const result = assertGatewayOwnsIntent(
			intent,
			{
				transactionId: "TRX-30",
				merchantReferenceId: "intent-cheap",
				amountPhp: 30,
			},
			{ trustedBoundGatewayIds: [] }
		)
		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.reason).toBe("merchant_reference_mismatch")
		}
	})

	it("rejects amount mismatch even when merchant reference matches", () => {
		const result = assertGatewayOwnsIntent(intent, {
			transactionId: "TRX-30",
			merchantReferenceId: "intent-expensive",
			amountPhp: 30,
		})
		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.reason).toBe("amount_mismatch")
		}
	})

	it("rejects untrusted sync without ownership fields (client hint alone)", () => {
		const result = assertGatewayOwnsIntent(
			intent,
			{
				transactionId: "TRX-30",
				merchantReferenceId: null,
				amountPhp: null,
			},
			{ trustedBoundGatewayIds: [] }
		)
		expect(result.ok).toBe(false)
		if (!result.ok) {
			expect(result.reason).toBe("missing_ownership_proof")
		}
	})

	it("allows TLPE /sync omitting ref/amount when gateway id was bound at checkout", () => {
		expect(
			assertGatewayOwnsIntent(
				{ id: "intent-1", amount: 121 },
				{
					transactionId: "260812235847MLZ7615",
					merchantReferenceId: null,
					amountPhp: null,
				},
				{ trustedBoundGatewayIds: ["260812235847MLZ7615"] }
			).ok
		).toBe(true)
	})

	it("still rejects PAY-01 when hint is not checkout-bound", () => {
		const result = assertGatewayOwnsIntent(
			{ id: "intent-49980", amount: 49_980 },
			{
				transactionId: "TRX-PAID-30",
				merchantReferenceId: null,
				amountPhp: null,
			},
			{ trustedBoundGatewayIds: ["OTHER-CHECKOUT-ID"] }
		)
		expect(result.ok).toBe(false)
	})

	it("floors remote amount strings to whole PHP", () => {
		expect(
			assertGatewayOwnsIntent(
				{ id: "intent-1", amount: 100 },
				{ merchantReferenceId: "intent-1", amountPhp: "100.9" }
			).ok
		).toBe(true)
	})

	it("collects trusted bound ids from intent row", () => {
		expect(
			trustedBoundGatewayIdsFromIntent({
				id: "intent-1",
				externalId: "TRX-BOUND",
				metadata: { tlpeTransactionId: "TRX-BOUND", merchantReferenceId: "intent-1" },
			})
		).toEqual(["TRX-BOUND", "TRX-BOUND"])
	})
})
