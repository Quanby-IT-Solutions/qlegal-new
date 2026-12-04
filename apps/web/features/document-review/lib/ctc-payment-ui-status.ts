import type { CtcStage } from "@repo/contracts"

import {
	CERTIFY_CTC_ACTION,
	PAY_CTC_FEE_ACTION,
	type NextStep,
} from "@/features/session-flow/lib/next-step-guidance"

export type CtcProofUiStatus = "awaiting_proof" | "submitted" | "rejected" | null | undefined

/**
 * RON-189: single derived CTC payment UI phase. Keys first on `ctcStage`, then on proof/intent
 * state. Review `status` alone must not bring booking-quote wording back after paid_ready.
 */
export type CtcPaymentUiPhase =
	| "not_ctc"
	| "pre_quote"
	| "awaiting_payment"
	| "proof_submitted"
	| "proof_rejected"
	| "paid_ready"
	| "certified_released"
	| "closed"

export type CtcPaymentUiFlags = {
	phase: CtcPaymentUiPhase
	/** Interactive Direct payment Confirm / Reject card. */
	showProofReviewCard: boolean
	/** Read-only Payment confirmed + View proof (no Confirm/Reject). */
	showPaymentConfirmedReadonly: boolean
	/** Send payment notice / deadline control. */
	showSendPaymentNotice: boolean
	/** Client "Review quote" / pay section while awaiting payment. */
	showClientPaySection: boolean
	/** Client proof-submitted callout ("Waiting for the ENP's confirmation…"). */
	showClientProofSubmittedCallout: boolean
	/** ENP "Awaiting client payment" / waiting-for-client booking banner. */
	showAwaitingClientPaymentBanner: boolean
	/** Certify-and-release action for the ENP. */
	showCertifyAction: boolean
}

export function deriveCtcPaymentUiPhase(input: {
	ctcStage: CtcStage | null | undefined
	proofStatus?: CtcProofUiStatus
	quoteSent?: boolean
}): CtcPaymentUiPhase {
	const stage = input.ctcStage
	if (!stage) return "not_ctc"
	if (stage === "certified_released") return "certified_released"
	if (stage === "paid_ready") return "paid_ready"
	if (stage === "denied" || stage === "cancelled") return "closed"
	if (stage === "approved_awaiting_payment") {
		if (input.proofStatus === "submitted") return "proof_submitted"
		if (input.proofStatus === "rejected") return "proof_rejected"
		if (input.quoteSent) return "awaiting_payment"
		return "pre_quote"
	}
	return "pre_quote"
}

export function ctcPaymentUiFlags(phase: CtcPaymentUiPhase): CtcPaymentUiFlags {
	switch (phase) {
		case "awaiting_payment":
			return {
				phase,
				showProofReviewCard: true,
				showPaymentConfirmedReadonly: false,
				showSendPaymentNotice: true,
				showClientPaySection: true,
				showClientProofSubmittedCallout: false,
				showAwaitingClientPaymentBanner: true,
				showCertifyAction: false,
			}
		case "proof_submitted":
			return {
				phase,
				showProofReviewCard: true,
				showPaymentConfirmedReadonly: false,
				showSendPaymentNotice: false,
				showClientPaySection: false,
				showClientProofSubmittedCallout: true,
				showAwaitingClientPaymentBanner: false,
				showCertifyAction: false,
			}
		case "proof_rejected":
			return {
				phase,
				showProofReviewCard: true,
				showPaymentConfirmedReadonly: false,
				showSendPaymentNotice: false,
				showClientPaySection: true,
				showClientProofSubmittedCallout: false,
				showAwaitingClientPaymentBanner: false,
				showCertifyAction: false,
			}
		case "paid_ready":
			// RON-200: payment is settled; no payment controls (not even the read-only Direct
			// payment card) remain. The ENP's next action is certify.
			return {
				phase,
				showProofReviewCard: false,
				showPaymentConfirmedReadonly: false,
				showSendPaymentNotice: false,
				showClientPaySection: false,
				showClientProofSubmittedCallout: false,
				showAwaitingClientPaymentBanner: false,
				showCertifyAction: true,
			}
		case "certified_released":
			return {
				phase,
				showProofReviewCard: false,
				showPaymentConfirmedReadonly: false,
				showSendPaymentNotice: false,
				showClientPaySection: false,
				showClientProofSubmittedCallout: false,
				showAwaitingClientPaymentBanner: false,
				showCertifyAction: false,
			}
		case "not_ctc":
		case "pre_quote":
		case "closed":
			return {
				phase,
				showProofReviewCard: false,
				showPaymentConfirmedReadonly: false,
				showSendPaymentNotice: false,
				showClientPaySection: false,
				showClientProofSubmittedCallout: false,
				showAwaitingClientPaymentBanner: false,
				showCertifyAction: false,
			}
	}
}

/** Client NEXT STEP / status line for CTC payment + certify (RON-189). */
export function ctcClientStatusStep(phase: CtcPaymentUiPhase): NextStep | null {
	switch (phase) {
		case "awaiting_payment":
		case "proof_rejected":
			return {
				action: PAY_CTC_FEE_ACTION,
				instruction:
					"Your Certified True Copy fee quote is ready. Choose a payment method and pay it so your notary can certify the copy.",
				waitingOnOthers: false,
			}
		case "proof_submitted":
			return {
				action: null,
				instruction: "Waiting for the ENP's confirmation of your payment",
				waitingOnOthers: true,
			}
		case "paid_ready":
			return {
				action: null,
				instruction: "Payment confirmed. Your notary will certify and release the copy.",
				waitingOnOthers: true,
			}
		case "certified_released":
			return {
				action: null,
				instruction: "Certified and released. Download the certified copy below.",
				waitingOnOthers: false,
			}
		default:
			return null
	}
}

/** ENP NEXT STEP / waiting line for CTC payment + certify (RON-189). */
export function ctcEnpStatusStep(phase: CtcPaymentUiPhase): NextStep | null {
	switch (phase) {
		case "awaiting_payment":
			return {
				action: null,
				instruction: "Waiting for the client to pay the Certified True Copy fee.",
				waitingOnOthers: true,
			}
		case "proof_submitted":
			return {
				action: "Confirm payment",
				instruction: "Review the submitted proof",
				waitingOnOthers: false,
			}
		case "proof_rejected":
			return {
				action: null,
				instruction: "Waiting for the client to submit a new proof of payment.",
				waitingOnOthers: true,
			}
		case "paid_ready":
			return {
				action: CERTIFY_CTC_ACTION,
				instruction:
					"Payment is confirmed. Certify the fresh ENB copy yourself — no signers are needed. It is released to the principal once sealed.",
				waitingOnOthers: false,
			}
		case "certified_released":
			return {
				action: null,
				instruction: "Certified and released. The principal can download the copy.",
				waitingOnOthers: false,
			}
		default:
			return null
	}
}

export function deriveCtcPaymentUi(input: {
	ctcStage: CtcStage | null | undefined
	proofStatus?: CtcProofUiStatus
	quoteSent?: boolean
}): CtcPaymentUiFlags & { clientStep: NextStep | null; enpStep: NextStep | null } {
	const phase = deriveCtcPaymentUiPhase(input)
	const flags = ctcPaymentUiFlags(phase)
	return {
		...flags,
		clientStep: ctcClientStatusStep(phase),
		enpStep: ctcEnpStatusStep(phase),
	}
}

/** RON-223: the ENP records the BIR eDST transaction details before certifying a CTC. */
export const CTC_EDST_DETAILS_REQUIRED_TEXT =
	"Payment is confirmed. Record the BIR eDST transaction details in View Details below before you certify the copy."

/**
 * RON-223: while a CTC quoted with eDST has no saved eDST details, the ENP's Certify step says
 * what is missing (the action stays disabled by the View Details gate).
 */
export function withCtcEdstDetailsRequired(
	step: NextStep | null,
	edstDetailsMissing: boolean
): NextStep | null {
	if (!step || !edstDetailsMissing || step.action !== CERTIFY_CTC_ACTION) return step
	return { ...step, instruction: CTC_EDST_DETAILS_REQUIRED_TEXT }
}
