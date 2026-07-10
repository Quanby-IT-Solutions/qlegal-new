"use client"

import type { Transition } from "motion/react"
import { NextStep, NextStepProvider } from "nextstepjs"

import { TourCard } from "@/features/guided-tours/components/tour-card"
import { bookNotarizationTour } from "@/features/guided-tours/lib/book-notarization-tour"
import { scrollTourTargetIntoView } from "@/features/guided-tours/lib/advance-tour-step"
import { markTourCompleted } from "@/features/guided-tours/lib/tour-completion"
import {
	BOOK_NOTARIZATION_TOUR,
	UPLOAD_FORM_TOUR_STEP_INDEX,
} from "@/features/guided-tours/lib/tour-ids"
import {
	closeUploadDocumentForTour,
	openUploadDocumentForTour,
} from "@/features/guided-tours/lib/upload-document-tour-bridge"

const guidedTours = [bookNotarizationTour]

const tourCardTransition: Transition = {
	type: "spring",
	stiffness: 260,
	damping: 28,
	mass: 0.85,
}

function persistBookNotarizationTour(tourName: string | null) {
	if (tourName === BOOK_NOTARIZATION_TOUR) {
		markTourCompleted(BOOK_NOTARIZATION_TOUR)
		closeUploadDocumentForTour()
	}
}

function handleTourStepChange(step: number, tourName: string | null) {
	if (tourName !== BOOK_NOTARIZATION_TOUR) return

	if (step >= UPLOAD_FORM_TOUR_STEP_INDEX) {
		openUploadDocumentForTour()
	} else {
		closeUploadDocumentForTour()
	}

	scrollTourTargetIntoView(step, 60)
}

export function GuidedToursProvider({ children }: { children: React.ReactNode }) {
	return (
		<NextStepProvider>
			<NextStep
				steps={guidedTours}
				cardComponent={TourCard}
				cardTransition={tourCardTransition}
				shadowRgb="88,28,135"
				shadowOpacity="0.78"
				overlayZIndex={1400}
				scrollToTop={false}
				noInViewScroll
				onStart={tourName => handleTourStepChange(0, tourName)}
				onStepChange={handleTourStepChange}
				onComplete={persistBookNotarizationTour}
				onSkip={(_, tourName) => persistBookNotarizationTour(tourName)}
			>
				{children}
			</NextStep>
		</NextStepProvider>
	)
}
