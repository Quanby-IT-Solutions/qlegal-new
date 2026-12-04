/**
 * RON-223: the principal pays a Certified True Copy's notarial fee plus its eDST. The CTC review
 * file stores that total (see `ctcQuoteFileValues`), so the quote payment amount (AltPayNet and
 * direct payment both read `appointmentPricing`) is fee + eDST, still without the Qredit
 * surcharge RON-190 removed for CTCs.
 */
import { ctcQuoteFileValues } from "@/modules/v1/document-review-requests/lib/ctc-quote-edst"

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

describe("RON-223: CTC quote payment amount includes eDST", () => {
	const service = new QuoteEinvoiceService({} as never, {} as never, {} as never)

	beforeEach(() => {
		feeTotal.mockReset()
		ctcReview.mockReset()
	})

	it("stores fee + eDST on the CTC file, and the payment total is that amount with no Qredit part", async () => {
		const file = ctcQuoteFileValues({
			feePhp: 300,
			edstCount: 2,
			edstStamps: [{ amountPhp: 30, atcCode: "DS114" }],
		})
		expect(file).toMatchObject({
			feePhp: 360,
			edstCount: 2,
			edstAmountCentavos: 6000,
			edstAtcCode: "DS114",
			edstStamps: [{ amountCentavos: 6000, atcCode: "DS114" }],
		})

		feeTotal.mockResolvedValue(file.feePhp)
		ctcReview.mockResolvedValue({ id: "rev-ctc" })
		const pricing = await service.appointmentPricing(quoteAppointment)
		expect(pricing.notarialFeePhp).toBe(360)
		expect(pricing.breakdown.qreditsConsumed).toBe(0)
		expect(pricing.breakdown.qreditsFeePhp).toBe(0)
		expect(pricing.totalPhp).toBe(360)
	})
})
