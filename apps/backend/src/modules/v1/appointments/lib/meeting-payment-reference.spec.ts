import {
	meetingPaymentReference,
	type MeetingPaymentReferenceSource,
} from "./meeting-payment-reference"

const intent = (
	over: Partial<MeetingPaymentReferenceSource> = {}
): MeetingPaymentReferenceSource => ({
	id: "8aa2b4d9-0000-4000-8000-000000000000",
	status: "succeeded",
	provider: "tlpe",
	externalId: null,
	metadata: null,
	...over,
})

describe("meetingPaymentReference", () => {
	it("is null with no intent, or before the payment succeeded", () => {
		expect(meetingPaymentReference(null)).toBeNull()
		expect(
			meetingPaymentReference(intent({ status: "processing", externalId: "TX-1" }))
		).toBeNull()
	})

	it("is the gateway's transaction id for a gateway payment", () => {
		expect(meetingPaymentReference(intent({ externalId: " TX-123 " }))).toBe("TX-123")
	})

	it("is the invoice number for an e-Snapped quote, never the gateway id", () => {
		expect(
			meetingPaymentReference(
				intent({
					provider: "esnapped",
					externalId: "8773588b-e57e-457c-8530-5381a36a4c8b",
					metadata: { esnappedReferenceNo: "INV-0042" },
				})
			)
		).toBe("INV-0042")
		expect(meetingPaymentReference(intent({ provider: "esnapped" }))).toBeNull()
	})

	it("derives a SIM- reference for a dev-simulated payment, which no gateway saw", () => {
		expect(meetingPaymentReference(intent({ metadata: { simulatedDev: true } }))).toBe(
			"SIM-8AA2B4D9"
		)
	})

	it("is null for a real payment with no gateway id yet", () => {
		expect(meetingPaymentReference(intent())).toBeNull()
	})
})
