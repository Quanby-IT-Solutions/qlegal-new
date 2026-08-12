"use client"

import * as React from "react"

import type { MeetingRecording } from "@repo/contracts"

import { buttonVariants } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { resolveRecordingPlaybackUrl } from "@/features/appointments/lib/resolve-recording-playback-url"

export function RecordingPreviewDialog({
	recording,
	open,
	onOpenChange,
}: {
	recording: MeetingRecording | null
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const [playbackUrl, setPlaybackUrl] = React.useState<string | null>(null)
	const [playbackError, setPlaybackError] = React.useState<string | null>(null)
	const [playbackLoading, setPlaybackLoading] = React.useState(false)

	React.useEffect(() => {
		if (!open || !recording) {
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

		void resolveRecordingPlaybackUrl(recording.fileObjectId)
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
	}, [open, recording])

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle>{recording?.fileName ?? "Recording"}</DialogTitle>
					<DialogDescription>
						Playback opens only after the recording URL is prepared.
					</DialogDescription>
				</DialogHeader>
				{playbackLoading ? (
					<p className="text-muted-foreground text-sm">Preparing playback…</p>
				) : playbackError ? (
					<p className="text-destructive text-sm">{playbackError}</p>
				) : playbackUrl ? (
					<video src={playbackUrl} controls className="bg-muted aspect-video w-full rounded-md" />
				) : null}
				{playbackUrl ? (
					<a
						href={playbackUrl}
						download={recording?.fileName}
						className={buttonVariants({ variant: "outline" })}
					>
						Download
					</a>
				) : null}
			</DialogContent>
		</Dialog>
	)
}
