import { Tick02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"

import { SESSION_PROGRESS_STEPS } from "../lib/session-progress"

/**
 * One shared progress indicator for the transaction details banner (client and ENP,
 * mobile and desktop): Approved → Session link via QChat → Signing → Completed.
 * `currentIndex` is the step in progress; earlier steps are done. An index equal to
 * the number of steps means every step is done (Completed, shown in green).
 * Spacing is fluid: the four steps share the banner width, so it widens on desktop.
 */
export function SessionProgressIndicator({
	currentIndex,
	className,
}: {
	currentIndex: number
	className?: string
}) {
	const steps = SESSION_PROGRESS_STEPS
	const completed = currentIndex >= steps.length
	return (
		<ol
			aria-label="Session progress"
			data-completed={completed ? "true" : undefined}
			className={cn("grid grid-cols-4", className)}
		>
			{steps.map((label, index) => {
				const done = index < currentIndex
				const current = index === currentIndex
				const state = done ? "complete" : current ? "current" : "upcoming"
				return (
					<li
						key={label}
						data-state={state}
						aria-current={current ? "step" : undefined}
						className="relative flex min-w-0 flex-col items-center gap-1.5 text-center"
					>
						{index > 0 ? (
							<span
								aria-hidden
								className={cn(
									"absolute top-3 right-1/2 h-0.5 w-full -translate-y-1/2",
									index <= currentIndex
										? completed
											? "bg-emerald-600"
											: "bg-primary"
										: "bg-border"
								)}
							/>
						) : null}
						<span
							aria-hidden
							className={cn(
								"bg-background relative z-10 flex size-6 items-center justify-center rounded-full border-2",
								done &&
									(completed
										? "border-emerald-600 bg-emerald-600 text-white"
										: "border-primary bg-primary text-primary-foreground"),
								current && "border-primary ring-primary/15 ring-4",
								!done && !current && "border-border"
							)}
						>
							{done ? (
								<HugeiconsIcon icon={Tick02Icon} strokeWidth={2.5} className="size-3.5" />
							) : current ? (
								<span className="bg-primary size-2.5 rounded-full" />
							) : null}
						</span>
						<span
							className={cn(
								"px-0.5 text-[0.6875rem] leading-tight md:text-xs",
								done && "text-foreground font-medium",
								current && "text-primary font-semibold",
								!done && !current && "text-muted-foreground"
							)}
						>
							{label}
							<span className="sr-only">
								{done ? " (done)" : current ? " (in progress)" : " (not started)"}
							</span>
						</span>
					</li>
				)
			})}
		</ol>
	)
}
