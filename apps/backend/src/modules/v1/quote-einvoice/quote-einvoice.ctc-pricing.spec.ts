/**
 * RON-234: a Certified True Copy is eDST exempt. The principal pays only the ENP's notarial fee
 * (the CTC review file stores just that fee), so the quote payment amount (AltPayNet and direct
 * payment both read `appointmentPricing`) is the fee alone, with no Qredit surcharge (RON-190).
 */
import { QuoteEinvoiceService } from "./quote-einvoice.service"

jest.mock("@/config/env.config", () => ({
	env: { ESNAPPED_ENABLED: "true", MEETING_VAT_BPS: 1200 },
}))
jest.mock("@/common/database/database.client", () => ({ db: {} }))

const feeTotal = jest.fn<Promise<number>, [string]>()
const ctcReview = jest.fn<Promise<unknown>, [string]>()
jest.mock("@/modules/v1/appointments/lib/resolve-meeting-session-fee-total", () => ({
	resolveMeetingSessionFeeTotal: (id: string) => feeTotal(id),
}))
jest.mock("@/modules/v1/appointments/lib/resolve-upload-limit-mb", () => ({
	resolveUploadLimitMbForAppointment: async () => 25,
}))
jest.mock("@/modules/v1/document-review-requests/lib/ctc-quote-appointment", () => ({
	findCtcReviewForQuoteAppointment: (id: string) => ctcReview(id),
}))

const quoteAppointment = {
	id: "apt-ctc",
	enpUserId: "enp-1",
	expectedSessionSignerCount: 1,
	sessionSignerRoles: ["enp"],
	sessionMode: "in_person",
	appointmentPurpose: "notarization",
	durationMinutes: 30,
	clientRecordingRequested: false,
	enpRecordingRequested: false,
	quoteVatApplied: false,
} as never

describe("CTC quote payment amount", () => {
	const service = new QuoteEinvoiceService({} as never, {} as never, {} as never)

	beforeEach(() => {
		feeTotal.mockReset()
		ctcReview.mockReset()
	})

	it("is the notarial fee only: no eDST and no Qredit part (RON-234)", async () => {
		feeTotal.mockResolvedValue(300)
		ctcReview.mockResolvedValue({ id: "rev-ctc" })
		const pricing = await service.appointmentPricing(quoteAppointment)
		expect(pricing.notarialFeePhp).toBe(300)
		expect(pricing.breakdown.qreditsConsumed).toBe(0)
		expect(pricing.breakdown.qreditsFeePhp).toBe(0)
		expect(pricing.totalPhp).toBe(300)
	})
})
