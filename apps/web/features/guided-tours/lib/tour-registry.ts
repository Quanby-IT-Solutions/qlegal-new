import type { Tour } from "nextstepjs"

import { bookNotarizationTour } from "@/features/guided-tours/lib/book-notarization-tour"
import { ienLiveEnpSessionTour } from "@/features/guided-tours/lib/ien-live-enp-session-tour"
import { ienLiveEnpTour } from "@/features/guided-tours/lib/ien-live-enp-tour"
import { ienLivePrincipalQuoteTour } from "@/features/guided-tours/lib/ien-live-principal-quote-tour"
import {
	BOOK_NOTARIZATION_TOUR,
	IEN_LIVE_ENP_SESSION_TOUR,
	IEN_LIVE_ENP_TOUR,
	IEN_LIVE_PRINCIPAL_QUOTE_TOUR,
} from "@/features/guided-tours/lib/tour-ids"

const toursById: Record<string, Tour> = {
	[BOOK_NOTARIZATION_TOUR]: bookNotarizationTour,
	[IEN_LIVE_ENP_TOUR]: ienLiveEnpTour,
	[IEN_LIVE_PRINCIPAL_QUOTE_TOUR]: ienLivePrincipalQuoteTour,
	[IEN_LIVE_ENP_SESSION_TOUR]: ienLiveEnpSessionTour,
}

export const guidedTours = Object.values(toursById)

export function getTourById(tourId: string | null | undefined): Tour | undefined {
	if (!tourId) return undefined
	return toursById[tourId]
}

export function getTourStepSelector(tourId: string, stepIndex: number): string | undefined {
	return getTourById(tourId)?.steps[stepIndex]?.selector
}
