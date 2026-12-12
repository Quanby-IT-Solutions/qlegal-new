/**
 * RON-238: the principal pays only the ENP's fee for a Certified True Copy. The quote payment
 * status, payment intents and direct/external payment amounts all read `resolveMeetingPaymentFees`,
 * whose Qredit part used the 2-signer floor and billed a ₱100 "Platform fee" for a CTC.
 */
import { AppointmentsService } from "./appointments.service"

jest.mock("@/config/env.config", () => {
	const exports = {
		__esModule: true,
		env: new Proxy({} as Record<string, unknown>, {
			get: (_target, key) => (key === "MEETING_VAT_BPS" ? 1200 : undefined),
		}),
	}
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

const appointmentRow = {
	expectedSessionSignerCount: 1,
	sessionSignerRoles: ["enp"],
	sessionMode: "in_person",
	appointmentPurpose: "notarization",
	clientRecordingRequested: false,
	enpRecordingRequested: false,
	enpUserId: "enp-1",
	durationMinutes: 30,
}

jest.mock("@/common/database/database.client", () => {
	const chain: Record<string, unknown> = {}
	for (const key of ["from", "where"]) chain[key] = () => chain
	chain.limit = async () => [appointmentRow]
	return { db: { select: () => chain } }
})

const ctcReview = jest.fn<Promise<unknown>, [string]>()
jest.mock("../document-review-requests/lib/ctc-quote-appointment", () => ({
	findCtcReviewForQuoteAppointment: (id: string) => ctcReview(id),
}))
jest.mock("./lib/resolve-upload-limit-mb", () => ({
	resolveUploadLimitMbForAppointment: async () => 25,
}))
jest.mock("./lib/enp-quote-vat", () => ({
	resolveAppointmentQuoteVatApplied: async () => false,
	resolveEnpQuoteVatApplied: async () => false,
}))

type Fees = (
	appointmentId: string,
	paymentBrandLabel?: string | null,
	bookingPaymentMethod?: string,
	feeMode?: "card" | "tokens",
	includeProcessingFee?: boolean
) => Promise<{
	notarialFeePhp: number
	breakdown: { qreditsConsumed: number; qreditsFeePhp: number; totalPhp: number }
}>

function feesFor() {
	const proto = AppointmentsService.prototype as unknown as Record<string, unknown>
	const self = {
		computeMeetingSessionFeeTotal: async () => 300,
		resolveMeetingQreditsConsumed: proto.resolveMeetingQreditsConsumed,
		renTimeBlocksCharged: async () => 0,
		resolveExtensionPolicyForAppointment: async () => ({ extensionPhp: 0, tokens: 0 }),
	}
	return (proto.resolveMeetingPaymentFees as Fees).bind(self)
}

beforeEach(() => ctcReview.mockReset())

describe("CTC quote payment amount (RON-238)", () => {
	it("is the ENP fee only: no Platform fee line for a Certified True Copy", async () => {
		ctcReview.mockResolvedValue({ id: "rev-ctc", ctcStage: "approved_awaiting_payment" })
		// Non-VAT ENP, no AltPayNet MDR (direct / external payment): exactly the ENP fee.
		const { notarialFeePhp, breakdown } = await feesFor()("apt-ctc", null, undefined, "card", false)
		expect(notarialFeePhp).toBe(300)
		expect(breakdown.qreditsConsumed).toBe(0)
		expect(breakdown.qreditsFeePhp).toBe(0)
		expect(breakdown.totalPhp).toBe(300)
		expect(ctcReview).toHaveBeenCalledWith("apt-ctc")
	})

	it("keeps the Platform fee (signer floor) for a regular quote", async () => {
		ctcReview.mockResolvedValue(null)
		const { breakdown } = await feesFor()("apt-booking", null, undefined, "card", false)
		expect(breakdown.qreditsConsumed).toBe(2)
		expect(breakdown.qreditsFeePhp).toBe(100)
		expect(breakdown.totalPhp).toBe(400)
	})
})
