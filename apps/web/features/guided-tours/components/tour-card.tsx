"use client"

import { useNextStep, type CardComponentProps } from "nextstepjs"

import { Button } from "@/core/components/ui/button"
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/core/components/ui/card"
import { advanceTourToStep, prepareTourStep } from "@/features/guided-tours/lib/advance-tour-step"

export function TourCard({
	step,
	currentStep,
	totalSteps,
	nextStep,
	prevStep,
	skipTour,
}: CardComponentProps) {
	const { currentTour } = useNextStep()
	if (!step) {
		return null
	}

	const isFirst = currentStep === 0
	const isLast = currentStep === totalSteps - 1
	const tourId = currentTour ?? ""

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
				<p className="text-muted-foreground text-[10px] font-semibold tracking-widest uppercase">
					Step {currentStep + 1} of {totalSteps}
				</p>
				<CardTitle className="flex items-start gap-2 text-sm leading-snug">
					{step.icon ? <span aria-hidden>{step.icon}</span> : null}
					<span>{step.title}</span>
				</CardTitle>
				<CardDescription className="text-xs leading-relaxed">{step.content}</CardDescription>
			</CardHeader>
			<CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
				<Button type="button" variant="ghost" size="xs" onClick={skipTour}>
					Skip tour
				</Button>
				<div className="flex shrink-0 items-center gap-1.5">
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
