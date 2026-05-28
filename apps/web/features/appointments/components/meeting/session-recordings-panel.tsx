"use client"

import type { MeetingRecording } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"

function formatBytes(bytes: number): string {
	if (!bytes || bytes <= 0) return "0 B"
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function SessionRecordingsPanel({
	recordings,
	getRecordingHref,
	onDeleteRecording,
	isDeletingRecording,
}: {
	recordings: MeetingRecording[]
	getRecordingHref: (fileObjectId: string) => string
	onDeleteRecording?: (fileObjectId: string) => void
	isDeletingRecording?: (fileObjectId: string) => boolean
}) {
	return (
		<div className="space-y-3 pb-1">
			<div className="space-y-1">
				<h3 className="text-sm font-semibold tracking-tight">Recordings</h3>
				<p className="text-muted-foreground text-xs leading-relaxed">
					Local meeting recordings created in this session. Files are also downloaded to your device
					when recording stops.
				</p>
			</div>

			{recordings.length === 0 ? (
				<Card className="shadow-sm">
					<CardContent className="text-muted-foreground px-3 py-6 text-xs leading-relaxed">
						No recordings yet. Click <span className="font-medium">Record meeting</span> above, then
						stop to add one here.
					</CardContent>
				</Card>
			) : (
				<div className="space-y-3">
					{recordings.map(recording => (
						<Card key={recording.id} className="shadow-sm">
							<CardContent className="space-y-2 px-3 py-3">
								<div className="space-y-1">
									<p className="text-xs font-medium break-all">{recording.fileName}</p>
									<p className="text-muted-foreground text-xs">
										{recording.sizeBytes ? formatBytes(recording.sizeBytes) : "Unknown size"} •{" "}
										{new Date(recording.linkedAt).toLocaleString()}
									</p>
								</div>
								<video
									className="w-full rounded-md border"
									src={getRecordingHref(recording.fileObjectId)}
									controls
									preload="metadata"
								/>
								<div className="flex flex-wrap gap-2">
									<a
										href={getRecordingHref(recording.fileObjectId)}
										target="_blank"
										rel="noopener noreferrer"
									>
										<Button type="button" size="sm" variant="outline">
											Preview
										</Button>
									</a>
									<a
										href={getRecordingHref(recording.fileObjectId)}
										download={recording.fileName}
									>
										<Button type="button" size="sm" variant="outline">
											Download again
										</Button>
									</a>
									{onDeleteRecording ? (
										<Button
											type="button"
											size="sm"
											variant="destructive"
											disabled={Boolean(isDeletingRecording?.(recording.fileObjectId))}
											onClick={() => onDeleteRecording(recording.fileObjectId)}
										>
											{isDeletingRecording?.(recording.fileObjectId)
												? "Deleting..."
												: "Delete"}
										</Button>
									) : null}
								</div>
							</CardContent>
						</Card>
					))}
				</div>
			)}
		</div>
	)
}
