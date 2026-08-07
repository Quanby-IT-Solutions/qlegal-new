"use client"

import * as React from "react"

import type { MeetingRecording } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { resolveRecordingPlaybackUrl } from "@/features/appointments/lib/resolve-recording-playback-url"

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
	onDownload,
	isPreparingDownload,
}: {
	recording: MeetingRecording
	variant: "session" | "library"
	downloadHref?: string
	onDeleteRecording?: (fileObjectId: string) => void
	isDeleting?: boolean
	onView: () => void
	onDownload: () => void
	isPreparingDownload?: boolean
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
						<p className="text-muted-foreground truncate text-[11px]" title={recording.fileName}>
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
					) : (
						<Button
							type="button"
							size="sm"
							variant="outline"
							disabled={isPreparingDownload}
							onClick={onDownload}
						>
							{isPreparingDownload ? "Preparing…" : "Download"}
						</Button>
					)}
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
	/** Fallback API file URL (used only if signed URL resolution fails for download). */
	getRecordingHref: (fileObjectId: string) => string
	onDeleteRecording?: (fileObjectId: string) => void
	isDeletingRecording?: (fileObjectId: string) => boolean
	variant?: "session" | "library"
	showHeader?: boolean
}) {
	const [preview, setPreview] = React.useState<MeetingRecording | null>(null)
	const [playbackUrl, setPlaybackUrl] = React.useState<string | null>(null)
	const [playbackError, setPlaybackError] = React.useState<string | null>(null)
	const [playbackLoading, setPlaybackLoading] = React.useState(false)
	const [downloadUrls, setDownloadUrls] = React.useState<Record<string, string>>({})
	const [preparingDownloadId, setPreparingDownloadId] = React.useState<string | null>(null)
	const blobUrlsRef = React.useRef<Set<string>>(new Set())

	const revokeBlobUrl = React.useCallback((url: string | null) => {
		if (!url || !url.startsWith("blob:")) return
		URL.revokeObjectURL(url)
		blobUrlsRef.current.delete(url)
	}, [])

	const trackBlobUrl = React.useCallback((url: string) => {
		if (url.startsWith("blob:")) blobUrlsRef.current.add(url)
	}, [])

	React.useEffect(() => {
		return () => {
			for (const url of blobUrlsRef.current) {
				URL.revokeObjectURL(url)
			}
			blobUrlsRef.current.clear()
		}
	}, [])

	React.useEffect(() => {
		if (!preview) {
			setPlaybackUrl(null)
			setPlaybackError(null)
			setPlaybackLoading(false)
			return
		}

		let cancelled = false
		setPlaybackLoading(true)
		setPlaybackError(null)
		setPlaybackUrl(null)

		void resolveRecordingPlaybackUrl(preview.fileObjectId)
			.then(url => {
				if (cancelled) {
					if (url.startsWith("blob:")) URL.revokeObjectURL(url)
					return
				}
				trackBlobUrl(url)
				setPlaybackUrl(url)
				setDownloadUrls(prev => ({ ...prev, [preview.fileObjectId]: url }))
			})
			.catch(e => {
				if (cancelled) return
				setPlaybackError(e instanceof Error ? e.message : "Could not load recording.")
			})
			.finally(() => {
				if (!cancelled) setPlaybackLoading(false)
			})

		return () => {
			cancelled = true
		}
	}, [preview, trackBlobUrl])

	React.useEffect(() => {
		return () => {
			if (playbackUrl?.startsWith("blob:")) {
				revokeBlobUrl(playbackUrl)
			}
		}
	}, [playbackUrl, revokeBlobUrl])

	async function prepareDownload(recording: MeetingRecording) {
		const cached = downloadUrls[recording.fileObjectId]
		if (cached && !cached.startsWith("blob:")) {
			window.open(cached, "_blank", "noopener,noreferrer")
			return
		}
		setPreparingDownloadId(recording.fileObjectId)
		try {
			const url = await resolveRecordingPlaybackUrl(recording.fileObjectId)
			trackBlobUrl(url)
			setDownloadUrls(prev => ({ ...prev, [recording.fileObjectId]: url }))
			const a = document.createElement("a")
			a.href = url
			a.download = recording.fileName
			a.rel = "noopener"
			document.body.appendChild(a)
			a.click()
			a.remove()
		} catch {
			window.open(getRecordingHref(recording.fileObjectId), "_blank", "noopener,noreferrer")
		} finally {
			setPreparingDownloadId(null)
		}
	}

	const emptyMessage =
		variant === "library"
			? "No recordings yet. When a live session ends, the session recording will appear here for playback and download."
			: "No recording yet. One continuous session recording is saved when the notary ends the session."

	return (
		<>
			<div className="space-y-3 pb-1">
				{showHeader ? (
					<div className="space-y-1">
						<h3 className="text-sm font-semibold tracking-tight">Recordings</h3>
						<p className="text-muted-foreground text-xs leading-relaxed">
							{variant === "library"
								? "Stored meeting recordings from your live sessions."
								: "One recording per appointment. It appears here after the notary ends the session."}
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
								downloadHref={
									downloadUrls[recording.fileObjectId] &&
									!downloadUrls[recording.fileObjectId]!.startsWith("blob:")
										? downloadUrls[recording.fileObjectId]
										: undefined
								}
								onDeleteRecording={onDeleteRecording}
								isDeleting={Boolean(isDeletingRecording?.(recording.fileObjectId))}
								onView={() => setPreview(recording)}
								onDownload={() => void prepareDownload(recording)}
								isPreparingDownload={preparingDownloadId === recording.fileObjectId}
							/>
						))}
					</div>
				)}
			</div>

			<Dialog open={preview !== null} onOpenChange={open => !open && setPreview(null)}>
				<DialogContent className="flex w-[min(96vw,56rem)] max-w-[min(96vw,56rem)] flex-col gap-4 p-5 sm:max-w-[56rem] sm:p-6">
					<DialogHeader>
						<DialogTitle className="text-lg">
							{preview?.appointmentTitle ?? preview?.fileName ?? "Recording"}
						</DialogTitle>
						{preview ? (
							<DialogDescription className="text-sm">
								{formatRecordedAt(preview.linkedAt)}
								{preview.sizeBytes ? ` · ${formatBytes(preview.sizeBytes)}` : ""}
							</DialogDescription>
						) : null}
					</DialogHeader>
					{playbackLoading ? (
						<p className="text-muted-foreground text-sm">Loading recording…</p>
					) : null}
					{playbackError ? (
						<p className="text-destructive text-sm leading-relaxed">{playbackError}</p>
					) : null}
					{playbackUrl ? (
						<video
							key={playbackUrl}
							className="bg-muted max-h-[min(80vh,720px)] w-full rounded-lg"
							src={playbackUrl}
							controls
							autoPlay
							playsInline
							preload="metadata"
						/>
					) : null}
				</DialogContent>
			</Dialog>
		</>
	)
}
