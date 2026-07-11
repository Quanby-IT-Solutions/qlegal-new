"use client"

import * as React from "react"
import { useNextStep } from "nextstepjs"

import {
	syncEnpDemoTourStep,
	syncPrincipalDemoTourStep,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import {
	IEN_LIVE_ENP_TOUR,
	IEN_LIVE_PRINCIPAL_QUOTE_TOUR,
} from "@/features/guided-tours/lib/tour-ids"

/** Keeps demo UI (Approve → Send quote, dialog open) in sync with the active tour step. */
export function IenLiveDemoOrchestrator() {
	const { currentTour, currentStep, isNextStepVisible } = useNextStep()

	React.useEffect(() => {
		if (!isNextStepVisible || !currentTour) return

		if (currentTour === IEN_LIVE_ENP_TOUR) {
			syncEnpDemoTourStep(currentStep)
		}

		if (currentTour === IEN_LIVE_PRINCIPAL_QUOTE_TOUR) {
			syncPrincipalDemoTourStep(currentStep)
		}
	}, [currentTour, currentStep, isNextStepVisible])

	return null
}
