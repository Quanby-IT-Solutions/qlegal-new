"use client"

import { ArrowRight01Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"
import { SessionProgressIndicator } from "@/features/session-flow/components/session-progress-indicator"
import type { NextStep } from "@/features/session-flow/lib/next-step-guidance"
import {
	SESSION_PROGRESS_SIGNING_INDEX,
	SESSION_PROGRESS_STEPS,
} from "@/features/session-flow/lib/session-progress"

export type EnpChecklistItem = {
	key: string
	label: string
	done: boolean
	doneLabel: string
	pendingLabel: string
	/**
	 * An optional step never reads as a blocker: while it is not done it uses neutral styling and a
	 * quiet badge instead of the amber "needs attention" look.
	 */
	optional?: boolean
	/** One short line under the label (e.g. when an optional step can be done). */
	hint?: string
	onSelect?: () => void
}

/** Small list of real readiness checks (eDST saved, signers set up); each row jumps to its card. */
export function EnpMobileChecklist({
	items,
	className,
	columns = 1,
}: {
	items: EnpChecklistItem[]
	className?: string
	/** `2`: desktop, the rows sit side by side. */
	columns?: 1 | 2
}) {
	if (items.length === 0) return null
	return (
		<ul
			aria-label="Before the session"
			className={cn(columns === 2 ? "grid gap-3 sm:grid-cols-2" : "space-y-2", className)}
		>
			{items.map(item => (
				<li key={item.key}>
					<button
						type="button"
						onClick={item.onSelect}
						className="bg-card hover:bg-muted/40 focus-visible:ring-ring flex min-h-11 w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm outline-none focus-visible:ring-2"
					>
						<span
							aria-hidden
							className={cn(
								"flex size-5 shrink-0 items-center justify-center rounded-full border-2",
								item.done
									? "border-emerald-600 bg-emerald-600 text-white"
									: item.optional
										? "border-muted-foreground/40"
										: "border-amber-500"
							)}
						>
							{item.done ? (
								<HugeiconsIcon icon={Tick02Icon} strokeWidth={2.5} className="size-3" />
							) : null}
						</span>
						<span className="min-w-0 flex-1">
							<span className={cn("block font-medium", columns === 1 && "truncate")}>
								{item.label}
							</span>
							{item.hint && !item.done ? (
								<span className="text-muted-foreground block text-xs leading-snug">
									{item.hint}
								</span>
							) : null}
						</span>
						<span
							className={cn(
								"inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap",
								item.done
									? "border-emerald-600/25 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
									: item.optional
										? "border-border bg-muted/50 text-muted-foreground"
										: "border-amber-500/40 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
							)}
						>
							{item.done ? item.doneLabel : item.pendingLabel}
						</span>
						<HugeiconsIcon
							icon={ArrowRight01Icon}
							strokeWidth={2}
							aria-hidden
							className="text-muted-foreground size-4 shrink-0"
						/>
					</button>
				</li>
			))}
		</ul>
	)
}

const WAITING_TEXT = "Waiting for the scheduled session window to open."
const SIGNING_TEXT = "The session is open. Start or join it to sign the document."
const COMPLETED_TEXT = "All parties have signed. This transaction is complete."

/**
 * ENP phone status banner: progress label and status, the shared 4-step indicator, then
 * the real "Next step" guidance and the readiness checklist.
 */
export function EnpMobileStatusPanel({
	progressIndex,
	nextStep,
	checklist,
	layout = "mobile",
}: {
	progressIndex: number
	nextStep: NextStep | null
	checklist: EnpChecklistItem[]
	/** `desktop`: wider indicator spacing and the checklist rows side by side. */
	layout?: "mobile" | "desktop"
}) {
	const desktop = layout === "desktop"
	const completed = progressIndex >= SESSION_PROGRESS_STEPS.length
	const signing = progressIndex === SESSION_PROGRESS_SIGNING_INDEX
	const label = completed ? "Completed" : signing ? "Signing" : "Waiting"
	const text = completed ? COMPLETED_TEXT : signing ? SIGNING_TEXT : WAITING_TEXT
	return (
		<section
			role="status"
			aria-label="Session status"
			data-progress={label.toLowerCase()}
			className={cn(
				"border-primary/25 bg-primary/5 min-w-0 space-y-3 rounded-xl border p-4 text-sm",
				desktop && "space-y-4 p-5",
				completed && "border-emerald-600/30 bg-emerald-600/5"
			)}
		>
			<div>
				<p
					className={cn(
						"text-primary flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase",
						completed && "text-emerald-700 dark:text-emerald-400"
					)}
				>
					<span
						aria-hidden
						className={cn("size-1.5 rounded-full", completed ? "bg-emerald-600" : "bg-amber-500")}
					/>
					{label}
				</p>
				<p className="mt-1 text-base leading-relaxed">{text}</p>
			</div>
			<SessionProgressIndicator
				currentIndex={progressIndex}
				className={cn("border-primary/15 border-t pt-3", desktop && "px-6 pt-4 lg:px-12")}
			/>
			{nextStep && !completed ? (
				<div className="border-primary/15 space-y-2 border-t pt-3">
					<p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
						Next step
					</p>
					<p className="leading-relaxed" data-testid="enp-next-step">
						{nextStep.action ? <span className="font-semibold">{nextStep.action} — </span> : null}
						{nextStep.instruction}
					</p>
					<EnpMobileChecklist items={checklist} columns={desktop ? 2 : 1} />
				</div>
			) : null}
		</section>
	)
}
