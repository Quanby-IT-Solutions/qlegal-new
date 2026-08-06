"use client"

import * as React from "react"

import { subscribeQlegalEvent } from "@/services/ws/ws-client"

function pad2(n: number) {
	return n.toString().padStart(2, "0")
}

function formatElapsed(totalSeconds: number) {
	const h = Math.floor(totalSeconds / 3600)
	const m = Math.floor((totalSeconds % 3600) / 60)
	const s = Math.floor(totalSeconds % 60)
	return h > 0 ? `${pad2(h)}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`
}

/** Header status for continuous server recording + ENP leave pause. */
export function MeetingRecordingStatusBanner({
	sessionRoomId,
	recordingActive,
}: {
	sessionRoomId: string
	/** True after server egress start succeeded for this join. */
	recordingActive: boolean
}) {
	const [paused, setPaused] = React.useState(false)
	const [elapsedSeconds, setElapsedSeconds] = React.useState(0)

	React.useEffect(() => {
		const offPaused = subscribeQlegalEvent("session:meeting-paused", payload => {
			if (payload.sessionRoomId !== sessionRoomId) return
			setPaused(true)
		})
		const offResumed = subscribeQlegalEvent("session:meeting-resumed", payload => {
			if (payload.sessionRoomId !== sessionRoomId) return
			setPaused(false)
		})
		return () => {
			offPaused()
			offResumed()
		}
	}, [sessionRoomId])

	React.useEffect(() => {
		if (!recordingActive) {
			setElapsedSeconds(0)
			return
		}
		const startedAt = Date.now()
		setElapsedSeconds(0)
		const id = window.setInterval(() => {
			setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000))
		}, 1000)
		return () => window.clearInterval(id)
	}, [recordingActive])

	if (paused) {
		return (
			<span
				className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-200"
				role="status"
				aria-live="polite"
			>
				Paused — waiting for notary
			</span>
		)
	}

	if (!recordingActive) return null

	const elapsedLabel = formatElapsed(elapsedSeconds)

	return (
		<span
			className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs font-medium tabular-nums text-red-600 dark:text-red-400"
			role="status"
			aria-live="polite"
			aria-label={`Recording ${elapsedLabel}`}
			title={`Recording ${elapsedLabel}`}
		>
			<span className="size-2 animate-pulse rounded-full bg-red-500" aria-hidden />
			Recording
			<span className="font-semibold tracking-tight">{elapsedLabel}</span>
		</span>
	)
}

/** Full-stage overlay for clients/guests while the ENP has left (meeting paused). */
export function MeetingPausedOverlay({
	sessionRoomId,
	hiddenForEnp,
}: {
	sessionRoomId: string
	hiddenForEnp: boolean
}) {
	const [paused, setPaused] = React.useState(false)

	React.useEffect(() => {
		const offPaused = subscribeQlegalEvent("session:meeting-paused", payload => {
			if (payload.sessionRoomId !== sessionRoomId) return
			setPaused(true)
		})
		const offResumed = subscribeQlegalEvent("session:meeting-resumed", payload => {
			if (payload.sessionRoomId !== sessionRoomId) return
			setPaused(false)
		})
		return () => {
			offPaused()
			offResumed()
		}
	}, [sessionRoomId])

	if (hiddenForEnp || !paused) return null

	return (
		<div
			className="bg-background/80 absolute inset-0 z-20 flex items-center justify-center p-6 backdrop-blur-sm"
			role="status"
			aria-live="polite"
		>
			<div className="max-w-md space-y-2 rounded-lg border bg-card px-5 py-4 text-center shadow-sm">
				<p className="text-sm font-semibold">Meeting paused</p>
				<p className="text-muted-foreground text-xs leading-relaxed">
					The notary has left temporarily. Please wait — the session recording continues in the
					background and will resume when they return.
				</p>
			</div>
		</div>
	)
}
