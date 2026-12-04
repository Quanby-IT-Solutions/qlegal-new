import type * as React from "react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import type { NextStep } from "../lib/next-step-guidance"
import type { SessionProgressTone } from "../lib/session-progress"

const TONE_LABEL: Record<SessionProgressTone, string> = {
	signing: "Signing",
	completed: "Completed",
}

/** SE-3: one banner, one next action — reused wherever the guidance map is shown. */
export function NextStepBanner({
	step,
	className,
	onAction,
	actionDisabled = false,
	tone,
	children,
}: {
	step: NextStep | null
	className?: string
	/** SE-6: when provided and the step carries an action, it renders as a real button. */
	onAction?: () => void
	actionDisabled?: boolean
	/**
	 * Session progress state. Replaces the "Waiting" / "Next step" label with Signing or
	 * Completed (green). Omit for the default label (an amber dot marks Waiting when
	 * children, such as the progress indicator, are present).
	 */
	tone?: SessionProgressTone
	/** Extra content under the instruction (e.g. the session progress indicator). */
	children?: React.ReactNode
}) {
	if (!step) return null
	const label = tone ? TONE_LABEL[tone] : step.waitingOnOthers ? "Waiting" : "Next step"
	const showWaitingDot = !tone && step.waitingOnOthers && Boolean(children)
	return (
		<div
			role="status"
			data-tone={tone}
			className={cn(
				"border-primary/25 bg-primary/5 rounded-lg border px-3 py-2.5 text-sm",
				tone === "completed" && "border-emerald-600/30 bg-emerald-600/5",
				className
			)}
		>
			<p
				className={cn(
					"text-muted-foreground flex items-center gap-1.5 text-xs font-medium tracking-wide uppercase",
					tone === "completed" && "text-emerald-700 dark:text-emerald-400"
				)}
			>
				{label}
				{showWaitingDot ? (
					<span
						aria-hidden
						className="size-1.5 rounded-full bg-amber-500"
						data-testid="waiting-dot"
					/>
				) : null}
				{tone === "completed" ? (
					<span aria-hidden className="size-1.5 rounded-full bg-emerald-600" />
				) : null}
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
