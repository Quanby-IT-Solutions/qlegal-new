import {
	CERTIFY_CTC_ACTION,
	PAY_CTC_FEE_ACTION,
} from "@/features/session-flow/lib/next-step-guidance"

import {
	CTC_EDST_DETAILS_REQUIRED_TEXT,
	ctcPaymentUiFlags,
	deriveCtcPaymentUi,
	deriveCtcPaymentUiPhase,
	withCtcEdstDetailsRequired,
} from "./ctc-payment-ui-status"

describe("deriveCtcPaymentUiPhase (RON-189)", () => {
	it.each([
		{
			name: "paid_ready ignores open proof",
			input: {
				ctcStage: "paid_ready" as const,
				proofStatus: "submitted" as const,
				quoteSent: true,
			},
			phase: "paid_ready",
		},
		{
			name: "certified_released ignores quote_sent",
			input: {
				ctcStage: "certified_released" as const,
				proofStatus: "submitted" as const,
				quoteSent: true,
			},
			phase: "certified_released",
		},
		{
			name: "proof submitted before confirm",
			input: {
				ctcStage: "approved_awaiting_payment" as const,
				proofStatus: "submitted" as const,
				quoteSent: true,
			},
			phase: "proof_submitted",
		},
		{
			name: "awaiting payment with no proof",
			input: {
				ctcStage: "approved_awaiting_payment" as const,
				proofStatus: "awaiting_proof" as const,
				quoteSent: true,
			},
			phase: "awaiting_payment",
		},
		{
			name: "proof rejected",
			input: {
				ctcStage: "approved_awaiting_payment" as const,
				proofStatus: "rejected" as const,
				quoteSent: true,
			},
			phase: "proof_rejected",
		},
	])("$name → $phase", ({ input, phase }) => {
		expect(deriveCtcPaymentUiPhase(input)).toBe(phase)
	})
})

describe("ctcPaymentUiFlags (RON-187 UI cleanup)", () => {
	it("removes payment-notice and proof card controls on paid_ready", () => {
		const flags = ctcPaymentUiFlags("paid_ready")
		expect(flags.showSendPaymentNotice).toBe(false)
		expect(flags.showProofReviewCard).toBe(false)
		expect(flags.showAwaitingClientPaymentBanner).toBe(false)
		expect(flags.showClientProofSubmittedCallout).toBe(false)
		// RON-200: no leftover Direct payment card at paid_ready.
		expect(flags.showPaymentConfirmedReadonly).toBe(false)
		expect(flags.showCertifyAction).toBe(true)
	})

	it("removes certify and payment UI on certified_released", () => {
		const flags = ctcPaymentUiFlags("certified_released")
		expect(flags.showSendPaymentNotice).toBe(false)
		expect(flags.showProofReviewCard).toBe(false)
		expect(flags.showCertifyAction).toBe(false)
		expect(flags.showPaymentConfirmedReadonly).toBe(false)
	})

	it("keeps Send payment notice only while awaiting payment with no proof", () => {
		expect(ctcPaymentUiFlags("awaiting_payment").showSendPaymentNotice).toBe(true)
		expect(ctcPaymentUiFlags("proof_submitted").showSendPaymentNotice).toBe(false)
		expect(ctcPaymentUiFlags("proof_submitted").showProofReviewCard).toBe(true)
	})
})

describe("deriveCtcPaymentUi copy (RON-189)", () => {
	it("matches client and ENP wording across the two-step confirm → certify flow", () => {
		const proofPending = deriveCtcPaymentUi({
			ctcStage: "approved_awaiting_payment",
			proofStatus: "submitted",
			quoteSent: true,
		})
		expect(proofPending.clientStep?.instruction).toBe(
			"Waiting for the ENP's confirmation of your payment"
		)
		expect(proofPending.clientStep?.action).toBeNull()
		expect(proofPending.enpStep?.instruction).toBe("Review the submitted proof")

		const paid = deriveCtcPaymentUi({
			ctcStage: "paid_ready",
			proofStatus: "submitted",
			quoteSent: true,
		})
		expect(paid.clientStep?.instruction).toBe(
			"Payment confirmed. Your notary will certify and release the copy."
		)
		expect(paid.enpStep?.action).toBe(CERTIFY_CTC_ACTION)
		expect(paid.clientStep?.instruction).not.toMatch(/Review quote|confirm the session/i)
		expect(paid.enpStep?.instruction).not.toMatch(/Waiting for the client to review and pay/i)

		const awaiting = deriveCtcPaymentUi({
			ctcStage: "approved_awaiting_payment",
			proofStatus: "awaiting_proof",
			quoteSent: true,
		})
		expect(awaiting.clientStep?.action).toBe(PAY_CTC_FEE_ACTION)
	})
})

describe("withCtcEdstDetailsRequired (RON-223)", () => {
	it("tells the ENP to record the eDST details before certifying", () => {
		const step = deriveCtcPaymentUi({ ctcStage: "paid_ready", quoteSent: true }).enpStep
		const blocked = withCtcEdstDetailsRequired(step, true)
		expect(blocked?.action).toBe(CERTIFY_CTC_ACTION)
		expect(blocked?.instruction).toBe(CTC_EDST_DETAILS_REQUIRED_TEXT)
		expect(withCtcEdstDetailsRequired(step, false)).toBe(step)
	})

	it("leaves steps other than Certify alone", () => {
		const step = deriveCtcPaymentUi({
			ctcStage: "approved_awaiting_payment",
			quoteSent: true,
		}).enpStep
		expect(withCtcEdstDetailsRequired(step, true)).toBe(step)
	})
})
