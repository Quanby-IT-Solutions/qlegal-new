"use client"

import * as React from "react"
import { ArrowDown01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { ParticipantsTimelineEntry } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

import { sessionRecordView } from "../lib/session-record"

export function SessionRecord({
	entries,
	defaultOpen = true,
	className,
}: {
	entries: readonly ParticipantsTimelineEntry[]
	defaultOpen?: boolean
	className?: string
}) {
	const listId = React.useId()
	const [open, setOpen] = React.useState(defaultOpen)
	if (entries.length === 0) return null

	return (
		<div className={cn("bg-muted/80 overflow-hidden rounded-lg", className)}>
			<button
				type="button"
				className="hover:bg-muted focus-visible:ring-ring w-full rounded-lg px-2.5 py-2 text-left focus-visible:ring-2 focus-visible:outline-none"
				aria-expanded={open}
				aria-controls={listId}
				onClick={() => setOpen(current => !current)}
			>
				<div className="flex items-center justify-between gap-2">
					<p className="text-xs font-medium">Session record</p>
					<span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-300">
						{open ? "Hide" : "View"}
						<HugeiconsIcon
							icon={ArrowDown01Icon}
							className={cn("size-3.5", open && "rotate-180")}
							strokeWidth={2}
						/>
					</span>
				</div>
			</button>
			{open ? (
				<ul
					id={listId}
					className="divide-border/60 border-border/60 divide-y border-t px-2.5 pb-1.5"
				>
					{entries.map((entry, index) => {
						const view = sessionRecordView(entry)
						const key = entry.userId ?? entry.email ?? `${entry.name}-${index}`
						return (
							<li key={key} className="min-w-0 py-1.5">
								<div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
									<p className="truncate text-xs font-medium" title={view.name}>
										{view.name}
									</p>
									<p className="text-muted-foreground text-[11px]">
										{view.roleLabel}
										{view.modeLabel ? ` \u00B7 ${view.modeLabel}` : ""}
									</p>
								</div>
								{view.lines.map(line => (
									<p
										key={line}
										className="text-muted-foreground min-w-0 text-[11px] break-words"
									>
										{line}
									</p>
								))}
							</li>
						)
					})}
				</ul>
			) : null}
		</div>
	)
}
