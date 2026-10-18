"use client"

import * as React from "react"
import { toast } from "sonner"

import { cn } from "@/core/lib/utils"

/**
 * Warnings before the booked time runs out, once each per meeting end time. At zero the
 * server ends the session within a minute, whatever is left unsigned.
 */
const TIME_WARNINGS: { atSeconds: number; message: string; tone: "warning" | "error" }[] = [
	{
		atSeconds: 5 * 60,
		message: "5 minutes left. Finish signing — the session ends automatically when time is up.",
		tone: "warning",
	},
	{
		atSeconds: 60,
		message: "1 minute left. The session will end automatically.",
		tone: "warning",
	},
	{
		atSeconds: 0,
		message: "Time is up. The session is ending now.",
		tone: "error",
	},
]

function formatMmSs(totalSeconds: number): string {
	const clamped = Math.max(0, Math.floor(totalSeconds))
	const m = Math.floor(clamped / 60)
	const s = clamped % 60
	return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}

export function MeetingRenCountdown({
	meetingEndsAt,
	onBlockExpired,
}: {
	meetingEndsAt: string | null | undefined
	/** Fires once per `meetingEndsAt` value when the countdown reaches zero (e.g. charge next block). */
	onBlockExpired?: () => void
}) {
	const endsAtMs = React.useMemo(() => {
		if (!meetingEndsAt) return null
		const ms = Date.parse(meetingEndsAt)
		return Number.isFinite(ms) ? ms : null
	}, [meetingEndsAt])

	const [nowMs, setNowMs] = React.useState(() => Date.now())
	const onBlockExpiredRef = React.useRef(onBlockExpired)
	const firedForEndsAtRef = React.useRef<number | null>(null)

	React.useEffect(() => {
		onBlockExpiredRef.current = onBlockExpired
	}, [onBlockExpired])

	React.useEffect(() => {
		if (!endsAtMs) return
		const id = window.setInterval(() => setNowMs(Date.now()), 1000)
		return () => window.clearInterval(id)
	}, [endsAtMs])

	// Warnings fire as each threshold is crossed. Opening the page past a threshold does not
	// replay the earlier ones, only the latest one that applies.
	const warnedRef = React.useRef<{ endsAtMs: number; atSeconds: number } | null>(null)
	React.useEffect(() => {
		if (!endsAtMs) return
		const remaining = Math.ceil((endsAtMs - nowMs) / 1000)
		const due = TIME_WARNINGS.filter(w => remaining <= w.atSeconds).at(-1)
		if (!due) return
		const last = warnedRef.current
		if (last && last.endsAtMs === endsAtMs && last.atSeconds <= due.atSeconds) return
		warnedRef.current = { endsAtMs, atSeconds: due.atSeconds }
		const show = due.tone === "error" ? toast.error : toast.warning
		show(due.message, { id: "meeting-time-left", duration: due.atSeconds === 0 ? 15_000 : 10_000 })
	}, [endsAtMs, nowMs])

	React.useEffect(() => {
		if (!endsAtMs) return
		if (nowMs < endsAtMs) return
		if (firedForEndsAtRef.current === endsAtMs) return
		firedForEndsAtRef.current = endsAtMs
		onBlockExpiredRef.current?.()
	}, [endsAtMs, nowMs])

	if (!endsAtMs) return null

	const remainingSeconds = Math.max(0, Math.ceil((endsAtMs - nowMs) / 1000))
	const isExpired = remainingSeconds <= 0
	const isWarn = remainingSeconds <= 5 * 60 && !isExpired
	const isDanger = remainingSeconds <= 60 && !isExpired

	return (
		<div
			className={cn(
				"pointer-events-none inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-medium shadow-sm backdrop-blur",
				"bg-background/80 text-foreground border-border/70",
				isWarn && "border-amber-500/40 bg-amber-500/15 text-amber-50",
				isDanger && "border-red-500/50 bg-red-500/20 text-red-50",
				isExpired && "border-red-500/60 bg-red-600/25 text-red-50"
			)}
			aria-live="polite"
		>
			<span
				className={cn(
					"text-muted-foreground",
					(isWarn || isDanger || isExpired) && "text-white/80"
				)}
			>
				Time left
			</span>
			<span className="font-mono tabular-nums">{formatMmSs(remainingSeconds)}</span>
		</div>
	)
}
