"use client"

import * as React from "react"
import type { Transition } from "motion/react"
import { NextStep, NextStepProvider } from "nextstepjs"

import { IenLiveDemoOrchestrator } from "@/features/guided-tours/components/ien-live-demo-orchestrator"
import { TourCard } from "@/features/guided-tours/components/tour-card"
import { TourScrollLock } from "@/features/guided-tours/components/tour-scroll-lock"
import {
	prepareTourStep,
	scrollTourTargetIntoView,
} from "@/features/guided-tours/lib/advance-tour-step"
import {
	resetEnpApplyDemo,
	resetEnpDemo,
	resetPrincipalDemo,
	resetRenPrincipalSessionDemo,
	resetRenSessionDemo,
	resetSessionDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { GUIDED_TOURS_ENABLED } from "@/features/guided-tours/lib/guided-tours-enabled"
import { markTourCompleted } from "@/features/guided-tours/lib/tour-completion"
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
import { guidedTours } from "@/features/guided-tours/lib/tour-registry"
import { closeUploadDocumentForTour } from "@/features/guided-tours/lib/upload-document-tour-bridge"

const tourCardTransition: Transition = {
	type: "spring",
	stiffness: 260,
	damping: 28,
	mass: 0.85,
}

function persistTourCompletion(tourName: string | null) {
	if (tourName === CLIENT_DASHBOARD_TOUR) {
		markTourCompleted(CLIENT_DASHBOARD_TOUR)
	}

	if (tourName === ENP_DASHBOARD_TOUR) {
		markTourCompleted(ENP_DASHBOARD_TOUR)
	}

	if (tourName === ENP_APPLY_TOUR) {
		markTourCompleted(ENP_APPLY_TOUR)
		resetEnpApplyDemo()
	}

	if (tourName === ENP_PROFILE_TOUR) {
		markTourCompleted(ENP_PROFILE_TOUR)
	}

	if (tourName === BOOK_NOTARIZATION_TOUR) {
		markTourCompleted(BOOK_NOTARIZATION_TOUR)
		closeUploadDocumentForTour()
	}

	if (tourName === IEN_LIVE_ENP_TOUR) {
		markTourCompleted(IEN_LIVE_ENP_TOUR)
		resetEnpDemo()
	}

	if (tourName === IEN_LIVE_PRINCIPAL_QUOTE_TOUR) {
		markTourCompleted(IEN_LIVE_PRINCIPAL_QUOTE_TOUR)
		resetPrincipalDemo()
	}

	if (tourName === IEN_LIVE_ENP_SESSION_TOUR) {
		markTourCompleted(IEN_LIVE_ENP_SESSION_TOUR)
		resetSessionDemo()
	}

	if (tourName === REN_LIVE_ENP_SESSION_TOUR) {
		markTourCompleted(REN_LIVE_ENP_SESSION_TOUR)
		resetRenSessionDemo()
	}

	if (tourName === REN_LIVE_PRINCIPAL_SESSION_TOUR) {
		markTourCompleted(REN_LIVE_PRINCIPAL_SESSION_TOUR)
		resetRenPrincipalSessionDemo()
	}

	if (tourName === NOTARIAL_BOOK_TOUR) {
		markTourCompleted(NOTARIAL_BOOK_TOUR)
	}
}

function handleTourStart(tourName: string | null) {
	handleTourStepChange(0, tourName)
}

function handleTourStepChange(step: number, tourName: string | null) {
	if (!tourName) return
	prepareTourStep(tourName, step)
	scrollTourTargetIntoView(tourName, step, 0)
}

export function GuidedToursProvider({ children }: { children: React.ReactNode }) {
	const [mounted, setMounted] = React.useState(false)

	React.useEffect(() => {
		setMounted(true)
	}, [])

	return (
		<NextStepProvider>
			{mounted && GUIDED_TOURS_ENABLED ? (
				<NextStep
					steps={guidedTours}
					cardComponent={TourCard}
					cardTransition={tourCardTransition}
					shadowRgb="2,26,74"
					shadowOpacity="0.78"
					overlayZIndex={2000}
					scrollToTop={false}
					noInViewScroll
					onStart={handleTourStart}
					onStepChange={handleTourStepChange}
					onComplete={persistTourCompletion}
					onSkip={(_: number, tourName: string | null) => {
						if (tourName) persistTourCompletion(tourName)
					}}
				>
					{children}
					<TourScrollLock />
					<IenLiveDemoOrchestrator />
				</NextStep>
			) : (
				children
			)}
		</NextStepProvider>
	)
}
