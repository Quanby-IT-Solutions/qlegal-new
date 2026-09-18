"use client"

import * as React from "react"

import { DOCUMENT_REVIEW_MARKETPLACE_OFFER_WINDOW_MS } from "@repo/contracts"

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
	/** When true and the window ended, do not promise an automatic reopen. */
	hasActiveOffers?: boolean
}

/**
 * Live marketplace offer-window countdown shared on client + ENP upload cards.
 */
export function MarketplaceOfferCountdown({
	offersOpenUntil,
	className,
	variant = "callout",
	isEnp = false,
	hasActiveOffers = false,
}: MarketplaceOfferCountdownProps) {
	const untilMs = offersOpenUntil ? Date.parse(offersOpenUntil) : NaN
	const [nowMs, setNowMs] = React.useState(() => Date.now())

	React.useEffect(() => {
		if (!Number.isFinite(untilMs)) return
		if (untilMs <= Date.now()) return
		const id = window.setInterval(() => setNowMs(Date.now()), 250)
		return () => window.clearInterval(id)
	}, [untilMs])

	if (!Number.isFinite(untilMs)) return null

	const remaining = untilMs - nowMs
	const open = remaining > 0
	const elapsedRatio = open ? 1 - remaining / DOCUMENT_REVIEW_MARKETPLACE_OFFER_WINDOW_MS : 1
	const urgent = open && remaining <= 15_000

	if (variant === "badge") {
		return (
			<span
				className={cn(
					"inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] tabular-nums",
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
				<p className="text-xs font-medium">
					{open
						? isEnp
							? "Offer window"
							: "Notaries can quote for"
						: isEnp
							? "Offer window ended"
							: "Quote window ended"}
				</p>
				<span
					className={cn(
						"font-mono text-sm tabular-nums",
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
			<p className="text-muted-foreground text-[11px] leading-relaxed">
				{open
					? isEnp
						? "View details and send a quote before the timer ends. The client picks one offer to accept."
						: "Certified notaries can send competing quotes. Accept one offer to approve your notary."
					: isEnp
						? hasActiveOffers
							? "You can no longer send a new quote unless you already submitted one."
							: "Waiting for the next offer window — it reopens automatically if no one quoted."
						: hasActiveOffers
							? "New quotes are closed. Accept an existing offer below, or cancel and upload again."
							: "No offers yet — the window will reopen automatically until you cancel."}
			</p>
		</div>
	)
}

export function marketplaceOfferWindowOpen(offersOpenUntil: string | null | undefined): boolean {
	if (!offersOpenUntil) return false
	const until = Date.parse(offersOpenUntil)
	return Number.isFinite(until) && until > Date.now()
}
