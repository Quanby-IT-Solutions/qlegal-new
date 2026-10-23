"use client"

import * as React from "react"
import { useNextStep, type CardComponentProps } from "nextstepjs"

import { Button } from "@/core/components/ui/button"
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/core/components/ui/card"
import { advanceTourToStep, prepareTourStep } from "@/features/guided-tours/lib/advance-tour-step"
import {
	clampTourCardToViewport,
	findActiveTourCard,
} from "@/features/guided-tours/lib/clamp-tour-card"

export function TourCard({
	step,
	currentStep,
	totalSteps,
	nextStep,
	prevStep,
	skipTour,
}: CardComponentProps) {
	const { currentTour } = useNextStep()
	const tourId = currentTour ?? ""
	const isFirst = currentStep === 0
	const isLast = currentStep === totalSteps - 1

	React.useLayoutEffect(() => {
		if (!step) return

		const runClamp = () => {
			const card = findActiveTourCard()
			if (card) clampTourCardToViewport(card)
		}

		runClamp()
		const frame = window.requestAnimationFrame(runClamp)
		// NextStep uses a spring (~450ms) before the card settles.
		const settleTimer = window.setTimeout(runClamp, 480)
		// Tall spotlight targets can settle later after smooth scroll.
		const lateClampTimer = window.setTimeout(runClamp, 750)
		window.addEventListener("resize", runClamp)
		window.addEventListener("orientationchange", runClamp)

		const card = findActiveTourCard()
		const observer = card ? new ResizeObserver(runClamp) : null
		if (card && observer) observer.observe(card)

		return () => {
			window.cancelAnimationFrame(frame)
			window.clearTimeout(settleTimer)
			window.clearTimeout(lateClampTimer)
			window.removeEventListener("resize", runClamp)
			window.removeEventListener("orientationchange", runClamp)
			observer?.disconnect()
		}
	}, [currentStep, currentTour, step, step?.title, totalSteps])

	if (!step) {
		return null
	}

	function handleNext() {
		if (!tourId) {
			nextStep()
			return
		}

		if (isLast) {
			nextStep()
			return
		}

		const nextIndex = currentStep + 1
		prepareTourStep(tourId, nextIndex)
		advanceTourToStep(tourId, nextIndex, nextStep)
	}

	function handlePrev() {
		if (isFirst || !tourId) return
		const prevIndex = currentStep - 1
		prepareTourStep(tourId, prevIndex)
		advanceTourToStep(tourId, prevIndex, prevStep)
	}

	return (
		<Card
			data-tour-card
			size="sm"
			className="client-tour-card border-primary/20 bg-popover/98 w-[min(16rem,calc(100vw-2.5rem))] max-w-[calc(100vw-2.5rem)] shadow-xl backdrop-blur-sm"
		>
			<CardHeader className="gap-1 pb-1">
				<p className="text-muted-foreground text-[0.625rem] font-semibold tracking-widest uppercase">
					Step {currentStep + 1} of {totalSteps}
				</p>
				<CardTitle className="flex items-start gap-2 text-sm leading-snug">
					{step.icon ? <span aria-hidden>{step.icon}</span> : null}
					<span>{step.title}</span>
				</CardTitle>
				<CardDescription className="text-xs leading-relaxed">{step.content}</CardDescription>
			</CardHeader>
			<CardFooter className="flex flex-col gap-2 border-t pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
				<Button type="button" variant="ghost" size="xs" className="self-start" onClick={skipTour}>
					Skip tour
				</Button>
				<div className="flex w-full shrink-0 items-center justify-end gap-1.5 sm:w-auto">
					{!isFirst ? (
						<Button type="button" variant="outline" size="xs" onClick={handlePrev}>
							Back
						</Button>
					) : null}
					<Button type="button" size="xs" onClick={handleNext}>
						{isLast ? "Done" : "Next"}
					</Button>
				</div>
			</CardFooter>
		</Card>
	)
}
