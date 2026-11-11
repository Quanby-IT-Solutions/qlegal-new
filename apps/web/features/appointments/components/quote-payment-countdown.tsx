"use client"

import * as React from "react"

import { formatQuotePaymentCountdown } from "@repo/contracts"

import { cn } from "@/core/lib/utils"

import { formatQuoteDeadline } from "../lib/quote-payment-deadline"

export { formatQuotePaymentCountdown }

export function quotePaymentDeadlineMs(input: { quoteExpiresAt?: string | null }): number | null {
	if (!input.quoteExpiresAt) return null
	const parsed = Date.parse(input.quoteExpiresAt)
	return Number.isFinite(parsed) ? parsed : null
}

/** The payment window stops once money is in, including a receipt waiting on the reference number. */
export function quotePaymentTimerPaused(
	status:
		| {
				paid?: boolean
				status?: string | null
				externalPayment?: { proofStatus?: string; hasProof?: boolean } | null
		  }
		| null
		| undefined
): boolean {
	if (!status) return false
	if (status.paid || status.status === "succeeded") return true
	const proof = status.externalPayment
	if (!proof) return false
	return proof.proofStatus === "submitted" || proof.hasProof === true
}

interface QuotePaymentCountdownProps {
	quoteSentAt?: string | null
	quoteExpiresAt?: string | null
	/** Freeze the clock while the notary reviews a submitted proof. */
	paused?: boolean
	/** Freeze the clock while the client's government ID blocks new work. */
	holdMessage?: string | null
	className?: string
}

/** Live hours:minutes:seconds left for the client to pay a sent quote. */
export function QuotePaymentCountdown({
	quoteExpiresAt,
	paused = false,
	holdMessage = null,
	className,
}: QuotePaymentCountdownProps) {
	const deadlineMs = quotePaymentDeadlineMs({ quoteExpiresAt })
	const [nowMs, setNowMs] = React.useState(() => Date.now())
	const held = Boolean(holdMessage)

	React.useEffect(() => {
		if (
			paused ||
			held ||
			deadlineMs === null ||
			deadlineMs === undefined ||
			deadlineMs <= Date.now()
		)
			return
		const intervalId = window.setInterval(() => setNowMs(Date.now()), 1000)
		return () => window.clearInterval(intervalId)
	}, [deadlineMs, held, paused])

	if (deadlineMs === null || deadlineMs === undefined) return null

	const remainingMs = deadlineMs - nowMs
	const open = !paused && !held && remainingMs > 0
	const secondsLeft = open ? Math.ceil(remainingMs / 1000) : 0
	const formatted = formatQuotePaymentCountdown(secondsLeft)
	const urgent = open && remainingMs <= 60 * 60 * 1000
	const deadlineLabel = quoteExpiresAt ? formatQuoteDeadline(quoteExpiresAt) : null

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
					{held
						? "Quote paused"
						: paused
							? "Payment timer paused"
							: open
								? "Time left to pay"
								: "Payment window closed"}
				</p>
				{paused || held ? null : (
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
			<p className="text-muted-foreground text-[0.6875rem] leading-relaxed">
				{held
					? holdMessage
					: paused
						? "The clock stays where it is once your payment is in. It starts again only if your notary rejects the proof."
						: open
							? deadlineLabel
								? `Pay by ${deadlineLabel}. The quote can be cancelled if it is still unpaid.`
								: "Pay before the deadline your notary set."
							: "This quote can no longer be paid. Ask your notary to send a new one."}
			</p>
		</div>
	)
}
