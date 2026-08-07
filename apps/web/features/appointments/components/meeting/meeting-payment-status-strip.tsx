"use client"

import type { MeetingPaymentStatus } from "@repo/contracts"

import { cn } from "@/core/lib/utils"
import { formatTokensLabel, tokensRequiredFromPhp } from "@/features/tokens/lib/token-display"

export function MeetingPaymentStatusStrip({
	paymentStatus,
	role,
	className,
}: {
	paymentStatus: MeetingPaymentStatus
	role: "client" | "enp"
	className?: string
}) {
	if (!paymentStatus.required || paymentStatus.totalFeePhp <= 0) return null

	const paid = paymentStatus.paid
	const tokenPaid =
		(paymentStatus.tokenCreditAppliedTokens ?? 0) > 0 ||
		(paymentStatus.tokenCreditAppliedPhp ?? 0) > 0
	const amountDuePhp =
		typeof paymentStatus.amountDuePhp === "number"
			? paymentStatus.amountDuePhp
			: paymentStatus.totalFeePhp
	const tokensDue = tokensRequiredFromPhp(amountDuePhp)
	const tokensApplied =
		paymentStatus.tokenCreditAppliedTokens && paymentStatus.tokenCreditAppliedTokens > 0
			? paymentStatus.tokenCreditAppliedTokens
			: tokensRequiredFromPhp(paymentStatus.tokenCreditAppliedPhp ?? 0)

	return (
		<div
			className={cn(
				"rounded-md border px-3 py-2 text-xs leading-relaxed",
				paid
					? "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
					: "border-amber-500/35 bg-amber-500/10 text-amber-950 dark:text-amber-100",
				className
			)}
			role="status"
			aria-live="polite"
		>
			{paid ? (
				<p className="font-medium">
					{role === "enp" ? (
						tokenPaid ? (
							<>
								Client payment received ({formatTokensLabel(tokensApplied)} applied). You can end
								the session when ready.
							</>
						) : (
							<>
								Client payment received. You can end the session when ready.
							</>
						)
					) : tokenPaid ? (
						<>Payment complete ({formatTokensLabel(tokensApplied)} applied).</>
					) : (
						<>Payment complete.</>
					)}
				</p>
			) : role === "enp" ? (
				<p>
					<span className="font-medium">Awaiting client payment</span>
					{" — "}
					{formatTokensLabel(tokensDue)} due (Payment tab on the client&apos;s screen).
				</p>
			) : (
				<p>
					<span className="font-medium">Payment required:</span> {formatTokensLabel(tokensDue)}.
					Open the Payment tab to pay with tokens.
				</p>
			)}
		</div>
	)
}
