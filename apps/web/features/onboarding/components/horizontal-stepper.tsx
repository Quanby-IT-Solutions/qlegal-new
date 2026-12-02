"use client"

import { cn } from "@/core/lib/utils"

export interface StepDef {
	key: string
	label: string
	/** Optional status line under the label (e.g. a lock reason). */
	hint?: string
}

interface HorizontalStepperProps {
	steps: StepDef[]
	currentIndex: number
	onStepClick?: (index: number) => void
	className?: string
	/** Defaults to the onboarding label. */
	ariaLabel?: string
	/** Smaller circles and text, for cards. */
	size?: "default" | "sm"
}

export function HorizontalStepper({
	steps,
	currentIndex,
	onStepClick,
	className,
	ariaLabel = "Onboarding progress",
	size = "default",
}: HorizontalStepperProps) {
	const small = size === "sm"
	return (
		<nav aria-label={ariaLabel} className={cn("w-full", className)}>
			<ol className="flex items-center gap-0">
				{steps.map((step, i) => {
					const isComplete = i < currentIndex
					const isCurrent = i === currentIndex
					const isClickable = onStepClick && i <= currentIndex

					return (
						<li key={step.key} className="flex flex-1 items-center">
							<div className="flex w-full flex-col items-center gap-1.5">
								<div className="flex w-full items-center">
									{i > 0 && (
										<div
											className={cn(
												"h-0.5 flex-1 transition-colors",
												isComplete || isCurrent ? "bg-primary" : "bg-border"
											)}
										/>
									)}
									<button
										type="button"
										disabled={!isClickable}
										onClick={() => isClickable && onStepClick(i)}
										aria-current={isCurrent ? "step" : undefined}
										className={cn(
											"relative flex shrink-0 items-center justify-center rounded-full font-semibold transition-all",
											small ? "size-6 text-[0.6875rem]" : "size-8 text-xs",
											isComplete && "bg-primary text-primary-foreground",
											isCurrent && "bg-primary text-primary-foreground ring-primary/20 ring-4",
											!isComplete && !isCurrent && "bg-muted text-muted-foreground",
											isClickable && "cursor-pointer hover:opacity-80",
											!isClickable && "cursor-default"
										)}
									>
										{isComplete ? (
											<svg
												className={small ? "size-3.5" : "size-4"}
												fill="none"
												viewBox="0 0 24 24"
												strokeWidth={2.5}
												stroke="currentColor"
											>
												<path
													strokeLinecap="round"
													strokeLinejoin="round"
													d="M4.5 12.75l6 6 9-13.5"
												/>
											</svg>
										) : (
											i + 1
										)}
									</button>
									{i < steps.length - 1 && (
										<div
											className={cn(
												"h-0.5 flex-1 transition-colors",
												isComplete ? "bg-primary" : "bg-border"
											)}
										/>
									)}
								</div>
								<span
									className={cn(
										small ? "text-center text-[0.6875rem] leading-tight" : "text-xs",
										"font-medium",
										isCurrent
											? "text-foreground"
											: isComplete
												? "text-foreground/70"
												: "text-muted-foreground"
									)}
								>
									{step.label}
								</span>
								{step.hint ? (
									<span
										className={cn(
											"text-muted-foreground text-center leading-tight",
											small ? "text-[0.625rem]" : "text-[0.6875rem]"
										)}
									>
										{step.hint}
									</span>
								) : null}
							</div>
						</li>
					)
				})}
			</ol>
		</nav>
	)
}
