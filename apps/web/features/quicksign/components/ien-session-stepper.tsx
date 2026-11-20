"use client"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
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
	next,
	nextAction,
	onSignAsEnp,
	signAsEnpBusy = false,
	onSelectedStageChange,
}: IenDocumentSteps & {
	onSignAsEnp?: () => void
	signAsEnpBusy?: boolean
	onSelectedStageChange?: (stage: IenDocumentSteps["steps"][number]["key"]) => void
}) {
	const done = currentIndex >= steps.length
	return (
		<div className="space-y-2 pt-1">
			<HorizontalStepper
				ariaLabel="Document progress"
				steps={steps.map(step => ({
					key: step.key,
					label: step.label,
					hint: step.hint,
				}))}
				currentIndex={currentIndex}
				onStepClick={index => onSelectedStageChange?.(steps[index]!.key)}
			/>
			<div
				role="status"
				className={cn(
					"flex flex-col gap-2 rounded-md border px-2.5 py-2 sm:flex-row sm:items-center",
					done
						? "border-emerald-500/30 bg-emerald-500/5"
						: nextAction
							? "border-primary/30 bg-primary/5"
							: "bg-muted/30"
				)}
			>
				<div className="min-w-0 flex-1">
					<p className="text-muted-foreground text-[0.625rem] font-medium tracking-wide uppercase">
						What&apos;s next
					</p>
					<p className="text-xs leading-snug font-medium">{next}</p>
				</div>
				{nextAction === "sign_enp" && onSignAsEnp ? (
					<Button
						type="button"
						size="sm"
						className="shrink-0 aria-disabled:opacity-50"
						aria-disabled={signAsEnpBusy || undefined}
						onClick={onSignAsEnp}
					>
						Sign as notary (ENP)
					</Button>
				) : null}
			</div>
		</div>
	)
}
