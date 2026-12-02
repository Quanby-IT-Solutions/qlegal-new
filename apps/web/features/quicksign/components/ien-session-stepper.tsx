"use client"

import { HorizontalStepper } from "@/features/onboarding/components/horizontal-stepper"

import type { resolveIenDocumentSteps } from "../lib/ien-enp-signing-steps"

type IenDocumentSteps = ReturnType<typeof resolveIenDocumentSteps>

/**
 * Per-document IEN progress on /ien-session (vencent-design spec): the onboarding stepper with
 * a status or lock reason under each step, and a "What's next" banner with at most one action.
 */
export function IenSessionStepper({
	steps,
	currentIndex,
	onSelectedStageChange,
}: IenDocumentSteps & {
	onSelectedStageChange?: (stage: IenDocumentSteps["steps"][number]["key"]) => void
}) {
	return (
		<HorizontalStepper
			ariaLabel="Document progress"
			steps={steps.map(step => ({
				key: step.key,
				label: step.label,
				hint: step.hint,
			}))}
			currentIndex={currentIndex}
			onStepClick={index => onSelectedStageChange?.(steps[index]!.key)}
			size="sm"
		/>
	)
}
