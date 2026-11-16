"use client"

import * as React from "react"

import { DOCUMENT_REVIEW_QUOTE_SEND_WINDOW_MS } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

function formatRemaining(ms: number): string {
	const totalSec = Math.max(0, Math.ceil(ms / 1000))
	const m = Math.floor(totalSec / 60)
	const s = totalSec % 60
	return `${m}:${s.toString().padStart(2, "0")}`
}

interface MarketplaceOfferCountdownProps {
	offersOpenUntil: string | null | undefined
	className?: string
	/** Compact inline badge vs callout block. */
	variant?: "badge" | "callout"
	isEnp?: boolean
	/**
	 * `send-quote` = assigned ENP must send within 30 minutes.
	 * `offer` = open-pool competing quotes (legacy marketplace copy).
	 */
	mode?: "send-quote" | "offer"
	/** Hide the countdown while the selected ENP is reviewing a submitted payment. */
	paused?: boolean
	/** Replace the countdown while the client's government ID blocks new quotes. */
	holdMessage?: string | null
}

/**
 * Live countdown for the 30-minute quote-send / open-pool offer window.
 * Shown on client and ENP cards, detail pages, and the Send quote dialog.
 */
export function MarketplaceOfferCountdown({
	offersOpenUntil,
	className,
	variant = "callout",
	isEnp = false,
	mode = "send-quote",
	paused = false,
	holdMessage = null,
}: MarketplaceOfferCountdownProps) {
	const untilMs = offersOpenUntil ? Date.parse(offersOpenUntil) : NaN
	const [nowMs, setNowMs] = React.useState(() => Date.now())

	React.useEffect(() => {
		if (holdMessage) return
		if (!Number.isFinite(untilMs)) return
		if (untilMs <= Date.now()) return
		const id = window.setInterval(() => setNowMs(Date.now()), 250)
		return () => window.clearInterval(id)
	}, [holdMessage, untilMs])

	if (holdMessage) {
		return (
			<div className={cn("rounded-lg border px-3 py-2.5 text-sm", className)} role="status">
				<p className="font-medium">Quote window paused</p>
				<p className="text-muted-foreground mt-1 text-xs leading-relaxed">{holdMessage}</p>
			</div>
		)
	}

	if (paused || !Number.isFinite(untilMs)) return null

	const remaining = untilMs - nowMs
	const open = remaining > 0
	const elapsedRatio = open ? 1 - remaining / DOCUMENT_REVIEW_QUOTE_SEND_WINDOW_MS : 1
	const urgent = open && remaining <= 5 * 60_000
	const sendQuoteMode = mode === "send-quote"

	if (variant === "badge") {
		return (
			<span
				className={cn(
					"inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[0.6875rem] tabular-nums",
					open
						? urgent
							? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
							: "border-border bg-muted/60 text-foreground"
						: "border-border text-muted-foreground bg-muted/40",
					className
				)}
				aria-live="polite"
			>
				{open ? formatRemaining(remaining) : "Ended"}
			</span>
		)
	}

	const title = open
		? isEnp
			? sendQuoteMode
				? "Time left to send quote"
				: "Offer window"
			: sendQuoteMode
				? "Waiting for quote"
				: "Notaries can quote for"
		: isEnp
			? sendQuoteMode
				? "Quote window ended"
				: "Offer window ended"
			: sendQuoteMode
				? "Quote window ended"
				: "Quote window ended"

	const detail = open
		? isEnp
			? sendQuoteMode
				? "You have 30 minutes from approval to send this quote. The client sees the same timer."
				: "View details and send a quote before the timer ends. The client picks one offer to accept."
			: sendQuoteMode
				? "Your notary has 30 minutes to send a quote. You will review it here once it arrives. If none arrives, cancel and upload again, or book another notary."
				: "Certified notaries can send competing quotes. Accept one offer to approve your notary. If none arrive before the timer ends, cancel and upload again."
		: isEnp
			? sendQuoteMode
				? "This upload’s 30-minute quote window has closed. You can no longer send a new quote."
				: "You can no longer send a new quote unless you already submitted one."
			: sendQuoteMode
				? "The notary did not send a quote in time. Cancel and upload again, or book another notary."
				: "New quotes are closed. If any offers arrived, accept one below. Otherwise cancel and upload again."

	return (
		<div
			className={cn(
				"border-foreground/15 space-y-1.5 rounded-lg border px-3 py-2.5",
				urgent && open && "border-amber-500/40 bg-amber-500/5",
				className
			)}
			aria-live="polite"
		>
			<div className="flex items-center justify-between gap-2">
				<p className="text-xs font-medium">{title}</p>
				<span
					className={cn(
						"font-mono text-sm font-semibold tabular-nums",
						urgent && open ? "text-amber-800 dark:text-amber-300" : "text-foreground"
					)}
				>
					{open ? formatRemaining(remaining) : "0:00"}
				</span>
			</div>
			<div className="bg-muted h-1 overflow-hidden rounded-full">
				<div
					className={cn(
						"h-full rounded-full transition-[width] duration-200 ease-linear",
						urgent && open ? "bg-amber-500" : "bg-primary/70"
					)}
					style={{ width: `${Math.min(100, Math.max(0, elapsedRatio * 100))}%` }}
				/>
			</div>
			<p className="text-muted-foreground text-[0.6875rem] leading-relaxed">{detail}</p>
		</div>
	)
}

export function marketplaceOfferWindowOpen(offersOpenUntil: string | null | undefined): boolean {
	if (!offersOpenUntil) return false
	const until = Date.parse(offersOpenUntil)
	return Number.isFinite(until) && until > Date.now()
}
