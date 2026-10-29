import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * After online quote payment (incl. external GCash confirm), IEN reviews must be
 * finalized server-side — not only REN/hybrid via tryFinalizeDocumentReviewAfterQuotePayment.
 */
describe("IEN quote payment finalize wiring", () => {
	const call = "finalizeInPersonQuoteAfterOnlinePayment"

	it("heals IEN reviews from appointment online-payment side effects", () => {
		const source = readFileSync(join(__dirname, "../appointments.service.ts"), "utf8")
		const heal = source.slice(
			source.indexOf("private async healOnlineBookingPaymentSideEffects("),
			source.indexOf("private async markMeetingPaymentIntentSucceeded(")
		)
		expect(heal).toContain("tryFinalizeDocumentReviewAfterQuotePayment")
		expect(heal).toContain(`this.documentReviewRequests.${call}`)
		expect(source).toContain(`await this.documentReviewRequests.${call}(row.id)`)
	})

	it("heals IEN reviews from wallet credit booking confirmation", () => {
		const source = readFileSync(
			join(__dirname, "../../wallet/wallet.service.ts"),
			"utf8"
		)
		expect(source).toContain(`await this.documentReviewRequests.${call}(row.id)`)
	})

	it("heals IEN reviews from TLPE webhook booking confirmation", () => {
		const source = readFileSync(
			join(__dirname, "../../payments/payment-tlpe-webhook.service.ts"),
			"utf8"
		)
		expect(source).toContain(`await this.documentReviewRequests.${call}(appointmentId)`)
	})
})
