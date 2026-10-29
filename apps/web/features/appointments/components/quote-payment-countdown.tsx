"use client"

import * as React from "react"

import { formatQuotePaymentWindowLabel, QUOTE_PAYMENT_WINDOW_MINUTES } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

const QUOTE_WINDOW_MS = QUOTE_PAYMENT_WINDOW_MINUTES * 60 * 1000

export function formatQuotePaymentCountdown(totalSeconds: number): string {
	const seconds = Math.max(0, Math.floor(totalSeconds))
	const hours = Math.floor(seconds / 3600)
	const minutes = Math.floor((seconds % 3600) / 60)
	const remainder = seconds % 60
	return `${hours}:${minutes.toString().padStart(2, "0")}:${remainder.toString().padStart(2, "0")}`
}

export function quotePaymentDeadlineMs(input: {
	quoteSentAt?: string | null
	quoteExpiresAt?: string | null
}): number | null {
	if (input.quoteExpiresAt) {
		const parsed = Date.parse(input.quoteExpiresAt)
		if (Number.isFinite(parsed)) return parsed
	}
	if (!input.quoteSentAt) return null
	const sent = Date.parse(input.quoteSentAt)
	if (!Number.isFinite(sent)) return null
	return sent + QUOTE_WINDOW_MS
}

interface QuotePaymentCountdownProps {
	quoteSentAt?: string | null
	quoteExpiresAt?: string | null
	/** Freeze the clock while the notary reviews a submitted proof. */
	paused?: boolean
	className?: string
}

/** Live hours:minutes:seconds left for the client to pay a sent quote. */
export function QuotePaymentCountdown({
	quoteSentAt,
	quoteExpiresAt,
	paused = false,
	className,
}: QuotePaymentCountdownProps) {
	const deadlineMs = quotePaymentDeadlineMs({ quoteSentAt, quoteExpiresAt })
	const [nowMs, setNowMs] = React.useState(() => Date.now())

	React.useEffect(() => {
		if (paused || deadlineMs == null || deadlineMs <= Date.now()) return
		const intervalId = window.setInterval(() => setNowMs(Date.now()), 1000)
		return () => window.clearInterval(intervalId)
	}, [deadlineMs, paused])

	if (deadlineMs == null) return null

	const sentMs = quoteSentAt ? Date.parse(quoteSentAt) : Number.NaN
	const durationMs =
		Number.isFinite(sentMs) && deadlineMs > sentMs ? deadlineMs - sentMs : QUOTE_WINDOW_MS
	const remainingMs = deadlineMs - nowMs
	const open = !paused && remainingMs > 0
	const secondsLeft = open ? Math.ceil(remainingMs / 1000) : 0
	const formatted = formatQuotePaymentCountdown(secondsLeft)
	const urgent = open && remainingMs <= 60 * 60 * 1000
	const progress = open ? Math.min(100, Math.max(0, (remainingMs / durationMs) * 100)) : 0
	const windowLabel = formatQuotePaymentWindowLabel()

	return (
		<div
			className={cn(
				"space-y-1.5 rounded-lg border px-3 py-2.5",
				urgent && "border-amber-500/40 bg-amber-500/5",
				!open && !paused && "border-destructive/30 bg-destructive/5",
				className
			)}
		>
			<div className="flex items-center justify-between gap-3">
				<p className="text-xs font-medium">
					{paused ? "Payment timer paused" : open ? "Time left to pay" : "Payment window closed"}
				</p>
				{paused ? null : (
					<span
						className={cn(
							"font-mono text-sm font-semibold tabular-nums",
							urgent && "text-amber-800 dark:text-amber-300",
							!open && "text-destructive"
						)}
						aria-label={open ? `${formatted} remaining` : "Payment window closed"}
					>
						{formatted}
					</span>
				)}
			</div>
			{paused ? null : (
				<div className="bg-muted h-1 overflow-hidden rounded-full">
					<div
						className={cn(
							"h-full rounded-full transition-[width] duration-200 ease-linear",
							urgent ? "bg-amber-500" : "bg-primary/70",
							!open && "bg-destructive/60"
						)}
						style={{ width: `${progress}%` }}
					/>
				</div>
			)}
			<p className="text-muted-foreground text-[0.6875rem] leading-relaxed">
				{paused
					? "The clock stays where it is while your notary reviews your proof of payment."
					: open
						? `Pay within ${windowLabel} of the quote being sent.`
						: "This quote can no longer be paid. Ask your notary to send a new one."}
			</p>
		</div>
	)
}
