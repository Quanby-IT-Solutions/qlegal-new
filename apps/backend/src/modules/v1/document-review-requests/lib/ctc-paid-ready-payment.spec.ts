import { ctcPaidReadyIntentIsValid } from "./ctc-paid-ready-payment"

describe("ctcPaidReadyIntentIsValid (RON-188)", () => {
	it("accepts an external intent confirmed by the originating ENP", () => {
		expect(
			ctcPaidReadyIntentIsValid({
				id: "pi-1",
				status: "succeeded",
				provider: "external",
				metadata: {
					details: { method: "gcash", accountName: "A", accountNumber: "1" },
					confirmedByUserId: "enp-1",
				},
			})
		).toBe(true)
	})

	it("rejects external proof that was never confirmed", () => {
		expect(
			ctcPaidReadyIntentIsValid({
				id: "pi-1",
				status: "succeeded",
				provider: "external",
				metadata: {
					details: { method: "gcash", accountName: "A", accountNumber: "1" },
				},
			})
		).toBe(false)
	})

	it("accepts AltPayNet / online settled intents and rejects cash", () => {
		expect(
			ctcPaidReadyIntentIsValid({
				id: "pi-2",
				status: "succeeded",
				provider: "esnapped",
				metadata: {},
			})
		).toBe(true)
		expect(
			ctcPaidReadyIntentIsValid({
				id: "pi-3",
				status: "succeeded",
				provider: "cash",
				metadata: {},
			})
		).toBe(false)
		expect(ctcPaidReadyIntentIsValid(null)).toBe(false)
		expect(
			ctcPaidReadyIntentIsValid({
				id: "pi-4",
				status: "processing",
				provider: "external",
				metadata: {
					details: { method: "gcash", accountName: "A", accountNumber: "1" },
					confirmedByUserId: "enp-1",
				},
			})
		).toBe(false)
	})
})
