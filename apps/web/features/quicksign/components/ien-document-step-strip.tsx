"use client"

import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"

import type { IenDocumentStep } from "../lib/ien-enp-signing-steps"

/** Compact per-document progress on /ien-session: where this document is, and what comes next. */
export function IenDocumentStepStrip({ steps, next }: { steps: IenDocumentStep[]; next: string }) {
	return (
		<div className="space-y-1.5 pt-1">
			<ol aria-label="Document progress" className="grid grid-cols-4 gap-1">
				{steps.map((step, index) => (
					<li
						key={step.key}
						aria-current={step.state === "current" ? "step" : undefined}
						className="flex min-w-0 flex-col gap-1"
					>
						<span
							aria-hidden
							className={cn(
								"h-1 rounded-full",
								step.state === "done"
									? "bg-emerald-500"
									: step.state === "current"
										? "bg-primary"
										: "bg-muted"
							)}
						/>
						<span
							className={cn(
								"flex min-w-0 items-center gap-1 text-[0.625rem] leading-tight",
								step.state === "current" ? "text-foreground font-semibold" : "text-muted-foreground"
							)}
						>
							{step.state === "done" ? (
								<HugeiconsIcon
									icon={CheckmarkCircle02Icon}
									className="size-3 shrink-0 text-emerald-600"
									strokeWidth={2}
								/>
							) : (
								<span className="shrink-0 tabular-nums">{index + 1}.</span>
							)}
							<span className="truncate">{step.label}</span>
						</span>
					</li>
				))}
			</ol>
			<p role="status" className="text-[0.6875rem] leading-snug font-medium">
				{next}
			</p>
		</div>
	)
}
