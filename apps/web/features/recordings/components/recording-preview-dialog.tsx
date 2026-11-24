"use client"

import * as React from "react"
import { NextIcon, PreviousIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { MeetingRecording } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { resolveRecordingPlaybackUrl } from "@/features/appointments/lib/resolve-recording-playback-url"

/**
 * Plays one recording, or a queue of them in order ("Play all"): the next part starts when the
 * current one ends, and Previous / Next move through the queue by hand. A single recording (no
 * `queue`) behaves exactly as before.
 */
export function RecordingPreviewDialog({
	recording,
	queue,
	partLabels,
	open,
	onOpenChange,
}: {
	recording: MeetingRecording | null
	/** Recordings to play in sequence, oldest first. Starts at the first. */
	queue?: MeetingRecording[]
	/**
	 * What the list calls each queued recording ("Part 2 of 3"), one per queue entry. A queue can
	 * skip parts (expired or filtered out), so the position in the queue is not the part number.
	 */
	partLabels?: string[]
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const [index, setIndex] = React.useState(0)
	const [playbackUrl, setPlaybackUrl] = React.useState<string | null>(null)
	const [playbackError, setPlaybackError] = React.useState<string | null>(null)
	const [playbackLoading, setPlaybackLoading] = React.useState(false)

	const playlist = queue && queue.length > 1 ? queue : null
	const current = playlist ? (playlist[index] ?? null) : recording

	// A new queue (or a reopened dialog) starts again at Part 1.
	React.useEffect(() => {
		if (!open) setIndex(0)
	}, [open, queue])

	// Keyed on the file, not the recording object: a list refetch hands back new objects for the
	// same file and must not reload (and restart) the part that is playing.
	const currentFileObjectId = current?.fileObjectId ?? null

	React.useEffect(() => {
		if (!open || !currentFileObjectId) {
			setPlaybackUrl(null)
			setPlaybackError(null)
			setPlaybackLoading(false)
			return
		}

		let cancelled = false
		let resolvedUrl: string | null = null
		setPlaybackLoading(true)
		setPlaybackError(null)
		setPlaybackUrl(null)

		void resolveRecordingPlaybackUrl(currentFileObjectId)
			.then(url => {
				if (cancelled) {
					if (url.startsWith("blob:")) URL.revokeObjectURL(url)
					return
				}
				resolvedUrl = url
				setPlaybackUrl(url)
			})
			.catch(e => {
				if (!cancelled) {
					setPlaybackError(e instanceof Error ? e.message : "Could not load recording.")
				}
			})
			.finally(() => {
				if (!cancelled) setPlaybackLoading(false)
			})

		return () => {
			cancelled = true
			if (resolvedUrl?.startsWith("blob:")) URL.revokeObjectURL(resolvedUrl)
		}
	}, [open, currentFileObjectId])

	const partLabel = playlist
		? (partLabels?.[index] ?? `Part ${index + 1} of ${playlist.length}`)
		: null
	const hasNext = playlist ? index < playlist.length - 1 : false
	const hasPrevious = playlist ? index > 0 : false

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle>{current?.fileName ?? "Recording"}</DialogTitle>
					<DialogDescription>
						{playlist
							? `${partLabel}. The next part plays automatically.`
							: "Playback opens only after the recording URL is prepared."}
					</DialogDescription>
				</DialogHeader>
				{playbackLoading ? (
					<p className="text-muted-foreground text-sm">Preparing playback…</p>
				) : playbackError ? (
					<p className="text-destructive text-sm">{playbackError}</p>
				) : playbackUrl ? (
					<video
						key={current?.fileObjectId}
						src={playbackUrl}
						controls
						// "Play all" starts on its own, part 1 included; a single recording waits for Play.
						autoPlay={Boolean(playlist)}
						onEnded={() => {
							if (hasNext) setIndex(value => value + 1)
						}}
						className="bg-muted aspect-video w-full rounded-md"
					/>
				) : null}
				{playlist ? (
					<div className="flex items-center justify-between gap-2">
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={!hasPrevious}
							onClick={() => setIndex(value => Math.max(0, value - 1))}
						>
							<HugeiconsIcon icon={PreviousIcon} className="size-4" strokeWidth={2} aria-hidden />
							Previous part
						</Button>
						<span className="text-muted-foreground text-xs" aria-live="polite">
							{partLabel}
						</span>
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={!hasNext}
							onClick={() => setIndex(value => Math.min(playlist.length - 1, value + 1))}
						>
							Next part
							<HugeiconsIcon icon={NextIcon} className="size-4" strokeWidth={2} aria-hidden />
						</Button>
					</div>
				) : null}
				{playbackUrl ? (
					<a
						href={playbackUrl}
						download={current?.fileName}
						className={buttonVariants({ variant: "outline" })}
					>
						Download
					</a>
				) : null}
			</DialogContent>
		</Dialog>
	)
}
