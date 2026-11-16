"use client"

import * as React from "react"
import dynamic from "next/dynamic"

import type { MeetingRecording } from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"

const RecordingPreviewDialog = dynamic(
	() =>
		import("@/features/recordings/components/recording-preview-dialog").then(
			mod => mod.RecordingPreviewDialog
		),
	{ ssr: false }
)

function formatBytes(bytes: number): string {
	if (!bytes || bytes <= 0) return "0 B"
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatRecordedAt(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return d.toLocaleString(undefined, {
		dateStyle: "medium",
		timeStyle: "short",
	})
}

function RecordingCard({
	recording,
	variant,
	downloadHref,
	partLabel,
	onDeleteRecording,
	isDeleting,
	onView,
}: {
	recording: MeetingRecording
	variant: "session" | "library"
	downloadHref?: string
	/** "Part 2 of 3". Only given when the meeting has more than one recording. */
	partLabel?: string
	onDeleteRecording?: (recording: MeetingRecording) => void
	isDeleting?: boolean
	onView: () => void
}) {
	const title =
		variant === "library" && recording.appointmentTitle
			? recording.appointmentTitle
			: recording.fileName

	return (
		<Card className="shadow-sm">
			<CardContent className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="min-w-0 flex-1 space-y-0.5">
					<p className="truncate text-sm font-medium">{title}</p>
					<p className="text-muted-foreground text-xs">
						{partLabel ? `${partLabel} · ` : null}
						{formatRecordedAt(recording.linkedAt)}
						{recording.sizeBytes ? ` · ${formatBytes(recording.sizeBytes)}` : null}
					</p>
					{variant === "library" ? (
						<p
							className="text-muted-foreground truncate text-[0.6875rem]"
							title={recording.fileName}
						>
							{recording.fileName}
						</p>
					) : null}
				</div>
				<div className="flex shrink-0 flex-wrap gap-2">
					<Button type="button" size="sm" variant="default" onClick={onView}>
						View
					</Button>
					{downloadHref ? (
						<a
							href={downloadHref}
							download={recording.fileName}
							className={buttonVariants({ variant: "outline", size: "sm" })}
						>
							Download
						</a>
					) : null}
					{onDeleteRecording ? (
						<Button
							type="button"
							size="sm"
							variant="destructive"
							disabled={isDeleting}
							onClick={() => onDeleteRecording(recording)}
						>
							{isDeleting ? "Deleting…" : "Delete"}
						</Button>
					) : null}
				</div>
			</CardContent>
		</Card>
	)
}

export type RecordingRunGroup = {
	/**
	 * The stored run number from the API (0 when a recording carries none). Only used to group and
	 * order; it is never shown.
	 */
	run: number
	/**
	 * What the title shows: this meeting's position among the VISIBLE meetings, oldest first
	 * (1 = earliest). Meetings with no recording have no group, so numbers never skip.
	 */
	meetingNumber: number
	/** Recordings of this meeting, oldest first (Part 1 is the earliest). */
	recordings: MeetingRecording[]
	/** True for a meeting that has no saved recording yet but is recording right now. */
	liveOnly: boolean
	/** True when the live recording row belongs in this meeting. */
	hasLive: boolean
}

export type LiveRecordingState = {
	/**
	 * The room's current meeting run (`StartSessionRecordingResult.sessionRun`). Unknown (null or
	 * undefined) attaches the live row to the highest visible meeting.
	 */
	run?: number | null
}

/**
 * Group recordings by meeting run (a reschedule starts a new run) so a rescheduled meeting's
 * recordings are never shown as extra parts of the earlier meeting.
 *
 * - A run only exists here if it has a recording, so empty meetings are hidden.
 * - Visible meetings are numbered 1..n by position, oldest first, then returned latest first
 *   (descending run order). Stored run gaps (1, 3, 4) never show.
 * - A recording with no run (from before runs were tracked) counts as the lowest run.
 * - A live recording in a run newer than every saved one adds a live-only meeting at the top.
 */
export function groupRecordingsByRun(
	recordings: MeetingRecording[],
	live?: LiveRecordingState | null
): RecordingRunGroup[] {
	const byRun = new Map<number, MeetingRecording[]>()
	for (const recording of recordings) {
		const run = recording.sessionRun ?? 0
		const list = byRun.get(run)
		if (list) list.push(recording)
		else byRun.set(run, [recording])
	}

	let liveRun: number | null = null
	if (live) {
		const highest = byRun.size > 0 ? Math.max(...byRun.keys()) : null
		const reported = typeof live.run === "number" ? live.run : null
		if (reported !== null && (highest === null || reported > highest)) {
			liveRun = reported
			if (!byRun.has(reported)) byRun.set(reported, [])
		} else if (reported !== null && byRun.has(reported)) {
			liveRun = reported
		} else if (highest !== null) {
			liveRun = highest
		} else {
			// Nothing saved and the run is unknown: a single live-only meeting.
			liveRun = reported ?? 1
			byRun.set(liveRun, [])
		}
	}

	return [...byRun.entries()]
		.sort((x, y) => x[0] - y[0])
		.map(([run, list], index) => ({
			run,
			meetingNumber: index + 1,
			recordings: [...list].sort(
				(x, y) => new Date(x.linkedAt).getTime() - new Date(y.linkedAt).getTime()
			),
			liveOnly: list.length === 0,
			hasLive: liveRun === run,
		}))
		.reverse()
}

/** "Meeting 2" for the latest meeting (the badge says Latest), else "Meeting 1 (before reschedule)". */
export function recordingRunTitle(group: RecordingRunGroup, isLatest: boolean): string {
	return isLatest
		? `Meeting ${group.meetingNumber}`
		: `Meeting ${group.meetingNumber} (before reschedule)`
}

function pluralParts(count: number): string {
	return `${count} ${count === 1 ? "part" : "parts"}`
}

function RecordingRunSection({
	group,
	isLatest,
	children,
}: {
	group: RecordingRunGroup
	isLatest: boolean
	children: React.ReactNode
}) {
	const [open, setOpen] = React.useState(isLatest)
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
					aria-expanded={open}
					aria-controls={bodyId}
					aria-label={`${open ? "Collapse" : "Expand"} ${title}`}
					onClick={() => setOpen(value => !value)}
				>
					<span aria-hidden="true">{open ? "\u25BE" : "\u25B8"}</span>
				</Button>
				<h4 id={headingId} className="text-sm font-medium">
					{title}
				</h4>
				{isLatest ? <Badge variant="secondary">Latest</Badge> : null}
				<span className="text-muted-foreground ml-auto text-xs">
					{group.liveOnly ? "Recording now" : pluralParts(group.recordings.length)}
				</span>
			</div>
			<div id={bodyId} hidden={!open} className="space-y-2">
				{children}
			</div>
		</section>
	)
}

export function SessionRecordingsPanel({
	recordings,
	getRecordingHref,
	onDeleteRecording,
	isDeletingRecording,
	variant = "session",
	showHeader = true,
	live,
}: {
	recordings: MeetingRecording[]
	/** Stable API file URL used for list downloads. */
	getRecordingHref: (fileObjectId: string) => string
	onDeleteRecording?: (fileObjectId: string) => void
	isDeletingRecording?: (fileObjectId: string) => boolean
	variant?: "session" | "library"
	showHeader?: boolean
	/** Set while the server is recording, so the live row lands in the right meeting. */
	live?: LiveRecordingState | null
}) {
	const [preview, setPreview] = React.useState<MeetingRecording | null>(null)
	const [pendingDelete, setPendingDelete] = React.useState<{
		recording: MeetingRecording
		partLabel?: string
	} | null>(null)
	const [announcement, setAnnouncement] = React.useState("")

	const runGroups = groupRecordingsByRun(recordings, live)
	const hasMultipleRuns = runGroups.length > 1
	const totalParts = recordings.length

	// Positions are derived, so removing a meeting's last recording renumbers the later meetings.
	// Tell screen reader users, since a label changes under them.
	const previousNumbers = React.useRef<Map<number, number> | null>(null)
	React.useEffect(() => {
		const current = new Map(runGroups.map(group => [group.run, group.meetingNumber] as const))
		const previous = previousNumbers.current
		previousNumbers.current = current
		if (!previous) return
		for (const [run, number] of current) {
			const before = previous.get(run)
			if (before !== undefined && before !== number) {
				setAnnouncement("Meeting numbers updated")
				return
			}
		}
	})

	const emptyMessage =
		variant === "library"
			? "No recordings yet. When a live session ends, its recordings will appear here for playback and download."
			: "No recordings yet. One or more recordings are saved with this appointment when the notary ends the session."

	const showEmpty = recordings.length === 0 && !live

	function renderRecordings(group: RecordingRunGroup) {
		const count = group.recordings.length
		return group.recordings.map((recording, index) => {
			const partLabel = count > 1 ? `Part ${index + 1} of ${count}` : undefined
			return (
				<RecordingCard
					key={recording.id}
					recording={recording}
					variant={variant}
					partLabel={partLabel}
					downloadHref={getRecordingHref(recording.fileObjectId)}
					onDeleteRecording={
						onDeleteRecording ? rec => setPendingDelete({ recording: rec, partLabel }) : undefined
					}
					isDeleting={Boolean(isDeletingRecording?.(recording.fileObjectId))}
					onView={() => setPreview(recording)}
				/>
			)
		})
	}

	function renderLiveRow() {
		return (
			<Card className="shadow-sm" data-testid="live-recording-row">
				<CardContent className="px-4 py-3 text-sm">
					Recording in progress. It appears here once it&apos;s saved.
				</CardContent>
			</Card>
		)
	}

	return (
		<>
			<div className="space-y-3 pb-1">
				{showHeader ? (
					<div className="space-y-1">
						<div className="flex flex-wrap items-center gap-2">
							<h3 className="text-sm font-semibold tracking-tight">Recordings</h3>
							{hasMultipleRuns ? (
								<Badge variant="secondary">
									{runGroups.length} meetings · {pluralParts(totalParts)}
								</Badge>
							) : null}
						</div>
						<p className="text-muted-foreground text-xs leading-relaxed">
							{variant === "library"
								? "Stored meeting recordings from your live sessions."
								: "All recordings from this appointment appear here after the notary ends the session."}
						</p>
					</div>
				) : null}

				{showEmpty ? (
					<Card className="shadow-sm">
						<CardContent className="text-muted-foreground px-4 py-10 text-center text-sm leading-relaxed">
							{emptyMessage}
						</CardContent>
					</Card>
				) : (
					<div className="space-y-3">
						{runGroups.map((group, groupIndex) => {
							const body = (
								<>
									{renderRecordings(group)}
									{group.hasLive ? renderLiveRow() : null}
								</>
							)
							return hasMultipleRuns ? (
								<RecordingRunSection key={group.run} group={group} isLatest={groupIndex === 0}>
									{body}
								</RecordingRunSection>
							) : (
								<div key={group.run} className="space-y-2">
									{body}
								</div>
							)
						})}
					</div>
				)}
				<div role="status" aria-live="polite" className="sr-only">
					{announcement}
				</div>
			</div>

			{preview ? (
				<RecordingPreviewDialog
					recording={preview}
					open
					onOpenChange={open => {
						if (!open) setPreview(null)
					}}
				/>
			) : null}

			<AlertDialog
				open={pendingDelete !== null}
				onOpenChange={open => {
					if (!open) setPendingDelete(null)
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{pendingDelete?.partLabel
								? `Delete ${pendingDelete.partLabel}?`
								: "Delete this recording?"}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{pendingDelete?.partLabel
								? "This removes this part for everyone. Your other parts stay. This can't be undone."
								: "This removes this recording for everyone. This can't be undone."}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive hover:bg-destructive/90 focus-visible:border-ring focus-visible:ring-ring/50 text-white"
							onClick={() => {
								if (pendingDelete) onDeleteRecording?.(pendingDelete.recording.fileObjectId)
								setPendingDelete(null)
							}}
						>
							{pendingDelete?.partLabel ? "Delete part" : "Delete"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}
