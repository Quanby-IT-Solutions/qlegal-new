"use client"

import * as React from "react"
import dynamic from "next/dynamic"

import type { MeetingRecording } from "@repo/contracts"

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
	onDeleteRecording,
	isDeleting,
	onView,
}: {
	recording: MeetingRecording
	variant: "session" | "library"
	downloadHref?: string
	onDeleteRecording?: (fileObjectId: string) => void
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
							onClick={() => onDeleteRecording(recording.fileObjectId)}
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
}: {
	recordings: MeetingRecording[]
	/** Stable API file URL used for list downloads. */
	getRecordingHref: (fileObjectId: string) => string
	onDeleteRecording?: (fileObjectId: string) => void
	isDeletingRecording?: (fileObjectId: string) => boolean
	variant?: "session" | "library"
	showHeader?: boolean
}) {
	const [preview, setPreview] = React.useState<MeetingRecording | null>(null)

	const emptyMessage =
		variant === "library"
			? "No recordings yet. When a live session ends, its recordings will appear here for playback and download."
			: "No recordings yet. One or more recordings are saved with this appointment when the notary ends the session."

	return (
		<>
			<div className="space-y-3 pb-1">
				{showHeader ? (
					<div className="space-y-1">
						<h3 className="text-sm font-semibold tracking-tight">Recordings</h3>
						<p className="text-muted-foreground text-xs leading-relaxed">
							{variant === "library"
								? "Stored meeting recordings from your live sessions."
								: "All recordings from this appointment appear here after the notary ends the session."}
						</p>
					</div>
				) : null}

				{recordings.length === 0 ? (
					<Card className="shadow-sm">
						<CardContent className="text-muted-foreground px-4 py-10 text-center text-sm leading-relaxed">
							{emptyMessage}
						</CardContent>
					</Card>
				) : (
					<div className="space-y-2">
						{recordings.map(recording => (
							<RecordingCard
								key={recording.id}
								recording={recording}
								variant={variant}
								downloadHref={getRecordingHref(recording.fileObjectId)}
								onDeleteRecording={onDeleteRecording}
								isDeleting={Boolean(isDeletingRecording?.(recording.fileObjectId))}
								onView={() => setPreview(recording)}
							/>
						))}
					</div>
				)}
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
		</>
	)
}
