import { cn } from "@/core/lib/utils"

import type { EnpNextStep } from "../lib/next-step-guidance"

/** SE-3: one banner, one next action — reused wherever the guidance map is shown. */
export function NextStepBanner({
	step,
	className,
}: {
	step: EnpNextStep | null
	className?: string
}) {
	if (!step) return null
	return (
		<div
			role="status"
			className={cn(
				"border-primary/25 bg-primary/5 rounded-lg border px-3 py-2.5 text-sm",
				className
			)}
		>
			<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
				{step.waitingOnOthers ? "Waiting" : "Next step"}
			</p>
			<p className="mt-0.5 leading-relaxed">
				{step.action ? <span className="font-semibold">{step.action} — </span> : null}
				{step.instruction}
			</p>
		</div>
	)
}
