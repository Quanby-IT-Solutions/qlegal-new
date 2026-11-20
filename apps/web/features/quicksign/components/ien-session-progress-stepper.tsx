"use client"

import { cn } from "@/core/lib/utils"

const steps = [
	{ label: "Witnesses", hint: "Signers saved" },
	{ label: "Plot fields", hint: "Place signature fields" },
	{ label: "Parties sign", hint: "Send signing links" },
	{ label: "ENP seal", hint: "Finalize session" },
]

export function IenSessionProgressStepper({
	currentIndex,
	allLinksSent,
	plotComplete,
	sessionComplete,
}: {
	/** Zero-based active step; the step count means the whole session is complete. */
	currentIndex: number
	allLinksSent: boolean
	plotComplete: boolean
	sessionComplete: boolean
}) {
	return (
		<nav aria-label="IEN session progress" className="w-full">
			<ol className="grid w-full grid-cols-4">
				{steps.map((step, index) => {
					const complete = index < currentIndex || sessionComplete
					const current = index === currentIndex && !sessionComplete
					const hint =
						index === 1 && plotComplete
							? "Fields placed"
							: index === 2 && allLinksSent
								? "Signing links sent"
								: index === 3 && sessionComplete
									? "Sealed"
									: step.hint

					return (
						<li key={step.label} className="flex min-w-0 flex-col items-center">
							<div className="flex w-full items-center">
								<span
									aria-hidden="true"
									className={cn(
										"h-px flex-1",
										index === 0 && "invisible",
										complete || current ? "bg-primary" : "bg-border"
									)}
								/>
								<span
									aria-current={current ? "step" : undefined}
									className={cn(
										"flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-medium",
										complete && "bg-primary text-primary-foreground",
										current && "bg-primary text-primary-foreground ring-primary/20 ring-4",
										!complete && !current && "bg-muted text-muted-foreground"
									)}
								>
									{complete ? "✓" : index + 1}
								</span>
								<span
									aria-hidden="true"
									className={cn(
										"h-px flex-1",
										index === steps.length - 1 && "invisible",
										index < currentIndex || sessionComplete ? "bg-primary" : "bg-border"
									)}
								/>
							</div>
							<div className="mt-2 flex min-w-0 flex-col items-center px-1 text-center">
								<span
									className={cn(
										"text-[0.6875rem] leading-tight font-medium",
										current ? "text-foreground" : "text-muted-foreground"
									)}
								>
									{step.label}
								</span>
								<span className="text-muted-foreground mt-1 text-[0.625rem] leading-tight">
									{hint}
								</span>
							</div>
						</li>
					)
				})}
			</ol>
		</nav>
	)
}
