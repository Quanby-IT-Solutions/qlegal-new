"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useNextStep } from "nextstepjs"

import {
	registerSessionDemoHandlers,
	syncEnpApplyDemoTourStep,
	syncEnpDemoTourStep,
	syncPrincipalDemoTourStep,
	syncRenPrincipalSessionDemoTourStep,
	syncRenSessionDemoTourStep,
	syncSessionDemoTourStep,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import {
	ENP_APPLY_TOUR,
	IEN_LIVE_ENP_SESSION_TOUR,
	IEN_LIVE_ENP_TOUR,
	IEN_LIVE_PRINCIPAL_QUOTE_TOUR,
	REN_LIVE_ENP_SESSION_TOUR,
	REN_LIVE_PRINCIPAL_SESSION_TOUR,
} from "@/features/guided-tours/lib/tour-ids"

/** Keeps demo UI (Approve → Send quote, dialog open) in sync with the active tour step. */
export function IenLiveDemoOrchestrator() {
	const router = useRouter()
	const { currentTour, currentStep, isNextStepVisible } = useNextStep()

	React.useEffect(() => {
		return registerSessionDemoHandlers({
			navigateToQuicksign: () => router.push("/ien-session"),
			navigateToAppointments: () => router.replace("/appointments"),
		})
	}, [router])

	React.useEffect(() => {
		if (!isNextStepVisible || !currentTour) return

		if (currentTour === IEN_LIVE_ENP_TOUR) {
			syncEnpDemoTourStep(currentStep)
		}

		if (currentTour === IEN_LIVE_PRINCIPAL_QUOTE_TOUR) {
			syncPrincipalDemoTourStep(currentStep)
		}

		if (currentTour === IEN_LIVE_ENP_SESSION_TOUR) {
			syncSessionDemoTourStep(currentStep)
		}

		if (currentTour === REN_LIVE_ENP_SESSION_TOUR) {
			syncRenSessionDemoTourStep(currentStep)
		}

		if (currentTour === REN_LIVE_PRINCIPAL_SESSION_TOUR) {
			syncRenPrincipalSessionDemoTourStep(currentStep)
		}

		if (currentTour === ENP_APPLY_TOUR) {
			syncEnpApplyDemoTourStep(currentStep)
		}
	}, [currentTour, currentStep, isNextStepVisible])

	return null
}
