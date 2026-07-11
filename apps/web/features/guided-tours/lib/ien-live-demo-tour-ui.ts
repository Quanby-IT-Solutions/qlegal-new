import {
	getEnpDemoPhase,
	isEnpSendQuoteOpen,
	isPrincipalPaymentOpen,
	isPrincipalReviewQuoteOpen,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { IEN_LIVE_ENP_TOUR, IEN_LIVE_PRINCIPAL_QUOTE_TOUR } from "@/features/guided-tours/lib/tour-ids"

export function isEnpLiveTourActive(
	currentTour: string | null,
	isNextStepVisible: boolean
) {
	return isNextStepVisible && currentTour === IEN_LIVE_ENP_TOUR
}

export function isPrincipalQuoteTourActive(
	currentTour: string | null,
	isNextStepVisible: boolean
) {
	return isNextStepVisible && currentTour === IEN_LIVE_PRINCIPAL_QUOTE_TOUR
}

/** Shared pool upload — Approve visible before the ENP claims it. */
export function shouldShowEnpDemoApprove(
	currentTour: string | null,
	currentStep: number,
	isNextStepVisible: boolean
) {
	const onEnpTour = isEnpLiveTourActive(currentTour, isNextStepVisible)
	const bridgePhase = getEnpDemoPhase()

	if (onEnpTour) {
		return currentStep <= 3 && bridgePhase === "open"
	}

	return bridgePhase === "open"
}

export function shouldShowEnpSendQuoteDialog(
	currentTour: string | null,
	currentStep: number,
	isNextStepVisible: boolean
) {
	if (isEnpSendQuoteOpen()) return true

	const onEnpTour = isEnpLiveTourActive(currentTour, isNextStepVisible)
	return onEnpTour && currentStep >= 5 && currentStep <= 9
}

export function shouldShowPrincipalReviewQuoteDialog(
	currentTour: string | null,
	currentStep: number,
	isNextStepVisible: boolean
) {
	if (isPrincipalReviewQuoteOpen()) return true

	const onPrincipalTour = isPrincipalQuoteTourActive(currentTour, isNextStepVisible)
	return onPrincipalTour && currentStep >= 4 && currentStep <= 5
}

export function shouldShowPrincipalPaymentDialog(
	currentTour: string | null,
	currentStep: number,
	isNextStepVisible: boolean
) {
	if (isPrincipalPaymentOpen()) return true

	const onPrincipalTour = isPrincipalQuoteTourActive(currentTour, isNextStepVisible)
	return onPrincipalTour && currentStep >= 6 && currentStep <= 7
}
