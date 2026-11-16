"use client"

import * as React from "react"
import { ArrowDown01Icon, ArrowUp01Icon, PlayIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	pluralParts,
	recordingRunTitle,
	type RecordingRunGroup,
} from "@/features/recordings/lib/group-recordings"

/**
 * One meeting (a session run) of an appointment: a collapsible card whose header carries the
 * title, a Latest badge, the part count and, when it has several parts, a Play all action. The
 * latest meeting starts open, earlier ones collapsed. Shared by the in-meeting panel and the
 * recordings library.
 */
export function RecordingRunSection({
	group,
	isLatest,
	onPlayAll,
	children,
}: {
	group: RecordingRunGroup
	isLatest: boolean
	/** Plays this meeting's parts in order. Shown only when the meeting has 2+ recordings. */
	onPlayAll?: () => void
	children: React.ReactNode
}) {
	const [open, setOpen] = React.useState(isLatest)
	// A new latest meeting arrives: the one that was latest folds away and the new one opens.
	const [wasLatest, setWasLatest] = React.useState(isLatest)
	if (wasLatest !== isLatest) {
		setWasLatest(isLatest)
		setOpen(isLatest)
	}
	const baseId = React.useId()
	const headingId = `${baseId}-title`
	const bodyId = `${baseId}-body`
	const title = recordingRunTitle(group, isLatest)
	return (
		<section
			aria-labelledby={headingId}
			className="bg-card ring-foreground/10 space-y-2 rounded-xl p-2 ring-1"
		>
			<div className={`flex items-center gap-2 rounded-lg px-1 py-1 ${open ? "bg-muted/50" : ""}`}>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					// 44px hit target; the state is announced by aria-expanded, so the name stays fixed.
					className="min-h-11 min-w-11"
					aria-expanded={open}
					aria-controls={bodyId}
					aria-label={`Recordings of ${title}`}
					onClick={() => setOpen(value => !value)}
				>
					<HugeiconsIcon
						icon={open ? ArrowUp01Icon : ArrowDown01Icon}
						className="size-4"
						strokeWidth={2}
						aria-hidden
					/>
				</Button>
				<h4 id={headingId} className="text-sm font-medium">
					{title}
				</h4>
				{isLatest ? <Badge variant="secondary">Latest</Badge> : null}
				<span className="text-muted-foreground ml-auto text-xs">
					{group.liveOnly ? "Recording now" : pluralParts(group.recordings.length)}
				</span>
				{onPlayAll && group.recordings.length > 1 ? (
					<Button
						type="button"
						size="sm"
						aria-label={`Play all parts of ${title}`}
						onClick={onPlayAll}
					>
						<HugeiconsIcon icon={PlayIcon} className="size-4" strokeWidth={2} aria-hidden />
						Play all
					</Button>
				) : null}
			</div>
			<div id={bodyId} hidden={!open} className="space-y-2">
				{children}
			</div>
		</section>
	)
}
