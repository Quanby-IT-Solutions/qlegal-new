"use client"

import * as React from "react"
import { Alert02Icon, Clock01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format } from "date-fns"
import { toast } from "sonner"

import { cn } from "@/core/lib/utils"

/** The warning banner inside the video appears for the last five minutes. */
const BANNER_FROM_SECONDS = 5 * 60

export type MeetingTimerVariant = "ren" | "consultation"

type TimeWarning = { atSeconds: number; message: string; tone: "warning" | "error" }

/**
 * Warnings before the booked time runs out, once each per meeting end time. At zero the
 * server ends the session within a minute, whatever is left unsigned.
 */
const REN_TIME_WARNINGS: TimeWarning[] = [
	{
		atSeconds: 5 * 60,
		message: "5 minutes left. Finish signing — the session ends automatically when time is up.",
		tone: "warning",
	},
	{
		atSeconds: 2 * 60,
		message: "2 minutes left. The session will end automatically.",
		tone: "warning",
	},
	{
		atSeconds: 0,
		message: "Time is up. The notary can add another 30 minutes, or the session will end shortly.",
		tone: "error",
	},
]

/** Consultation warnings — auto-end and paid extension match REN. */
const CONSULTATION_TIME_WARNINGS: TimeWarning[] = [
	{
		atSeconds: 5 * 60,
		message: "5 minutes left. The consultation ends automatically when time is up.",
		tone: "warning",
	},
	{
		atSeconds: 2 * 60,
		message: "2 minutes left. The consultation will end automatically.",
		tone: "warning",
	},
	{
		atSeconds: 0,
		message: "Time is up. The notary can add another 30 minutes, or the session will end shortly.",
		tone: "error",
	},
]

function timeWarningsFor(variant: MeetingTimerVariant): TimeWarning[] {
	return variant === "consultation" ? CONSULTATION_TIME_WARNINGS : REN_TIME_WARNINGS
}

function formatTimeLeft(totalSeconds: number): string {
	const clamped = Math.max(0, Math.floor(totalSeconds))
	const h = Math.floor(clamped / 3600)
	const m = Math.floor((clamped % 3600) / 60)
	const s = clamped % 60
	const mmss = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
	// Bookings can run for hours; show them as h:mm:ss rather than 90:00.
	return h > 0 ? `${h}:${mmss}` : mmss
}

function parseIsoMs(value: string | null | undefined): number | null {
	if (!value) return null
	const ms = Date.parse(value)
	return Number.isFinite(ms) ? ms : null
}

/**
 * Seconds left until the meeting's booked end. When `meetingPausedAt` is set (ENP left),
 * the clock freezes at that instant until they rejoin.
 */
function useMeetingTimeLeft(
	meetingEndsAt: string | null | undefined,
	meetingPausedAt?: string | null | undefined
) {
	const endsAtMs = React.useMemo(() => parseIsoMs(meetingEndsAt ?? null), [meetingEndsAt])
	const pausedAtMs = React.useMemo(() => parseIsoMs(meetingPausedAt ?? null), [meetingPausedAt])
	const [nowMs, setNowMs] = React.useState(() => Date.now())

	React.useEffect(() => {
		if (!endsAtMs || pausedAtMs !== null) return
		const id = window.setInterval(() => setNowMs(Date.now()), 1000)
		return () => window.clearInterval(id)
	}, [endsAtMs, pausedAtMs])

	const referenceMs = pausedAtMs ?? nowMs
	return {
		endsAtMs,
		pausedAtMs,
		nowMs: referenceMs,
		remainingSeconds: endsAtMs ? Math.max(0, Math.ceil((endsAtMs - referenceMs) / 1000)) : null,
	}
}

/** Seconds at which the compact layout surfaces the low-time Extend strip (same as the banner). */
export const LOW_TIME_SECONDS = BANNER_FROM_SECONDS

/** Seconds left until the booked end, or `null` without a timed session. Ticks every second. */
export function useMeetingSecondsLeft(
	meetingEndsAt: string | null | undefined,
	meetingPausedAt?: string | null | undefined
): { remainingSeconds: number | null; paused: boolean } {
	const { remainingSeconds, pausedAtMs } = useMeetingTimeLeft(meetingEndsAt, meetingPausedAt)
	return { remainingSeconds, paused: pausedAtMs !== null }
}

/** True for the whole timed open session, including after the clock hits zero. */
export function useRenExtendOfferOpen(meetingEndsAt: string | null | undefined): boolean {
	const { endsAtMs } = useMeetingTimeLeft(meetingEndsAt)
	return endsAtMs !== null
}

export function MeetingRenCountdown({
	meetingEndsAt,
	meetingPausedAt,
	onBlockExpired,
	variant = "ren",
}: {
	meetingEndsAt: string | null | undefined
	/** When set, freezes the countdown (ENP left mid-session). */
	meetingPausedAt?: string | null | undefined
	/** Fires once per `meetingEndsAt` value when the countdown reaches zero (e.g. charge next block). */
	onBlockExpired?: () => void
	variant?: MeetingTimerVariant
}) {
	const { endsAtMs, pausedAtMs, nowMs, remainingSeconds } = useMeetingTimeLeft(
		meetingEndsAt,
		meetingPausedAt
	)
	const onBlockExpiredRef = React.useRef(onBlockExpired)
	const firedForEndsAtRef = React.useRef<number | null>(null)

	React.useEffect(() => {
		onBlockExpiredRef.current = onBlockExpired
	}, [onBlockExpired])

	// Warnings fire as each threshold is crossed. Opening the page past a threshold does not
	// replay the earlier ones, only the latest one that applies. Skip while the ENP pause freezes time.
	const warnedRef = React.useRef<{ endsAtMs: number; atSeconds: number } | null>(null)
	React.useEffect(() => {
		if (!endsAtMs || pausedAtMs !== null) return
		const remaining = Math.ceil((endsAtMs - nowMs) / 1000)
		const due = timeWarningsFor(variant)
			.filter(w => remaining <= w.atSeconds)
			.at(-1)
		if (!due) return
		const last = warnedRef.current
		if (last && last.endsAtMs === endsAtMs && last.atSeconds <= due.atSeconds) return
		warnedRef.current = { endsAtMs, atSeconds: due.atSeconds }
		const show = due.tone === "error" ? toast.error : toast.warning
		show(due.message, { id: "meeting-time-left", duration: due.atSeconds === 0 ? 15_000 : 10_000 })
	}, [endsAtMs, nowMs, pausedAtMs, variant])

	React.useEffect(() => {
		if (!endsAtMs || pausedAtMs !== null) return
		if (nowMs < endsAtMs) return
		if (firedForEndsAtRef.current === endsAtMs) return
		firedForEndsAtRef.current = endsAtMs
		onBlockExpiredRef.current?.()
	}, [endsAtMs, nowMs, pausedAtMs])

	if (remainingSeconds === null) return null

	const isExpired = remainingSeconds <= 0
	const isWarn = remainingSeconds <= BANNER_FROM_SECONDS && !isExpired
	const isDanger = remainingSeconds <= 2 * 60 && !isExpired
	const isPaused = pausedAtMs !== null

	return (
		<div
			className={cn(
				"pointer-events-none inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[0.6875rem] font-medium shadow-sm backdrop-blur",
				"bg-background/80 text-foreground border-border/70",
				isWarn && "border-amber-500/40 bg-amber-500/15 text-amber-50",
				isDanger && "border-red-500/50 bg-red-500/20 text-red-50",
				isExpired && "border-red-500/60 bg-red-600/25 text-red-50",
				isPaused && !isExpired && "border-amber-500/40 bg-amber-500/15 text-amber-50"
			)}
			aria-live="polite"
		>
			<span
				className={cn(
					"text-muted-foreground",
					(isWarn || isDanger || isExpired || isPaused) && "text-white/80"
				)}
			>
				{isPaused && !isExpired ? "Paused" : "Time left"}
			</span>
			<span className="font-mono tabular-nums">{formatTimeLeft(remainingSeconds)}</span>
		</div>
	)
}

/**
 * The warning over the video for the last five minutes: how long is left and when the
 * session ends on its own.
 */
export function MeetingTimeWarningBanner({
	meetingEndsAt,
	meetingPausedAt,
	variant = "ren",
}: {
	meetingEndsAt: string | null | undefined
	meetingPausedAt?: string | null | undefined
	variant?: MeetingTimerVariant
}) {
	const { endsAtMs, pausedAtMs, remainingSeconds } = useMeetingTimeLeft(
		meetingEndsAt,
		meetingPausedAt
	)
	if (
		endsAtMs === null ||
		remainingSeconds === null ||
		pausedAtMs !== null ||
		remainingSeconds > BANNER_FROM_SECONDS
	) {
		return null
	}

	const isExpired = remainingSeconds <= 0
	const isDanger = remainingSeconds <= 2 * 60
	const minutesLeft = Math.max(1, Math.ceil(remainingSeconds / 60))
	const isConsultation = variant === "consultation"

	return (
		<div
			role="alert"
			className={cn(
				"pointer-events-none flex max-w-[min(34rem,calc(100%-1.5rem))] items-start gap-3 rounded-xl border px-4 py-2.5 text-white shadow-lg backdrop-blur",
				isDanger
					? "border-red-400/50 bg-red-600/85"
					: "border-amber-300/50 bg-amber-500/85 text-amber-950"
			)}
		>
			<HugeiconsIcon
				icon={isDanger ? Alert02Icon : Clock01Icon}
				className="mt-0.5 size-5 shrink-0"
				strokeWidth={2}
				aria-hidden
			/>
			<div className="min-w-0 text-sm leading-snug">
				<p className="font-semibold">
					{isExpired
						? "Time is up — the session is ending now."
						: `${minutesLeft} minute${minutesLeft === 1 ? "" : "s"} left · ${formatTimeLeft(remainingSeconds)}`}
				</p>
				{isExpired ? null : (
					<p className={cn("text-xs", isDanger ? "text-white/90" : "text-amber-950/80")}>
						{isConsultation
							? `The consultation ends automatically at ${format(endsAtMs, "h:mm a")}. The notary can add 30 minutes.`
							: `The session ends automatically at ${format(endsAtMs, "h:mm a")}. Finish any signing before then.`}
					</p>
				)}
			</div>
		</div>
	)
}
