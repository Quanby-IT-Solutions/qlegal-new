"use client"

import * as React from "react"
import { ArrowDown01Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"

export type LobbyCheckRowState = "done" | "wait" | "spin" | "failed"

const STATE_TEXT: Record<LobbyCheckRowState, string> = {
	done: "Complete",
	failed: "Needs attention",
	spin: "In progress",
	wait: "Waiting",
}

/** Lines content up under the row title: 24px status icon plus the 10px gap. */
export const LOBBY_CHECK_ROW_INSET = "mr-2 ml-[34px]"

/** Status icon for one lobby check: done, failed, in progress or waiting. */
export function LobbyCheckRowIcon({ state }: { state: LobbyCheckRowState }) {
	return (
		<span
			aria-hidden
			className={cn(
				"grid size-6 shrink-0 place-items-center rounded-full text-[13px] leading-none font-extrabold",
				state === "done" && "bg-emerald-700 text-white",
				state === "failed" && "bg-destructive text-white",
				state === "spin" &&
					"border-border border-t-primary animate-spin border-[3px] motion-reduce:animate-none",
				state === "wait" && "border-muted-foreground/60 border-2"
			)}
		>
			{state === "done" ? (
				<HugeiconsIcon icon={Tick02Icon} strokeWidth={2.6} className="size-3.5" />
			) : state === "failed" ? (
				"!"
			) : null}
		</span>
	)
}

/**
 * One line of the compact lobby "Ready to join" card: status icon, check name, a short
 * status and a 44px chevron. The row opens on its own while the person must act
 * (`autoExpand`); otherwise the chevron reveals `details`. `children` always show.
 */
export function LobbyCheckRow({
	state,
	title,
	status,
	statusText,
	autoExpand = false,
	lockOpen = false,
	details,
	expandable,
	chevronLabel = "details",
	children,
	className,
	testId,
}: {
	state: LobbyCheckRowState
	/** Also names the chevron button, so a screen reader hears which row it opens. */
	title: string
	status?: React.ReactNode
	/** Screen-reader status after the title. Defaults to the text for `state`; liveness uses "Required". */
	statusText?: string
	/** Open the row while the person has to act on it (Start, Allow, Use precise location). */
	autoExpand?: boolean
	/** Keep the row open and drop the chevron, e.g. while the action button must stay visible. */
	lockOpen?: boolean
	/** Shown only while the row is open. */
	details?: React.ReactNode
	/** Show the chevron even without `details`, for rows that read `expanded` in `children`. */
	expandable?: boolean
	/** Names what the chevron reveals, e.g. "details" or "full statement". */
	chevronLabel?: string
	children?:
		| React.ReactNode
		| ((expanded: boolean, setExpanded: (next: boolean) => void) => React.ReactNode)
	className?: string
	testId?: string
}) {
	const detailsId = React.useId()
	/** The person's own choice wins over `autoExpand` until the row needs action again. */
	const [userExpanded, setUserExpanded] = React.useState<boolean | null>(null)
	const [lastAutoExpand, setLastAutoExpand] = React.useState(autoExpand)
	if (lastAutoExpand !== autoExpand) {
		setLastAutoExpand(autoExpand)
		if (autoExpand) setUserExpanded(null)
	}
	const expanded = lockOpen || (userExpanded ?? autoExpand)
	const canExpand = !lockOpen && (expandable ?? Boolean(details))

	return (
		<div
			data-testid={testId}
			data-state={state}
			data-expanded={expanded || undefined}
			className={cn("border-border border-t py-2 pr-1.5 pl-3.5", className)}
		>
			<div className="flex min-h-11 items-center gap-2.5">
				<LobbyCheckRowIcon state={state} />
				<div className="min-w-0 flex-1">
					<p className="text-foreground text-[15px] leading-tight font-bold">
						{title}
						<span className="sr-only">: {statusText ?? STATE_TEXT[state]}</span>
					</p>
					{status ? (
						<div className="text-muted-foreground text-[13px] leading-[1.3]">{status}</div>
					) : null}
				</div>
				{canExpand ? (
					<button
						type="button"
						aria-expanded={expanded}
						aria-controls={detailsId}
						aria-label={`${expanded ? "Hide" : "Show"} ${title} ${chevronLabel}`}
						onClick={() => setUserExpanded(!expanded)}
						className="text-muted-foreground hover:bg-muted focus-visible:ring-ring/50 grid size-11 shrink-0 touch-manipulation place-items-center rounded-lg outline-none focus-visible:ring-3"
					>
						<HugeiconsIcon
							icon={ArrowDown01Icon}
							strokeWidth={2}
							className={cn(
								"size-5 transition-transform motion-reduce:transition-none",
								expanded && "rotate-180"
							)}
						/>
					</button>
				) : null}
			</div>
			<div id={detailsId}>
				{typeof children === "function" ? children(expanded, setUserExpanded) : children}
				{expanded && details ? <div className="pt-0.5 pr-2 pb-1.5 pl-[34px]">{details}</div> : null}
			</div>
		</div>
	)
}
