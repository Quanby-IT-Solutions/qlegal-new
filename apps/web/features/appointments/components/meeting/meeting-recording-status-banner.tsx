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

/** Live elapsed timer for principals/guests while the ENP is recording. */
export function MeetingRecordingStatusBanner({
	sessionRoomId,
	isEnp,
}: {
	sessionRoomId: string
	isEnp: boolean
}) {
	const [active, setActive] = React.useState(false)
	const [startedAtMs, setStartedAtMs] = React.useState<number | null>(null)
	const [elapsed, setElapsed] = React.useState(0)

	React.useEffect(() => {
		if (isEnp) return undefined
		const off = subscribeQlegalEvent("session:recording-notice", payload => {
			if (payload.sessionRoomId !== sessionRoomId) return
			if (payload.status === "started") {
				setActive(true)
				setStartedAtMs(null)
				setElapsed(0)
			}
			if (payload.status === "acknowledged") {
				const parsed = payload.startedAt ? Date.parse(payload.startedAt) : Number.NaN
				setStartedAtMs(Number.isFinite(parsed) ? parsed : Date.now())
				setActive(true)
			}
			if (payload.status === "stopped") {
				setActive(false)
				setStartedAtMs(null)
				setElapsed(0)
			}
		})
		return () => off()
	}, [isEnp, sessionRoomId])

	React.useEffect(() => {
		if (!active || startedAtMs === null) return undefined
		const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)))
		tick()
		const id = window.setInterval(tick, 500)
		return () => window.clearInterval(id)
	}, [active, startedAtMs])

	if (isEnp || !active) return null

	return (
		<span
			className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs font-medium text-red-600 dark:text-red-400"
			role="status"
			aria-live="polite"
		>
			<span className="size-2 animate-pulse rounded-full bg-red-500" aria-hidden />
			Recording{startedAtMs !== null ? ` · ${formatElapsed(elapsed)}` : "…"}
		</span>
	)
}
