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
import { RecordingRunSection } from "@/features/recordings/components/recording-run-section"
import {
	groupRecordingsByRun,
	pluralParts,
	recordingContextLabel,
	recordingMeetingContext,
	recordingPartLabel,
	type LiveRecordingState,
	type RecordingRunGroup,
} from "@/features/recordings/lib/group-recordings"

export { groupRecordingsByRun, recordingRunTitle } from "@/features/recordings/lib/group-recordings"
export type {
	LiveRecordingState,
	RecordingRunGroup,
} from "@/features/recordings/lib/group-recordings"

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
	contextLabel,
	onDeleteRecording,
	isDeleting,
	onView,
}: {
	recording: MeetingRecording
	variant: "session" | "library"
	downloadHref?: string
	/** "Part 2 of 3". Only given when the meeting has more than one recording. */
	partLabel?: string
	/** Names this recording for assistive tech, e.g. "Part 2 of 3, Meeting 2". */
	contextLabel: string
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
					<Button
						type="button"
						size="sm"
						variant="default"
						aria-label={`View ${contextLabel}`}
						onClick={onView}
					>
						View
					</Button>
					{downloadHref ? (
						<a
							href={downloadHref}
							download={recording.fileName}
							aria-label={`Download ${contextLabel}`}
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
							aria-label={`Delete ${contextLabel}`}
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
	/** What the player plays: one recording, or a meeting's parts in order (Play all). */
	const [preview, setPreview] = React.useState<MeetingRecording[] | null>(null)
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

	const emptyMessage = "No recordings yet. Recordings appear here as they're saved."

	const showEmpty = recordings.length === 0 && !live

	function renderRecordings(group: RecordingRunGroup, isLatest: boolean) {
		const count = group.recordings.length
		const meetingTitle = recordingMeetingContext(group, isLatest, hasMultipleRuns)
		return group.recordings.map((recording, index) => {
			const partLabel = recordingPartLabel(index, count)
			const contextLabel = recordingContextLabel({
				partLabel,
				meetingTitle,
				fallback: recording.fileName,
			})
			return (
				<RecordingCard
					key={recording.fileObjectId}
					recording={recording}
					variant={variant}
					partLabel={partLabel}
					contextLabel={contextLabel}
					downloadHref={getRecordingHref(recording.fileObjectId)}
					onDeleteRecording={
						onDeleteRecording ? rec => setPendingDelete({ recording: rec, partLabel }) : undefined
					}
					isDeleting={Boolean(isDeletingRecording?.(recording.fileObjectId))}
					onView={() => setPreview([recording])}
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
								: "Recordings from this appointment appear here as they're saved."}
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
									{renderRecordings(group, groupIndex === 0)}
									{group.hasLive ? renderLiveRow() : null}
								</>
							)
							return hasMultipleRuns ? (
								<RecordingRunSection
									key={group.run}
									group={group}
									isLatest={groupIndex === 0}
									onPlayAll={() => setPreview(group.recordings)}
								>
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
					recording={preview[0] ?? null}
					queue={preview.length > 1 ? preview : undefined}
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
