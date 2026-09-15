import type { Step, Tour } from "nextstepjs"

import { bookNotarizationTour } from "@/features/guided-tours/lib/book-notarization-tour"
import { clientDashboardTour } from "@/features/guided-tours/lib/client-dashboard-tour"
import { enpApplyTour } from "@/features/guided-tours/lib/enp-apply-tour"
import { enpDashboardTour } from "@/features/guided-tours/lib/enp-dashboard-tour"
import { enpProfileTour } from "@/features/guided-tours/lib/enp-profile-tour"
import { ienLiveEnpRenSessionTour } from "@/features/guided-tours/lib/ien-live-enp-ren-session-tour"
import { ienLiveEnpSessionTour } from "@/features/guided-tours/lib/ien-live-enp-session-tour"
import { ienLiveEnpTour } from "@/features/guided-tours/lib/ien-live-enp-tour"
import { ienLivePrincipalQuoteTour } from "@/features/guided-tours/lib/ien-live-principal-quote-tour"
import { ienLivePrincipalRenSessionTour } from "@/features/guided-tours/lib/ien-live-principal-ren-session-tour"
import { notarialBookTour } from "@/features/guided-tours/lib/notarial-book-tour"
import {
	BOOK_NOTARIZATION_TOUR,
	CLIENT_DASHBOARD_TOUR,
	ENP_APPLY_TOUR,
	ENP_DASHBOARD_TOUR,
	ENP_PROFILE_TOUR,
	IEN_LIVE_ENP_SESSION_TOUR,
	IEN_LIVE_ENP_TOUR,
	IEN_LIVE_PRINCIPAL_QUOTE_TOUR,
	NOTARIAL_BOOK_TOUR,
	REN_LIVE_ENP_SESSION_TOUR,
	REN_LIVE_PRINCIPAL_SESSION_TOUR,
} from "@/features/guided-tours/lib/tour-ids"

const toursById: Record<string, Tour> = {
	[CLIENT_DASHBOARD_TOUR]: clientDashboardTour,
	[ENP_DASHBOARD_TOUR]: enpDashboardTour,
	[ENP_APPLY_TOUR]: enpApplyTour,
	[ENP_PROFILE_TOUR]: enpProfileTour,
	[BOOK_NOTARIZATION_TOUR]: bookNotarizationTour,
	[IEN_LIVE_ENP_TOUR]: ienLiveEnpTour,
	[IEN_LIVE_PRINCIPAL_QUOTE_TOUR]: ienLivePrincipalQuoteTour,
	[IEN_LIVE_ENP_SESSION_TOUR]: ienLiveEnpSessionTour,
	[REN_LIVE_ENP_SESSION_TOUR]: ienLiveEnpRenSessionTour,
	[REN_LIVE_PRINCIPAL_SESSION_TOUR]: ienLivePrincipalRenSessionTour,
	[NOTARIAL_BOOK_TOUR]: notarialBookTour,
}

function hasValidStepContent(content: Step["content"]) {
	if (typeof content === "string") {
		return content.trim().length > 0
	}

	return content !== null && content !== undefined
}

function validateTourRegistry() {
	for (const [tourId, tour] of Object.entries(toursById)) {
		if (!tour.tour?.trim()) {
			throw new Error(`Tour '${tourId}' missing required field: tour`)
		}

		if (tour.tour !== tourId) {
			throw new Error(`Tour '${tourId}' has mismatched tour id: '${tour.tour}'`)
		}

		if (!Array.isArray(tour.steps) || tour.steps.length === 0) {
			throw new Error(`Tour '${tourId}' must have at least one step`)
		}

		tour.steps.forEach((step, stepIndex) => {
			if (!step.selector?.trim()) {
				throw new Error(`Tour '${tourId}' step ${stepIndex} missing required field: selector`)
			}

			if (!step.title?.trim()) {
				throw new Error(`Tour '${tourId}' step ${stepIndex} missing required field: title`)
			}

			if (!hasValidStepContent(step.content)) {
				throw new Error(`Tour '${tourId}' step ${stepIndex} missing required field: content`)
			}

			if (
				step.icon === null ||
				step.icon === undefined ||
				(typeof step.icon === "string" && step.icon.trim().length === 0)
			) {
				throw new Error(`Tour '${tourId}' step ${stepIndex} missing required field: icon`)
			}
		})
	}
}

validateTourRegistry()

export const guidedTours = Object.values(toursById)

export function getTourById(tourId: string | null | undefined): Tour | undefined {
	if (!tourId) return undefined
	return toursById[tourId]
}

export function getTourStepSelector(tourId: string, stepIndex: number): string | undefined {
	return getTourById(tourId)?.steps[stepIndex]?.selector
}
