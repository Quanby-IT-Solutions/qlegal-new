import type * as React from "react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import type { NextStep } from "../lib/next-step-guidance"

/** SE-3: one banner, one next action — reused wherever the guidance map is shown. */
export function NextStepBanner({
	step,
	className,
	onAction,
	actionDisabled = false,
	children,
}: {
	step: NextStep | null
	className?: string
	/** SE-6: when provided and the step carries an action, it renders as a real button. */
	onAction?: () => void
	actionDisabled?: boolean
	/** Extra content under the instruction (e.g. the mobile session progress strip). */
	children?: React.ReactNode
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
				{step.action && !onAction ? <span className="font-semibold">{step.action} — </span> : null}
				{step.instruction}
			</p>
			{step.action && onAction ? (
				<Button
					type="button"
					size="sm"
					className="mt-2"
					disabled={actionDisabled}
					onClick={onAction}
				>
					{step.action}
				</Button>
			) : null}
			{children}
		</div>
	)
}
